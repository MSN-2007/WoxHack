from __future__ import annotations

from backend.app.agents.base import AttackerAgent
from backend.app.db import LedgerDB
from backend.app.llm.router import LLMRouter
from backend.app.tools.fetch import FETCH_PAGE_TOOL
from backend.app.tools.search import MultiSearchClient, make_web_search_tool


class RedTeamerAgent(AttackerAgent):
    """Attacks abuse cases, adversarial users, security holes, and compliance failures."""

    def __init__(
        self,
        router: LLMRouter,
        *,
        search_client: MultiSearchClient | None = None,
        db: LedgerDB | None = None,
    ) -> None:
        super().__init__(
            name="red_teamer",
            prompt_name="red_teamer",
            router=router,
            tools=(make_web_search_tool(search_client), FETCH_PAGE_TOOL),
            db=db,
        )
