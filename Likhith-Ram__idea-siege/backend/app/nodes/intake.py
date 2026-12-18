from __future__ import annotations

from datetime import datetime, timezone

from backend.app.agents.decomposer import DecomposerAgent
from backend.app.db import LedgerDB
from backend.app.llm.router import BudgetExhaustedError, LLMRouter
from backend.app.models import (
    IDEA_INPUT_MODELS,
    SessionStatus,
    StopReason,
)
from backend.app.nodes import GraphState


def make_intake_node(router: LLMRouter, db: LedgerDB | None = None):
    decomposer = DecomposerAgent(router=router, db=db)

    def intake_node(state: GraphState) -> GraphState:
        session = state["session"]
        router.sync_session_calls(session.id, session.llm_calls_used)

        try:
            output, _spec = decomposer.decompose(session)
            updated = session.model_copy(
                update={
                    "idea_type": output.idea_type,
                    "inputs": (
                        session.inputs
                        if isinstance(session.inputs, IDEA_INPUT_MODELS[output.idea_type])
                        else IDEA_INPUT_MODELS[output.idea_type]()
                    ),
                    "claims": output.claims,
                    "clarifying_questions": output.clarifying_questions,
                    "status": SessionStatus.DECOMPOSED,
                    "llm_calls_used": router.get_budget_status(
                        session.id, session.llm_call_budget
                    ).calls_used,
                    "updated_at": datetime.now(timezone.utc),
                }
            ).check_invariants()
        except BudgetExhaustedError:
            updated = session.model_copy(
                update={
                    "status": SessionStatus.BUDGET_EXHAUSTED,
                    "stop_reason": StopReason.BUDGET_EXHAUSTED,
                    "llm_calls_used": router.get_budget_status(
                        session.id, session.llm_call_budget
                    ).calls_used,
                    "updated_at": datetime.now(timezone.utc),
                }
            ).check_invariants()

        if db is not None:
            db.save_session(updated)
        return {"session": updated, "round_critiques": []}

    return intake_node
