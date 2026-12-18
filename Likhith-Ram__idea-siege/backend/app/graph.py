from __future__ import annotations

from langgraph.graph import END, START, StateGraph

from backend.app.config import DEFAULT_BREAK_SCORE_WEIGHTS, BreakScoreWeights
from backend.app.db import LedgerDB
from backend.app.llm.router import LLMRouter
from backend.app.models import Session, SessionStatus
from backend.app.nodes import GraphState
from backend.app.nodes.attack import make_attack_node
from backend.app.nodes.intake import make_intake_node
from backend.app.nodes.judge import make_judge_node
from backend.app.tools.search import MultiSearchClient


def _route_unless_budget_exhausted(next_node: str):
    def _router(state: GraphState) -> str:
        if state["session"].status == SessionStatus.BUDGET_EXHAUSTED:
            return END
        return next_node

    return _router


def build_phase1_graph(
    router: LLMRouter,
    *,
    db: LedgerDB | None = None,
    search_client: MultiSearchClient | None = None,
    weights: BreakScoreWeights = DEFAULT_BREAK_SCORE_WEIGHTS,
):
    """Wire Phase 1 LangGraph pipeline: intake -> attack -> judge -> END."""
    workflow = StateGraph(GraphState)

    workflow.add_node("intake", make_intake_node(router=router, db=db))
    workflow.add_node(
        "attack", make_attack_node(router=router, db=db, search_client=search_client)
    )
    workflow.add_node("judge", make_judge_node(router=router, db=db, weights=weights))

    workflow.add_edge(START, "intake")
    workflow.add_conditional_edges(
        "intake",
        _route_unless_budget_exhausted("attack"),
        {"attack": "attack", END: END},
    )
    workflow.add_conditional_edges(
        "attack",
        _route_unless_budget_exhausted("judge"),
        {"judge": "judge", END: END},
    )
    workflow.add_edge("judge", END)

    return workflow.compile()


def run_phase1_session(
    idea_text: str,
    *,
    router: LLMRouter | None = None,
    db: LedgerDB | None = None,
    search_client: MultiSearchClient | None = None,
    max_rounds: int = 1,
    llm_call_budget: int | None = None,
) -> Session:
    llm_router = router or LLMRouter()
    session = Session(
        idea_text=idea_text,
        max_rounds=max_rounds,
        llm_call_budget=llm_call_budget or llm_router.default_budget,
    )
    graph = build_phase1_graph(llm_router, db=db, search_client=search_client)
    result = graph.invoke({"session": session, "round_critiques": []})
    return result["session"]
