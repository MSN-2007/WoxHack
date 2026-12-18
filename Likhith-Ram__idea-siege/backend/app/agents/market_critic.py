from __future__ import annotations

from backend.app.agents.base import AttackerAgent
from backend.app.db import LedgerDB
from backend.app.llm.router import LLMRouter
from backend.app.tools.calculators import UNIT_ECONOMICS_TOOL
from backend.app.tools.github import GITHUB_SEARCH_TOOL
from backend.app.tools.hn import HN_SEARCH_TOOL
from backend.app.tools.search import MultiSearchClient, make_web_search_tool


class MarketCriticAgent(AttackerAgent):
    """Attacks competitors, pricing, CAC/LTV unit economics, and failed-startup precedents."""

    def __init__(
        self,
        router: LLMRouter,
        *,
        search_client: MultiSearchClient | None = None,
        db: LedgerDB | None = None,
    ) -> None:
        super().__init__(
            name="market_critic",
            prompt_name="market_critic",
            router=router,
            tools=(
                make_web_search_tool(search_client),
                HN_SEARCH_TOOL,
                GITHUB_SEARCH_TOOL,
                UNIT_ECONOMICS_TOOL,
            ),
            db=db,
        )
