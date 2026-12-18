from __future__ import annotations

import json
import logging
import os
import re
import threading
import time
from typing import Any, Callable, Sequence, TypeVar

# Prevent LiteLLM from blocking startup trying to download remote pricing JSON.
os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")

import litellm
from pydantic import BaseModel, ValidationError

from backend.app.config import (
    BUDGET_WARNING_THRESHOLD,
    DEFAULT_ATTACKER_CHAIN,
    DEFAULT_JUDGE_CHAIN,
    DEFAULT_LLM_CALL_BUDGET,
    ModelSpec,
)
from backend.app.models import LLMBudgetStatus

logger = logging.getLogger(__name__)
TModel = TypeVar("TModel", bound=BaseModel)

# Suppress noisy litellm telemetry/debug logging and drop provider-unsupported params cleanly.
litellm.suppress_debug_info = True
litellm.drop_params = True
litellm.num_retries = 0


class RouterError(RuntimeError):
    """Base error for LLMRouter failures."""


class BudgetExhaustedError(RouterError):
    """Raised when a session hits its configured LLM call budget cap."""

    def __init__(self, session_id: str, calls_used: int, budget_cap: int) -> None:
        self.session_id = session_id
        self.calls_used = calls_used
        self.budget_cap = budget_cap
        super().__init__(
            f"Session '{session_id}' exhausted LLM budget ({calls_used}/{budget_cap} calls)."
        )


class ModelFamilyConflictError(RouterError):
    """Raised when no configured provider satisfies model-family separation."""


class AllProvidersFailedError(RouterError):
    """Raised when every candidate model in a fallback chain fails or is in cooldown."""


class SchemaValidationRetryExhaustedError(RouterError):
    """Raised when LLM output remains invalid after max schema retries."""


class ForcedRateLimitError(Exception):
    """Explicit 429 error helper for rate-limit and fallback handling."""

    status_code = 429


def _is_rate_limit_error(exc: Exception) -> bool:
    status_code = getattr(exc, "status_code", None)
    if status_code == 429:
        return True
    name = type(exc).__name__.lower()
    if "ratelimit" in name:
        return True
    msg = str(exc).lower()
    return "429" in msg or "rate limit" in msg or "quota" in msg or "too many requests" in msg


def _is_auth_error(exc: Exception) -> bool:
    status_code = getattr(exc, "status_code", None)
    if status_code in (401, 403):
        return True
    name = type(exc).__name__.lower()
    if "authentication" in name or "permission" in name:
        return True
    msg = str(exc).lower()
    return "invalid api key" in msg or "authentication" in msg or "unauthorized" in msg


def _extract_json_text(raw: str) -> str:
    text = raw.strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", text, re.IGNORECASE)
    if fence_match:
        text = fence_match.group(1).strip()

    if text.startswith("{") or text.startswith("["):
        return text

    first_brace = text.find("{")
    last_brace = text.rfind("}")
    if first_brace != -1 and last_brace > first_brace:
        return text[first_brace : last_brace + 1]
    return text


class LLMRouter:
    """LiteLLM fallback router with per-provider cooldowns, per-session call budget,
    model-family separation, and Pydantic schema validation retries.
    """

    def __init__(
        self,
        *,
        attacker_chain: Sequence[ModelSpec] = DEFAULT_ATTACKER_CHAIN,
        judge_chain: Sequence[ModelSpec] = DEFAULT_JUDGE_CHAIN,
        default_budget: int = DEFAULT_LLM_CALL_BUDGET,
        completion_fn: Callable[..., Any] | None = None,
        require_configured_keys: bool = True,
        time_fn: Callable[[], float] | None = None,
        on_budget_warning: Callable[[LLMBudgetStatus], None] | None = None,
    ) -> None:
        self.attacker_chain = list(attacker_chain)
        self.judge_chain = list(judge_chain)
        self.default_budget = default_budget
        self._completion_fn = completion_fn or litellm.completion
        self._require_configured_keys = require_configured_keys
        self._time_fn = time_fn or time.monotonic
        self._on_budget_warning = on_budget_warning

        self._lock = threading.Lock()
        self._cooldown_until: dict[str, float] = {}
        self._session_calls: dict[str, int] = {}
        self._budget_warned: set[str] = set()
        self.last_failures: list[str] = []

    def get_budget_status(
        self, session_id: str, budget_cap: int | None = None
    ) -> LLMBudgetStatus:
        cap = budget_cap or self.default_budget
        with self._lock:
            used = self._session_calls.get(session_id, 0)
        return LLMBudgetStatus(
            session_id=session_id,
            calls_used=used,
            budget_cap=cap,
            exhausted=used >= cap,
        )

    def sync_session_calls(self, session_id: str, calls_used: int) -> None:
        with self._lock:
            current = self._session_calls.get(session_id, 0)
            self._session_calls[session_id] = max(current, calls_used)

    def _consume_budget(self, session_id: str, budget_cap: int | None = None) -> LLMBudgetStatus:
        cap = budget_cap or self.default_budget
        warning_payload: LLMBudgetStatus | None = None
        with self._lock:
            used = self._session_calls.get(session_id, 0)
            if used >= cap:
                raise BudgetExhaustedError(session_id, used, cap)
            used += 1
            self._session_calls[session_id] = used
            if (
                used >= int(cap * BUDGET_WARNING_THRESHOLD)
                and session_id not in self._budget_warned
            ):
                self._budget_warned.add(session_id)
                warning_payload = LLMBudgetStatus(
                    session_id=session_id,
                    calls_used=used,
                    budget_cap=cap,
                    exhausted=used >= cap,
                )

        if warning_payload is not None and self._on_budget_warning is not None:
            self._on_budget_warning(warning_payload)

        return LLMBudgetStatus(
            session_id=session_id,
            calls_used=used,
            budget_cap=cap,
            exhausted=used >= cap,
        )

    def _is_key_configured(self, spec: ModelSpec) -> bool:
        if not self._require_configured_keys:
            return True
        return bool(os.getenv(spec.api_key_env, "").strip())

    def _is_in_cooldown(self, spec: ModelSpec | str) -> bool:
        now = self._time_fn()
        with self._lock:
            if isinstance(spec, str):
                until = self._cooldown_until.get(f"provider:{spec}", 0.0)
                return now < until
            p_until = self._cooldown_until.get(f"provider:{spec.provider}", 0.0)
            m_until = self._cooldown_until.get(f"model:{spec.model}", 0.0)
            return now < max(p_until, m_until)

    def _set_cooldown(self, key: str, seconds: float) -> None:
        until = self._time_fn() + seconds
        with self._lock:
            self._cooldown_until[key] = max(self._cooldown_until.get(key, 0.0), until)

    def select_candidates(
        self,
        role: str,
        *,
        forbidden_families: set[str] | None = None,
        require_tools: bool = False,
    ) -> list[ModelSpec]:
        if role == "judge":
            chain = self.judge_chain
        elif role == "decomposer":
            chain = [*self.attacker_chain, *self.judge_chain]
        else:
            chain = self.attacker_chain
        forbidden = forbidden_families or set()

        configured = [s for s in chain if self._is_key_configured(s)]
        if not configured:
            needed = sorted({s.api_key_env for s in chain})
            raise AllProvidersFailedError(
                f"No free LLM API keys found for role '{role}'. Set at least one of: {needed}"
            )

        family_filtered = [s for s in configured if s.family not in forbidden]
        if not family_filtered:
            raise ModelFamilyConflictError(
                f"No configured model for role '{role}' outside forbidden families {sorted(forbidden)}. "
                "Add an API key from a different model family (e.g. GEMINI_API_KEY vs GROQ_API_KEY)."
            )

        if require_tools:
            tool_capable = [s for s in family_filtered if s.supports_tools]
            if tool_capable:
                family_filtered = tool_capable

        return family_filtered

    def chat_completion(
        self,
        role: str,
        messages: list[dict[str, Any]],
        *,
        session_id: str,
        budget_cap: int | None = None,
        forbidden_families: set[str] | None = None,
        tools: list[dict[str, Any]] | None = None,
        response_format: dict[str, Any] | None = None,
        temperature: float = 0.2,
    ) -> tuple[Any, ModelSpec]:
        candidates = self.select_candidates(
            role,
            forbidden_families=forbidden_families,
            require_tools=bool(tools),
        )

        failures: list[str] = []
        active_candidates = [c for c in candidates if not self._is_in_cooldown(c)]
        using_cooldown_fallback = not active_candidates
        if using_cooldown_fallback:
            # All providers cooling down; fall back to trying full configured list once
            active_candidates = candidates

        for spec in active_candidates:
            if not using_cooldown_fallback and self._is_in_cooldown(spec):
                continue

            self._consume_budget(session_id, budget_cap=budget_cap)

            kwargs: dict[str, Any] = {
                "model": spec.model,
                "messages": messages,
                "temperature": temperature,
                "max_tokens": 4096,
                "timeout": 45,
                "max_retries": 0,
            }
            if spec.api_base:
                kwargs["api_base"] = spec.api_base
            if tools and spec.supports_tools:
                kwargs["tools"] = tools
                kwargs["tool_choice"] = "auto"
            if response_format and spec.supports_json_mode and not tools:
                kwargs["response_format"] = response_format

            t0 = self._time_fn()
            try:
                logger.info("LLM request role=%s model=%s session=%s", role, spec.model, session_id)
                response = self._completion_fn(**kwargs)
                logger.info(
                    "LLM success role=%s model=%s latency=%.2fs",
                    role,
                    spec.model,
                    self._time_fn() - t0,
                )
                self.last_failures = failures
                return response, spec
            except BudgetExhaustedError:
                raise
            except Exception as exc:
                logger.warning(
                    "LLM failed role=%s model=%s latency=%.2fs err=%s",
                    role,
                    spec.model,
                    self._time_fn() - t0,
                    exc,
                )
                if _is_rate_limit_error(exc):
                    msg_lower = str(exc).lower()
                    if spec.provider == "openrouter" and "upstream" in msg_lower:
                        # Upstream model pool congestion on OpenRouter shouldn't disable sibling :free models.
                        self._set_cooldown(f"model:{spec.model}", spec.cooldown_seconds)
                    else:
                        self._set_cooldown(f"provider:{spec.provider}", spec.cooldown_seconds)
                    failures.append(f"{spec.model} [429 rate-limited -> cooldown]: {exc}")
                elif _is_auth_error(exc):
                    self._set_cooldown(f"provider:{spec.provider}", 300.0)
                    failures.append(f"{spec.model} [auth error -> disabled 300s]: {exc}")
                else:
                    # Per-model backoff on model-specific errors (404/410/etc.) so sibling models still run.
                    self._set_cooldown(f"model:{spec.model}", min(15.0, spec.cooldown_seconds))
                    failures.append(f"{spec.model} [error]: {exc}")

        self.last_failures = failures
        raise AllProvidersFailedError(
            f"All candidate models failed for role '{role}': " + " | ".join(failures)
        )

    def generate_structured(
        self,
        role: str,
        messages: list[dict[str, Any]],
        response_model: type[TModel],
        *,
        session_id: str,
        budget_cap: int | None = None,
        forbidden_families: set[str] | None = None,
        validation_context: dict[str, Any] | None = None,
        max_retries: int = 2,
        temperature: float = 0.2,
        include_schema_in_prompt: bool = True,
    ) -> tuple[TModel, ModelSpec]:
        """Call fallback LLM chain and validate response against Pydantic schema with up to 2 retries."""
        conversation = list(messages)
        if include_schema_in_prompt:
            schema_json = json.dumps(response_model.model_json_schema(), indent=2)
            schema_instruction = (
                "Respond with ONLY a single valid JSON object conforming strictly to this JSON Schema "
                "(no markdown commentary outside JSON):\n"
                f"{schema_json}"
            )
            if conversation and conversation[-1]["role"] == "user":
                conversation[-1] = {
                    **conversation[-1],
                    "content": f"{conversation[-1]['content']}\n\n{schema_instruction}",
                }
            else:
                conversation.append({"role": "user", "content": schema_instruction})

        last_error: Exception | None = None
        last_spec: ModelSpec | None = None

        for attempt in range(max_retries + 1):
            response, spec = self.chat_completion(
                role=role,
                messages=conversation,
                session_id=session_id,
                budget_cap=budget_cap,
                forbidden_families=forbidden_families,
                response_format={"type": "json_object"},
                temperature=temperature,
            )
            last_spec = spec
            choice = response.choices[0]
            raw_content = choice.message.content or ""
            finish_reason = getattr(choice, "finish_reason", None)
            extracted = _extract_json_text(raw_content)

            try:
                parsed = response_model.model_validate_json(
                    extracted, context=validation_context
                )
                return parsed, spec
            except (ValidationError, json.JSONDecodeError, ValueError) as exc:
                last_error = exc
                if attempt < max_retries:
                    conversation.append({"role": "assistant", "content": raw_content})
                    truncation_hint = (
                        "Note: your previous output was truncated mid-JSON due to token length. "
                        "Keep each field concise (1-2 sentences) and return at most 3 items.\n\n"
                        if finish_reason == "length"
                        else ""
                    )
                    conversation.append(
                        {
                            "role": "user",
                            "content": (
                                f"{truncation_hint}"
                                "Your previous JSON failed Pydantic validation:\n"
                                f"{exc}\n\n"
                                "Fix every validation error and return ONLY valid JSON matching the schema."
                            ),
                        }
                    )

        raise SchemaValidationRetryExhaustedError(
            f"Failed to validate {response_model.__name__} after {max_retries + 1} attempts "
            f"(last model={last_spec.model if last_spec else 'unknown'}): {last_error}"
        )
