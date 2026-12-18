from __future__ import annotations

import json
import threading
from typing import Any

from backend.app.config import ModelSpec
from backend.app.db import LedgerDB
from backend.app.dedupe import find_duplicate_candidates
from backend.app.graph import run_phase1_session
from backend.app.llm.router import ForcedRateLimitError
from backend.app.models import (
    Claim,
    ClaimSource,
    ClaimType,
    Critique,
    CritiqueLabel,
    FlawStatus,
    Session,
    SessionStatus,
    Severity,
    StopReason,
)
from backend.app.tools.search import MultiSearchClient
from backend.tests.conftest import (
    FakeSearchProvider,
    build_mock_router,
    make_text_response,
    make_tool_call_response,
)
from run import main as cli_main


def test_phase1_end_to_end_with_429_fallback_and_anti_larp_invariants(
    temp_db: LedgerDB,
    fake_search_client: MultiSearchClient,
    test_attacker_specs: list[ModelSpec],
    test_judge_specs: list[ModelSpec],
) -> None:
    lock = threading.Lock()
    groq_429_triggered = [False]
    agent_steps: dict[str, int] = {}

    def scripted_completion(**kwargs: Any) -> Any:
        model = kwargs["model"]
        messages = kwargs["messages"]
        sys_msg = messages[0]["content"]
        user_msg = messages[-1]["content"]

        # Simulate a forced 429 on Groq the first time Systems Architect calls it
        with lock:
            if "Systems Architect Objective" in sys_msg and model.startswith("groq/") and not groq_429_triggered[0]:
                groq_429_triggered[0] = True
                raise ForcedRateLimitError("Simulated 429 from Groq for Systems Architect")

        # 1. Decomposer
        if "Decomposer Objective" in sys_msg:
            return make_text_response(
                {
                    "idea_type": "startup",
                    "claims": [
                        {
                            "id": "C1",
                            "text": "Fintech teams will pay $49/mo per seat for AI SOC2 evidence generation.",
                            "type": "economic",
                            "load_bearing": True,
                            "source": "user",
                        },
                        {
                            "id": "C2",
                            "text": "A 2-person team can build trustworthy SOC2 automation in 3 months.",
                            "type": "execution",
                            "load_bearing": True,
                            "source": "user",
                        },
                        {
                            "id": "C3",
                            "text": "Uploading Slack and GitHub audit logs into LLM pipeline preserves tenant isolation.",
                            "type": "security",
                            "load_bearing": True,
                            "source": "inferred",
                        },
                    ],
                    "clarifying_questions": [
                        {
                            "id": "Q1",
                            "text": "What is your expected customer acquisition cost (CAC) in USD?",
                            "maps_to_field": "cac_usd",
                        },
                        {
                            "id": "Q2",
                            "text": "What is your monthly pricing per customer?",
                            "maps_to_field": "price_usd",
                        },
                    ],
                }
            )

        # 2. Red-Teamer (proposes FATAL with EvidenceDraft -> must be capped at MAJOR in Phase 1!)
        if "Red-Teamer Objective" in sys_msg:
            with lock:
                step = agent_steps.get("red", 0)
                agent_steps["red"] = step + 1
            if step == 0:
                return make_tool_call_response(
                    "web_search",
                    {"query": "SOC2 AI startup prompt injection tenant leak"},
                    call_id="call_red_search",
                )
            return make_text_response(
                {
                    "critiques": [
                        {
                            "attacked_claim_id": "C3",
                            "failure_scenario": "Indirect prompt injection in ingested GitHub PRs leaks cross-tenant audit artifacts.",
                            "evidence": {
                                "url": "https://example.com/compliance-failures",
                                "quoted_passage": "65% of bootstrap compliance startups fail due to slow enterprise security reviews and high CAC.",
                            },
                            "label": "evidenced",
                            "proposed_severity": "fatal",
                            "falsification_test": "Inject poisoned markdown into tenant log stream and test context isolation.",
                            "suggested_fix": "Isolate per-tenant vector stores and enforce strict schema output filters.",
                        }
                    ]
                }
            )

        # 3. Systems Architect (calls cost_estimate calculator!)
        if "Systems Architect Objective" in sys_msg:
            with lock:
                step = agent_steps.get("sys", 0)
                agent_steps["sys"] = step + 1
            if step == 0:
                return make_tool_call_response(
                    "cost_estimate",
                    {"monthly_requests": 5_000_000, "avg_storage_gb": 500, "egress_gb": 300},
                    call_id="call_sys_cost",
                )
            return make_text_response(
                {
                    "critiques": [
                        {
                            "attacked_claim_id": "C2",
                            "failure_scenario": "Continuous log ingestion and SOC2 auditor integrations require heavy connector maintenance beyond a 2-person 3-month sprint.",
                            "evidence": None,
                            "label": "reasoned",
                            "proposed_severity": "major",
                            "falsification_test": "Build and audit two live SOC2 connectors end-to-end in week 1.",
                            "suggested_fix": "Launch with read-only GitHub + AWS CloudTrail connectors only.",
                        }
                    ]
                }
            )

        # 4. Market Critic (calls unit_economics calculator!)
        if "Market & Economics Critic Objective" in sys_msg:
            with lock:
                step = agent_steps.get("mkt", 0)
                agent_steps["mkt"] = step + 1
            if step == 0:
                return make_tool_call_response(
                    "unit_economics",
                    {"price_usd": 49.0, "cac_usd": 600.0, "gross_margin": 0.80, "monthly_churn_rate": 0.06},
                    call_id="call_mkt_econ",
                )
            return make_text_response(
                {
                    "critiques": [
                        {
                            "attacked_claim_id": "C1",
                            "failure_scenario": "At $49/mo and $600 CAC, unit_economics yields LTV $653.33 and 1.09x LTV:CAC (<3x benchmark) with 15.3-month payback.",
                            "evidence": None,
                            "label": "reasoned",
                            "proposed_severity": "major",
                            "falsification_test": "Run a $500 outbound + search ad test to measure real qualified CAC.",
                            "suggested_fix": "Price compliance package at $399/mo per org instead of $49/seat.",
                        }
                    ]
                }
            )

        # 5. Judge (runs on Gemini family != Llama attackers; tries invalid fatal override -> must stay capped!)
        if "Judge Objective" in sys_msg:
            # Extract critique IDs from prompt JSON
            marker = "## Round 1 Critiques\n"
            raw_list = json.loads(user_msg.split(marker, 1)[1].split("\n\nRespond with ONLY", 1)[0])
            evals = []
            for item in raw_list:
                evals.append(
                    {
                        "critique_id": item["id"],
                        "keep": True,
                        "duplicate_of_critique_id": None,
                        "severity_override": "fatal" if item["label"] == "reasoned" else None,
                        "likelihood": 0.85,
                        "rationale": "Verified critical assumption in round 1.",
                    }
                )
            return make_text_response(
                {
                    "evaluations": evals,
                    "history_summary": "Round 1 identified tenant isolation, connector scope, and sub-3x LTV:CAC risks.",
                }
            )

        raise AssertionError(f"Unexpected prompt: {sys_msg[:80]}")

    router = build_mock_router(
        scripted_completion,
        attacker_specs=test_attacker_specs,
        judge_specs=test_judge_specs,
    )

    session = run_phase1_session(
        "AI compliance automation SaaS for fintech startups at $49/mo with a 2-person team.",
        router=router,
        db=temp_db,
        search_client=fake_search_client,
        max_rounds=1,
    )

    assert groq_429_triggered[0] is True
    assert session.status == SessionStatus.COMPLETED
    assert session.round == 1
    assert len(session.claims) == 3
    assert len(session.clarifying_questions) == 2
    assert len(session.critiques) == 3
    assert len(session.flaws) == 3

    # Anti-larp Rule 7: Judge family differs from all attacker families
    assert session.judge_model_family == "gemini"
    assert session.judge_model_family not in session.attacker_model_families
    assert set(session.attacker_model_families).issubset({"llama", "qwen"})
    assert len(session.attacker_model_families) >= 1

    # Anti-larp Rule 3 + Acceptance Criterion 2: No critique rated FATAL without verified evidence
    for critique in session.critiques:
        if critique.severity == Severity.FATAL:
            assert critique.label == CritiqueLabel.EVIDENCED
            assert critique.evidence is not None and critique.evidence.verified is True
        else:
            assert critique.severity in {Severity.MAJOR, Severity.MINOR}
    # Even though Red-Teamer proposed fatal and Judge attempted fatal override on reasoned, none are fatal yet
    assert all(c.severity != Severity.FATAL for c in session.critiques)

    # Acceptance Criterion 3: Calculator traces exist in both session & SQLite tool_calls table
    calc_logs = temp_db.list_tool_calls(session.id, calculators_only=True)
    assert {tc.tool_name for tc in calc_logs} == {"cost_estimate", "unit_economics"}
    all_calc_ids = {tc.call_id for tc in calc_logs}
    for critique in session.critiques:
        if critique.agent in {"systems_architect", "market_critic"}:
            assert critique.calculator_call_ids
            assert all(cid in all_calc_ids for cid in critique.calculator_call_ids)

    # Flaw ledger persisted in SQLite & break_score computed from flaws
    db_flaws = temp_db.list_flaws(session.id)
    assert len(db_flaws) == 3
    assert all(f.status == FlawStatus.OPEN for f in db_flaws)
    assert session.attacks_total == 3
    assert session.attacks_survived == 0
    assert session.break_score > 0.0

    # Reload from SQLite passes full invariant check
    reloaded = temp_db.load_session(session.id)
    assert reloaded is not None
    reloaded.check_invariants()


def test_cli_runs_and_prints_ledger(monkeypatch, tmp_path) -> None:
    # Verify CLI entrypoint wiring without hitting live APIs
    from backend.app.models import Claim, ClaimSource, ClaimType, Flaw, Session

    sample_session = Session(
        idea_text="CLI test startup idea for compliance.",
        claims=[
            Claim(
                id="C1",
                text="Customers pay $49/mo.",
                type=ClaimType.ECONOMIC,
                source=ClaimSource.USER,
            )
        ],
        flaws=[],
        attacker_model_families=["llama"],
        judge_model_family="gemini",
        history_summary="Sample judge summary.",
    )
    monkeypatch.setattr("run.run_phase1_session", lambda *args, **kwargs: sample_session)
    exit_code = cli_main(
        [
            "CLI test startup idea for compliance.",
            "--db",
            str(tmp_path / "cli.db"),
        ]
    )
    assert exit_code == 0


def test_search_provider_fallback_and_cache(temp_db: LedgerDB) -> None:
    class BrokenPrimary:
        name = "broken_ddg"

        def search(self, query: str, *, max_results: int = 5) -> list[dict[str, str]]:
            raise RuntimeError("DuckDuckGo rate-limited")

    backup = FakeSearchProvider()
    client = MultiSearchClient([BrokenPrimary(), backup], db=temp_db, use_cache=True)

    first = client.search("fintech soc2 postmortem", max_results=3)
    assert first["provider"] == "fake_search"
    assert first["cached"] is False
    assert len(first["results"]) == 1

    # Second identical query hits SQLite cache without hitting backup provider again
    second = client.search("fintech soc2 postmortem", max_results=3)
    assert second["provider"] == "cache"
    assert second["cached"] is True
    assert len(backup.queries) == 1


def test_dedupe_flags_duplicate_critiques_without_pytorch() -> None:
    c1 = Critique(
        id="CR-A",
        agent="market_critic",
        attacked_claim_id="C1",
        failure_scenario="Customer acquisition cost exceeds lifetime value at $49/month SaaS pricing.",
        label=CritiqueLabel.REASONED,
        severity=Severity.MAJOR,
        falsification_test="Run $300 search ad test measuring qualified demo CAC.",
        suggested_fix="Raise pricing to $299/month.",
    )
    c2 = Critique(
        id="CR-B",
        agent="systems_architect",
        attacked_claim_id="C1",
        failure_scenario="At $49/month SaaS pricing, customer acquisition cost exceeds lifetime value.",
        label=CritiqueLabel.UNKNOWN,
        severity=Severity.MAJOR,
        falsification_test="Track CAC across 20 inbound leads.",
        suggested_fix="Increase monthly price.",
    )
    dups = find_duplicate_candidates([c1, c2], threshold=0.65)
    assert "CR-B" in dups
    assert dups["CR-B"][0] == "CR-A"


def test_graph_stops_cleanly_on_budget_exhaustion(
    temp_db: LedgerDB,
    fake_search_client: MultiSearchClient,
    test_attacker_specs: list[ModelSpec],
    test_judge_specs: list[ModelSpec],
) -> None:
    def decomposer_only(**_kwargs: Any) -> Any:
        return make_text_response(
            {
                "idea_type": "startup",
                "claims": [
                    {
                        "id": "C1",
                        "text": "Users pay $49/mo.",
                        "type": "economic",
                        "load_bearing": True,
                        "source": "user",
                    }
                ],
                "clarifying_questions": [],
            }
        )

    router = build_mock_router(
        decomposer_only,
        attacker_specs=test_attacker_specs,
        judge_specs=test_judge_specs,
        budget=1,
    )
    session = run_phase1_session(
        "AI compliance startup idea for budget stop test.",
        router=router,
        db=temp_db,
        search_client=fake_search_client,
        max_rounds=1,
        llm_call_budget=1,
    )
    assert session.status == SessionStatus.BUDGET_EXHAUSTED
    assert session.stop_reason == StopReason.BUDGET_EXHAUSTED
    assert session.llm_calls_used == 1

