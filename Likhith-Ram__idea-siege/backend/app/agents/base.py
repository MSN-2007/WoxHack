from __future__ import annotations

import json
import logging
from typing import Any, Sequence, TypeVar

from pydantic import BaseModel, ValidationError

from backend.app.config import PROMPTS_DIR, ModelSpec
from backend.app.db import LedgerDB
from backend.app.llm.router import (
    LLMRouter,
    SchemaValidationRetryExhaustedError,
    _extract_json_text,
)
from backend.app.models import (
    AttackerOutput,
    Critique,
    Session,
    ToolCallRecord,
)
from backend.app.tools import ToolSpec

logger = logging.getLogger(__name__)

TModel = TypeVar("TModel", bound=BaseModel)


def load_prompt(prompt_name: str) -> str:
    path = PROMPTS_DIR / f"{prompt_name}.md"
    if not path.exists():
        raise FileNotFoundError(f"Prompt template not found: {path}")
    return path.read_text(encoding="utf-8").strip()


def _format_claims_table(session: Session) -> str:
    lines = ["| ID | Type | Load-Bearing | Source | Claim |", "|---|---|---|---|---|"]
    for c in session.claims:
        lines.append(
            f"| {c.id} | {c.type.value} | {c.load_bearing} | {c.source.value} | {c.text} |"
        )
    return "\n".join(lines)


def _format_inputs_summary(session: Session) -> str:
    if session.inputs is None:
        return "None provided."
    data = session.inputs.model_dump(exclude_none=True)
    if not data or data == {"extra": {}}:
        return "No numeric inputs provided yet."
    return json.dumps(data, indent=2)


class BaseAgent:
    """Shared agent runner handling external prompts, tool-call loops, schema retries, and DB tool traces."""

    def __init__(
        self,
        *,
        name: str,
        router_role: str,
        prompt_name: str,
        router: LLMRouter,
        tools: Sequence[ToolSpec] = (),
        db: LedgerDB | None = None,
    ) -> None:
        self.name = name
        self.router_role = router_role
        self.prompt_name = prompt_name
        self.router = router
        self.tools = {t.name: t for t in tools}
        self.db = db

    @property
    def system_prompt(self) -> str:
        return load_prompt(self.prompt_name)

    def _execute_tool(
        self,
        *,
        session: Session,
        tool_name: str,
        raw_args: str | dict[str, Any],
    ) -> tuple[dict[str, Any], ToolCallRecord]:
        if isinstance(raw_args, str):
            try:
                args = json.loads(raw_args) if raw_args.strip() else {}
            except json.JSONDecodeError as exc:
                args = {}
                result = {"error": f"Invalid JSON tool arguments: {exc}"}
                record = ToolCallRecord(
                    session_id=session.id,
                    agent=self.name,
                    round=session.round,
                    tool_name=tool_name,
                    is_calculator=False,
                    arguments={"raw": raw_args},
                    result=result,
                )
                if self.db is not None:
                    self.db.log_tool_call(record)
                return result, record
        else:
            args = dict(raw_args)

        spec = self.tools.get(tool_name)
        if spec is None:
            result = {"error": f"Unknown tool '{tool_name}'. Available: {sorted(self.tools)}"}
            is_calc = False
        else:
            is_calc = spec.is_calculator
            try:
                result = spec.fn(**args)
            except Exception as exc:
                result = {"error": f"Tool '{tool_name}' failed: {exc}"}

        record = ToolCallRecord(
            session_id=session.id,
            agent=self.name,
            round=session.round,
            tool_name=tool_name,
            is_calculator=is_calc,
            arguments=args,
            result=result,
        )
        if self.db is not None:
            self.db.log_tool_call(record)
        logger.debug(
            "Tool call logged: session=%s agent=%s tool=%s calc=%s call_id=%s",
            session.id,
            self.name,
            tool_name,
            is_calc,
            record.call_id,
        )
        return result, record

    def run_structured(
        self,
        *,
        session: Session,
        user_content: str,
        response_model: type[TModel],
        validation_context: dict[str, Any] | None = None,
        forbidden_families: set[str] | None = None,
        max_tool_steps: int = 2,
    ) -> tuple[TModel, list[ToolCallRecord], ModelSpec]:
        messages: list[dict[str, Any]] = [
            {"role": "system", "content": self.system_prompt},
            {"role": "user", "content": user_content},
        ]
        tool_records: list[ToolCallRecord] = []

        if not self.tools:
            parsed, spec = self.router.generate_structured(
                self.router_role,
                messages,
                response_model,
                session_id=session.id,
                budget_cap=session.llm_call_budget,
                forbidden_families=forbidden_families,
                validation_context=validation_context,
            )
            return parsed, tool_records, spec

        schema_json = json.dumps(response_model.model_json_schema(), indent=2)
        messages[-1]["content"] = (
            f"{user_content}\n\n"
            "Call tools as needed first, then return ONLY a single valid JSON object matching:\n"
            f"{schema_json}"
        )
        openai_tools = [t.openai_schema() for t in self.tools.values()]
        last_spec: ModelSpec | None = None

        for _step in range(max_tool_steps):
            response, spec = self.router.chat_completion(
                self.router_role,
                messages,
                session_id=session.id,
                budget_cap=session.llm_call_budget,
                forbidden_families=forbidden_families,
                tools=openai_tools,
            )
            last_spec = spec
            msg = response.choices[0].message
            tool_calls = getattr(msg, "tool_calls", None) or []

            if tool_calls:
                serialized_calls = []
                for tc in tool_calls:
                    fn = getattr(tc, "function", None)
                    tc_id = getattr(tc, "id", None) or f"call_{len(tool_records)}"
                    fn_name = getattr(fn, "name", "") if fn else tc["function"]["name"]
                    fn_args = getattr(fn, "arguments", "{}") if fn else tc["function"]["arguments"]
                    serialized_calls.append(
                        {
                            "id": tc_id,
                            "type": "function",
                            "function": {"name": fn_name, "arguments": fn_args},
                        }
                    )

                messages.append(
                    {
                        "role": "assistant",
                        "content": getattr(msg, "content", None) or "",
                        "tool_calls": serialized_calls,
                    }
                )

                for call in serialized_calls:
                    fn_name = call["function"]["name"]
                    fn_args = call["function"]["arguments"]
                    result, record = self._execute_tool(
                        session=session, tool_name=fn_name, raw_args=fn_args
                    )
                    tool_records.append(record)
                    serialized_result = json.dumps(result, default=str)
                    if len(serialized_result) > 3_500:
                        serialized_result = serialized_result[:3_500] + "... [truncated]"
                    messages.append(
                        {
                            "role": "tool",
                            "tool_call_id": call["id"],
                            "name": fn_name,
                            "content": serialized_result,
                        }
                    )
                continue

            raw_content = getattr(msg, "content", None) or ""
            extracted = _extract_json_text(raw_content)
            try:
                parsed = response_model.model_validate_json(
                    extracted, context=validation_context
                )
                return parsed, tool_records, spec
            except (ValidationError, json.JSONDecodeError, ValueError) as exc:
                # Hand off to schema retry helper (up to 2 retries) with validation error feedback
                messages.append({"role": "assistant", "content": raw_content})
                messages.append(
                    {
                        "role": "user",
                        "content": (
                            "Your previous JSON failed validation:\n"
                            f"{exc}\n\n"
                            "Fix all validation errors and respond ONLY with valid JSON."
                        ),
                    }
                )
                parsed, retry_spec = self.router.generate_structured(
                    self.router_role,
                    messages,
                    response_model,
                    session_id=session.id,
                    budget_cap=session.llm_call_budget,
                    forbidden_families=forbidden_families,
                    validation_context=validation_context,
                    max_retries=1,
                    include_schema_in_prompt=False,
                )
                return parsed, tool_records, retry_spec

        # Tool budget for this turn reached; force final structured JSON synthesis without tools.
        messages.append(
            {
                "role": "user",
                "content": "Stop calling tools now and output ONLY the final JSON matching the schema.",
            }
        )
        try:
            parsed, final_spec = self.router.generate_structured(
                self.router_role,
                messages,
                response_model,
                session_id=session.id,
                budget_cap=session.llm_call_budget,
                forbidden_families=forbidden_families,
                validation_context=validation_context,
                max_retries=2,
                include_schema_in_prompt=False,
            )
            return parsed, tool_records, final_spec
        except SchemaValidationRetryExhaustedError:
            raise


class AttackerAgent(BaseAgent):
    """Shared execution path for Red-Teamer, Systems Architect, and Market/Economics Critic."""

    def __init__(
        self,
        *,
        name: str,
        prompt_name: str,
        router: LLMRouter,
        tools: Sequence[ToolSpec],
        db: LedgerDB | None = None,
    ) -> None:
        super().__init__(
            name=name,
            router_role="attacker",
            prompt_name=prompt_name,
            router=router,
            tools=tools,
            db=db,
        )

    def build_attack_prompt(self, session: Session) -> str:
        history = session.history_summary.strip() or "Initial round (no prior debate history)."
        return (
            f"## Idea ({session.idea_type.value})\n{session.idea_text}\n\n"
            f"## Provided Numeric Inputs\n{_format_inputs_summary(session)}\n\n"
            f"## Claims Table\n{_format_claims_table(session)}\n\n"
            f"## Round & History Summary\nRound {session.round}\n{history}\n\n"
            "Attack load-bearing assumptions in your domain using your tools."
        )

    def attack(self, session: Session) -> tuple[list[Critique], list[ToolCallRecord], ModelSpec]:
        valid_claim_ids = {c.id for c in session.claims}
        output, tool_records, spec = self.run_structured(
            session=session,
            user_content=self.build_attack_prompt(session),
            response_model=AttackerOutput,
            validation_context={"valid_claim_ids": valid_claim_ids},
        )
        calc_call_ids = [tc.call_id for tc in tool_records if tc.is_calculator]
        critiques = [
            Critique.from_draft(
                draft,
                agent=self.name,
                round_found=max(1, session.round),
                auto_calculator_call_ids=calc_call_ids,
            )
            for draft in output.critiques
        ]
        return critiques, tool_records, spec
