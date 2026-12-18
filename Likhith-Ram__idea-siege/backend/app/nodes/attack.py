from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

from backend.app.agents.market_critic import MarketCriticAgent
from backend.app.agents.red_teamer import RedTeamerAgent
from backend.app.agents.systems_architect import SystemsArchitectAgent
from backend.app.db import LedgerDB
from backend.app.llm.router import BudgetExhaustedError, LLMRouter
from backend.app.models import (
    Critique,
    SessionStatus,
    StopReason,
    ToolCallRecord,
)
from backend.app.nodes import GraphState
from backend.app.tools.search import MultiSearchClient


def make_attack_node(
    router: LLMRouter,
    db: LedgerDB | None = None,
    search_client: MultiSearchClient | None = None,
):
    attackers = (
        RedTeamerAgent(router=router, search_client=search_client, db=db),
        SystemsArchitectAgent(router=router, search_client=search_client, db=db),
        MarketCriticAgent(router=router, search_client=search_client, db=db),
    )

    def attack_node(state: GraphState) -> GraphState:
        session = state["session"]
        router.sync_session_calls(session.id, session.llm_calls_used)

        next_round = session.round + 1
        working = session.model_copy(
            update={"round": next_round, "status": SessionStatus.ATTACKING}
        )

        all_critiques: list[Critique] = []
        all_tool_calls: list[ToolCallRecord] = []
        families: set[str] = set(working.attacker_model_families)

        try:
            with ThreadPoolExecutor(max_workers=len(attackers)) as pool:
                futures = [pool.submit(agent.attack, working) for agent in attackers]
                for fut in futures:
                    critiques, records, spec = fut.result()
                    all_critiques.extend(critiques)
                    all_tool_calls.extend(records)
                    families.add(spec.family)

            updated = working.model_copy(
                update={
                    "critiques": [*working.critiques, *all_critiques],
                    "tool_calls": [*working.tool_calls, *all_tool_calls],
                    "attacker_model_families": sorted(families),
                    "llm_calls_used": router.get_budget_status(
                        working.id, working.llm_call_budget
                    ).calls_used,
                    "updated_at": datetime.now(timezone.utc),
                }
            ).check_invariants()
        except BudgetExhaustedError:
            updated = working.model_copy(
                update={
                    "tool_calls": [*working.tool_calls, *all_tool_calls],
                    "critiques": [*working.critiques, *all_critiques],
                    "attacker_model_families": sorted(families),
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
        return {"session": updated, "round_critiques": all_critiques}

    return attack_node
