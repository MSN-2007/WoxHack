from __future__ import annotations

from backend.app.agents.base import AttackerAgent
from backend.app.db import LedgerDB
from backend.app.llm.router import LLMRouter
from backend.app.tools.calculators import CAPACITY_ESTIMATE_TOOL, COST_ESTIMATE_TOOL
from backend.app.tools.fetch import FETCH_PAGE_TOOL
from backend.app.tools.search import MultiSearchClient, make_web_search_tool


class SystemsArchitectAgent(AttackerAgent):
    """Attacks scale, latency, cost, and single-point-of-failure dependency assumptions."""

    def __init__(
        self,
        router: LLMRouter,
        *,
        search_client: MultiSearchClient | None = None,
        db: LedgerDB | None = None,
    ) -> None:
        super().__init__(
            name="systems_architect",
            prompt_name="systems_architect",
            router=router,
            tools=(
                make_web_search_tool(search_client),
                FETCH_PAGE_TOOL,
                CAPACITY_ESTIMATE_TOOL,
                COST_ESTIMATE_TOOL,
            ),
            db=db,
        )
