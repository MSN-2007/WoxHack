from __future__ import annotations

from typing import TypedDict

from backend.app.models import Critique, Session


class GraphState(TypedDict):
    session: Session
    round_critiques: list[Critique]
