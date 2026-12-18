from __future__ import annotations

import os

import pytest

from backend.app.db import LedgerDB
from backend.app.graph import run_phase1_session
from backend.app.llm.router import LLMRouter
from backend.app.models import CritiqueLabel, SessionStatus, Severity


@pytest.mark.live
def test_live_free_tier_smoke(tmp_path) -> None:
    """Opt-in live smoke test verifying free-tier providers end-to-end.

    Requires at least two distinct model family API keys in .env
    (e.g., GROQ_API_KEY + GEMINI_API_KEY, or OPENROUTER_API_KEY).
    """
    has_key = any(
        os.getenv(k, "").strip()
        for k in (
            "GROQ_API_KEY",
            "GEMINI_API_KEY",
            "OPENROUTER_API_KEY",
            "NVIDIA_NIM_API_KEY",
        )
    )
    if not has_key:
        pytest.skip("No free LLM API keys found in environment.")

    db = LedgerDB(tmp_path / "live_smoke.db")
    router = LLMRouter()

    session = run_phase1_session(
        (
            "An AI compliance automation SaaS for fintech startups charging $49/month per seat, "
            "built by 2 founders in 3 months with a $10,000 budget."
        ),
        router=router,
        db=db,
        max_rounds=1,
        llm_call_budget=30,
    )

    assert session.status == SessionStatus.COMPLETED
    assert session.round == 1
    assert len(session.claims) >= 1
    assert session.judge_model_family is not None
    assert session.judge_model_family not in session.attacker_model_families
    for critique in session.critiques:
        if critique.severity == Severity.FATAL:
            assert critique.label == CritiqueLabel.EVIDENCED
            assert critique.evidence is not None and critique.evidence.verified is True
    session.check_invariants()
