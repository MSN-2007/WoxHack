from __future__ import annotations

import json
from typing import Any

import pytest
from pydantic import BaseModel

from backend.app.config import ModelSpec
from backend.app.llm.router import (
    AllProvidersFailedError,
    BudgetExhaustedError,
    ForcedRateLimitError,
    LLMRouter,
    ModelFamilyConflictError,
    SchemaValidationRetryExhaustedError,
)
from backend.app.models import AttackerOutput, LLMBudgetStatus
from backend.tests.conftest import build_mock_router, make_text_response


class _TinySchema(BaseModel):
    answer: str
    count: int


def test_forced_429_fallback_and_provider_cooldown(
    test_attacker_specs: list[ModelSpec],
    test_judge_specs: list[ModelSpec],
) -> None:
    calls: list[str] = []
    clock = [100.0]

    def fake_completion(**kwargs: Any) -> Any:
        model = kwargs["model"]
        calls.append(model)
        if model.startswith("groq/"):
            raise ForcedRateLimitError("HTTP 429 rate limit exceeded on Groq")
        return make_text_response({"answer": "ok", "count": 1})

    router = build_mock_router(
        fake_completion,
        attacker_specs=test_attacker_specs,
        judge_specs=test_judge_specs,
        time_fn=lambda: clock[0],
    )

    # First call hits Groq 429 -> immediately falls back to NVIDIA NIM
    parsed, spec = router.generate_structured(
        "attacker",
        [{"role": "user", "content": "Say ok"}],
        _TinySchema,
        session_id="SES-429",
    )
    assert parsed.answer == "ok"
    assert spec.provider == "nvidia_nim"
    assert calls == ["groq/llama-3.3-70b-versatile", "nvidia_nim/qwen/qwen4-35b-a3b"]

    # Second call within 60s skips Groq completely while in cooldown
    calls.clear()
    clock[0] = 120.0
    parsed2, spec2 = router.generate_structured(
        "attacker",
        [{"role": "user", "content": "Say ok again"}],
        _TinySchema,
        session_id="SES-429",
    )
    assert parsed2.count == 1
    assert spec2.provider == "nvidia_nim"
    assert calls == ["nvidia_nim/qwen/qwen4-35b-a3b"]

    # After cooldown expires (>160s), Groq is retried again
    calls.clear()
    clock[0] = 165.0
    _parsed3, spec3 = router.generate_structured(
        "attacker",
        [{"role": "user", "content": "Say ok third"}],
        _TinySchema,
        session_id="SES-429",
    )
    assert spec3.provider == "nvidia_nim"
    assert calls == ["groq/llama-3.3-70b-versatile", "nvidia_nim/qwen/qwen4-35b-a3b"]


def test_schema_validation_retries_up_to_two_times(
    test_attacker_specs: list[ModelSpec],
    test_judge_specs: list[ModelSpec],
) -> None:
    attempts = [0]

    def flaky_completion(**_kwargs: Any) -> Any:
        attempts[0] += 1
        if attempts[0] == 1:
            return make_text_response("not valid json at all")
        if attempts[0] == 2:
            return make_text_response('```json\n{"answer": "missing count"}\n```')
        return make_text_response('```json\n{"answer": "fixed", "count": 42}\n```')

    router = build_mock_router(
        flaky_completion,
        attacker_specs=test_attacker_specs,
        judge_specs=test_judge_specs,
    )
    parsed, _spec = router.generate_structured(
        "attacker",
        [{"role": "user", "content": "Give tiny JSON"}],
        _TinySchema,
        session_id="SES-RETRY",
        max_retries=2,
    )
    assert attempts[0] == 3
    assert parsed == _TinySchema(answer="fixed", count=42)

    # Rejects after exhausting 2 retries
    def always_bad(**_kwargs: Any) -> Any:
        return make_text_response('{"answer": "still missing count"}')

    bad_router = build_mock_router(
        always_bad,
        attacker_specs=test_attacker_specs,
        judge_specs=test_judge_specs,
    )
    with pytest.raises(SchemaValidationRetryExhaustedError):
        bad_router.generate_structured(
            "attacker",
            [{"role": "user", "content": "Give tiny JSON"}],
            _TinySchema,
            session_id="SES-FAIL",
            max_retries=2,
        )


def test_validation_context_rejects_unknown_claim_and_retries(
    test_attacker_specs: list[ModelSpec],
    test_judge_specs: list[ModelSpec],
) -> None:
    attempts = [0]

    def claim_fixing_completion(**_kwargs: Any) -> Any:
        attempts[0] += 1
        bad_or_good_claim = "C99" if attempts[0] == 1 else "C1"
        return make_text_response(
            {
                "critiques": [
                    {
                        "attacked_claim_id": bad_or_good_claim,
                        "failure_scenario": "Enterprise buyers take 6+ months to approve vendor.",
                        "evidence": None,
                        "label": "reasoned",
                        "proposed_severity": "major",
                        "falsification_test": "Run 10 cold outbound discovery calls.",
                        "suggested_fix": "Start with self-serve SOC2 readiness checklist.",
                    }
                ]
            }
        )

    router = build_mock_router(
        claim_fixing_completion,
        attacker_specs=test_attacker_specs,
        judge_specs=test_judge_specs,
    )
    out, _spec = router.generate_structured(
        "attacker",
        [{"role": "user", "content": "Attack C1"}],
        AttackerOutput,
        session_id="SES-CTX",
        validation_context={"valid_claim_ids": {"C1"}},
    )
    assert attempts[0] == 2
    assert out.critiques[0].attacked_claim_id == "C1"


def test_router_budget_counter_warning_and_exhaustion(
    test_attacker_specs: list[ModelSpec],
    test_judge_specs: list[ModelSpec],
) -> None:
    warnings: list[LLMBudgetStatus] = []

    def ok_completion(**_kwargs: Any) -> Any:
        return make_text_response({"answer": "ok", "count": 1})

    router = build_mock_router(
        ok_completion,
        attacker_specs=test_attacker_specs,
        judge_specs=test_judge_specs,
        budget=5,
        on_budget_warning=warnings.append,
    )

    for _ in range(5):
        router.generate_structured(
            "attacker",
            [{"role": "user", "content": "hi"}],
            _TinySchema,
            session_id="SES-BUDGET",
            budget_cap=5,
        )

    assert len(warnings) == 1
    assert warnings[0].calls_used == 4  # 80% of 5
    assert router.get_budget_status("SES-BUDGET", budget_cap=5).exhausted is True

    with pytest.raises(BudgetExhaustedError, match="exhausted LLM budget"):
        router.generate_structured(
            "attacker",
            [{"role": "user", "content": "one too many"}],
            _TinySchema,
            session_id="SES-BUDGET",
            budget_cap=5,
        )


def test_judge_model_family_conflict_and_all_failed(
    test_attacker_specs: list[ModelSpec],
) -> None:
    same_family_judge = [
        ModelSpec(
            model="groq/llama-3.1-8b-instant",
            provider="groq",
            family="llama",
            api_key_env="GROQ_API_KEY",
        )
    ]
    router = build_mock_router(
        lambda **_kw: make_text_response({"answer": "x", "count": 1}),
        attacker_specs=test_attacker_specs,
        judge_specs=same_family_judge,
    )
    with pytest.raises(ModelFamilyConflictError):
        router.select_candidates("judge", forbidden_families={"llama"})

    # All providers failing raises AllProvidersFailedError
    failing_router = LLMRouter(
        attacker_chain=test_attacker_specs,
        judge_chain=same_family_judge,
        completion_fn=lambda **_kw: (_ for _ in ()).throw(RuntimeError("network down")),
        require_configured_keys=False,
    )
    with pytest.raises(AllProvidersFailedError):
        failing_router.generate_structured(
            "attacker",
            [{"role": "user", "content": "hi"}],
            _TinySchema,
            session_id="SES-DOWN",
        )


def test_auth_error_disables_provider_while_model_error_falls_back_to_sibling(
    test_judge_specs: list[ModelSpec],
) -> None:
    specs = [
        ModelSpec(
            model="groq/model-a",
            provider="groq",
            family="llama",
            api_key_env="GROQ_API_KEY",
        ),
        ModelSpec(
            model="groq/model-b",
            provider="groq",
            family="qwen",
            api_key_env="GROQ_API_KEY",
        ),
        ModelSpec(
            model="openrouter/model-dead:free",
            provider="openrouter",
            family="nemotron",
            api_key_env="OPENROUTER_API_KEY",
        ),
        ModelSpec(
            model="openrouter/model-live:free",
            provider="openrouter",
            family="glm",
            api_key_env="OPENROUTER_API_KEY",
        ),
    ]
    calls: list[str] = []

    def fake_completion(**kwargs: Any) -> Any:
        m = kwargs["model"]
        calls.append(m)
        if m.startswith("groq/"):
            raise RuntimeError("Invalid API Key")
        if m == "openrouter/model-dead:free":
            raise RuntimeError("NotFoundError: 404 model unavailable")
        return make_text_response({"answer": "openrouter-ok", "count": 7})

    router = build_mock_router(
        fake_completion,
        attacker_specs=specs,
        judge_specs=test_judge_specs,
    )
    parsed, spec = router.generate_structured(
        "attacker",
        [{"role": "user", "content": "test"}],
        _TinySchema,
        session_id="SES-SIB",
    )
    assert parsed.answer == "openrouter-ok"
    assert spec.model == "openrouter/model-live:free"
    # groq/model-b was skipped automatically after groq/model-a hit Invalid API Key
    assert calls == [
        "groq/model-a",
        "openrouter/model-dead:free",
        "openrouter/model-live:free",
    ]
