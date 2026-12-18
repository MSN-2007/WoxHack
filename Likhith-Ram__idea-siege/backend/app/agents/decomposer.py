from __future__ import annotations

from backend.app.agents.base import BaseAgent
from backend.app.config import ModelSpec
from backend.app.db import LedgerDB
from backend.app.llm.router import LLMRouter
from backend.app.models import DecomposerOutput, Session


class DecomposerAgent(BaseAgent):
    """Decomposes the raw idea into atomic claims and up to 5 numeric clarifying questions."""

    def __init__(self, router: LLMRouter, db: LedgerDB | None = None) -> None:
        super().__init__(
            name="decomposer",
            router_role="decomposer",
            prompt_name="decomposer",
            router=router,
            tools=(),
            db=db,
        )

    def decompose(self, session: Session) -> tuple[DecomposerOutput, ModelSpec]:
        user_prompt = (
            f"Analyze this idea and extract atomic claims + up to 5 clarifying questions.\n\n"
            f"Idea text:\n{session.idea_text}"
        )
        output, _records, spec = self.run_structured(
            session=session,
            user_content=user_prompt,
            response_model=DecomposerOutput,
        )
        return output, spec
