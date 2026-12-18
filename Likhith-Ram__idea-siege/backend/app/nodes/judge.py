from __future__ import annotations

from datetime import datetime, timezone

from backend.app.agents.judge import JudgeAgent
from backend.app.config import DEFAULT_BREAK_SCORE_WEIGHTS, BreakScoreWeights
from backend.app.db import LedgerDB
from backend.app.llm.router import BudgetExhaustedError, LLMRouter
from backend.app.models import (
    RoundSummary,
    SessionStatus,
    Severity,
    StopReason,
)
from backend.app.nodes import GraphState


def make_judge_node(
    router: LLMRouter,
    db: LedgerDB | None = None,
    weights: BreakScoreWeights = DEFAULT_BREAK_SCORE_WEIGHTS,
):
    judge = JudgeAgent(router=router, db=db, weights=weights)

    def judge_node(state: GraphState) -> GraphState:
        session = state["session"]
        round_critiques = state.get("round_critiques", [])
        router.sync_session_calls(session.id, session.llm_calls_used)

        working = session.model_copy(update={"status": SessionStatus.JUDGING})

        try:
            result = judge.evaluate_round(working, round_critiques)
            updated_map = {c.id: c for c in result.updated_critiques}
            merged_critiques = [updated_map.get(c.id, c) for c in working.critiques]
            merged_flaws = [*working.flaws, *result.new_flaws]

            fatal_count = sum(1 for f in result.new_flaws if f.severity == Severity.FATAL)
            major_count = sum(1 for f in result.new_flaws if f.severity == Severity.MAJOR)
            minor_count = sum(1 for f in result.new_flaws if f.severity == Severity.MINOR)
            clean_rounds = working.consecutive_clean_rounds + 1 if fatal_count == 0 else 0

            interim = working.model_copy(
                update={
                    "critiques": merged_critiques,
                    "flaws": merged_flaws,
                    "history_summary": result.history_summary,
                    "judge_model_family": result.model_spec.family,
                    "consecutive_clean_rounds": clean_rounds,
                    "llm_calls_used": router.get_budget_status(
                        working.id, working.llm_call_budget
                    ).calls_used,
                    "updated_at": datetime.now(timezone.utc),
                }
            )
            score = interim.compute_break_score(weights)
            summary = RoundSummary(
                round=max(1, working.round),
                critiques_generated=len(round_critiques),
                critiques_kept=len(result.new_flaws),
                critiques_downgraded=sum(
                    1 for c in result.updated_critiques if c.downgraded_from is not None
                ),
                critiques_dropped=result.deduped_count,
                fatal_count=fatal_count,
                major_count=major_count,
                minor_count=minor_count,
                flaws_verified=0,
                flaws_reopened=0,
                break_score=score,
                summary_text=result.history_summary,
            )

            stop_reason = working.stop_reason
            final_status = SessionStatus.COMPLETED
            if working.round >= working.max_rounds:
                stop_reason = StopReason.MAX_ROUNDS_REACHED
            elif clean_rounds >= 2:
                stop_reason = StopReason.CLEAN_CONVERGENCE

            updated = interim.model_copy(
                update={
                    "round_summaries": [*working.round_summaries, summary],
                    "status": final_status,
                    "stop_reason": stop_reason,
                }
            ).check_invariants()
        except BudgetExhaustedError:
            updated = working.model_copy(
                update={
                    "status": SessionStatus.BUDGET_EXHAUSTED,
                    "stop_reason": StopReason.BUDGET_EXHAUSTED,
                    "llm_calls_used": router.get_budget_status(
                        working.id, working.llm_call_budget
                    ).calls_used,
                    "updated_at": datetime.now(timezone.utc),
                }
            ).check_invariants()

        if db is not None:
            db.save_session(updated)
        return {"session": updated, "round_critiques": []}

    return judge_node
