from __future__ import annotations

import pytest

from backend.app.agents.systems_architect import SystemsArchitectAgent
from backend.app.config import ModelSpec
from backend.app.db import LedgerDB
from backend.app.models import Claim, ClaimSource, ClaimType, Session
from backend.app.tools.calculators import capacity_estimate, cost_estimate, unit_economics
from backend.tests.conftest import (
    FakeSearchProvider,
    build_mock_router,
    make_text_response,
    make_tool_call_response,
)
from backend.app.tools.search import MultiSearchClient


def test_capacity_estimate_math_and_warnings() -> None:
    res = capacity_estimate(
        peak_rps=15_000.0,
        payload_kb=4.0,
        daily_active_users=500_000,
        retention_days=90,
    )
    assert res["avg_rps"] == 3750.0
    assert res["peak_bandwidth_mbps"] == round((15_000 * 4 * 8) / 1024, 3)
    assert res["warnings"]  # flags > 2000 TPS & > 1TB retention

    with pytest.raises(ValueError, match="peak_rps"):
        capacity_estimate(peak_rps=0)


def test_cost_estimate_math() -> None:
    res = cost_estimate(
        monthly_requests=10_000_000,
        avg_storage_gb=200.0,
        egress_gb=500.0,
        compute_hours=730.0,
    )
    expected_compute = round(730.0 * 0.06, 2)
    expected_storage = round(200.0 * 0.10, 2)
    expected_egress = round(400.0 * 0.09, 2)
    expected_req = round(10.0 * 0.40, 2)
    assert res["compute_cost_usd"] == expected_compute
    assert res["storage_cost_usd"] == expected_storage
    assert res["egress_cost_usd"] == expected_egress
    assert res["request_cost_usd"] == expected_req
    assert res["total_monthly_cost_usd"] == round(
        expected_compute + expected_storage + expected_egress + expected_req, 2
    )


def test_unit_economics_math_and_validation() -> None:
    res = unit_economics(
        price_usd=49.0,
        cac_usd=300.0,
        gross_margin=0.80,
        monthly_churn_rate=0.10,
    )
    # gross profit/mo = 39.20, lifetime = 10 mo => LTV = 392.0, LTV:CAC = 1.31, payback = 7.65 mo
    assert res["monthly_gross_profit_usd"] == 39.2
    assert res["ltv_usd"] == 392.0
    assert res["ltv_to_cac_ratio"] == 1.31
    assert res["cac_payback_months"] == 7.65
    assert res["healthy_ltv_cac_ge_3"] is False
    assert any("3.0x" in w for w in res["warnings"])

    with pytest.raises(ValueError, match="monthly_churn_rate"):
        unit_economics(price_usd=49.0, cac_usd=100.0, monthly_churn_rate=0.0)


def test_calculator_call_logged_in_db_and_auto_attached_to_critique(
    temp_db: LedgerDB,
    test_attacker_specs: list[ModelSpec],
    test_judge_specs: list[ModelSpec],
) -> None:
    turn = [0]

    def scripted_completion(**_kwargs: Any) -> Any:
        turn[0] += 1
        if turn[0] == 1:
            return make_tool_call_response(
                "capacity_estimate",
                {"peak_rps": 15_000, "payload_kb": 4.0, "retention_days": 90},
                call_id="tc_cap_1",
            )
        return make_text_response(
            {
                "critiques": [
                    {
                        "attacked_claim_id": "C1",
                        "failure_scenario": "At 15,000 peak RPS, avg_rps is 3,750 and daily ingest exceeds single Postgres capacity.",
                        "evidence": None,
                        "label": "reasoned",
                        "proposed_severity": "major",
                        "falsification_test": "Run pgbench at 3,750 TPS sustained for 30 minutes.",
                        "suggested_fix": "Partition ingestion across Kafka + ClickHouse.",
                    }
                ]
            }
        )

    router = build_mock_router(
        scripted_completion,
        attacker_specs=test_attacker_specs,
        judge_specs=test_judge_specs,
    )
    agent = SystemsArchitectAgent(
        router=router,
        search_client=MultiSearchClient([FakeSearchProvider()], db=temp_db),
        db=temp_db,
    )
    session = Session(
        idea_text="Real-time ML feature store on single PostgreSQL at 15,000 peak RPS.",
        round=1,
        claims=[
            Claim(
                id="C1",
                text="Single PostgreSQL primary handles 15,000 peak RPS.",
                type=ClaimType.TECH,
                load_bearing=True,
                source=ClaimSource.USER,
            )
        ],
    )

    critiques, tool_records, _spec = agent.attack(session)
    assert len(tool_records) == 1
    assert tool_records[0].is_calculator is True
    assert tool_records[0].tool_name == "capacity_estimate"
    assert tool_records[0].result["avg_rps"] == 3750.0

    # Critique automatically traces to the logged calculator call ID
    assert len(critiques) == 1
    assert critiques[0].calculator_call_ids == [tool_records[0].call_id]

    # Explicit SQLite tool_calls table persisted the trace
    persisted = temp_db.list_tool_calls(session.id, calculators_only=True)
    assert len(persisted) == 1
    assert persisted[0].call_id == tool_records[0].call_id
    assert persisted[0].arguments["peak_rps"] == 15_000
    assert persisted[0].result["avg_rps"] == 3750.0

    # Saving session checks invariants end-to-end
    session_with_trace = session.model_copy(
        update={"tool_calls": tool_records, "critiques": critiques}
    ).check_invariants()
    temp_db.save_session(session_with_trace)
    assert temp_db.load_session(session.id) is not None
