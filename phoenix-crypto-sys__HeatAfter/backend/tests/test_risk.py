"""Tests for risk decomposition, ranking deltas, missing-exposure policy, and recommendations."""

from sqlalchemy.orm import Session

from backend.config import RiskWeightsConfig
from backend.core.simulation_service import run_simulation


def test_baseline_risk_matches_canonical_top_and_bottom(db_session: Session) -> None:
    out = run_simulation(db_session, delta_temp_c=0.0, persist=False)
    assert out["zone_count"] == 14

    top = out["results"][0]
    bottom = out["results"][-1]
    assert top["zone"] == "Dilsukhnagar"
    assert top["risk"]["scenario_rank"] == 1
    assert top["risk"]["rank_change"] == 0
    assert abs(top["risk"]["risk_direct"] - 0.685) < 1e-4
    assert abs(top["risk"]["risk_score"] - 0.699) < 1e-4
    assert top["risk"]["population_exposure_status"] == "unobserved_not_treated_as_zero"
    assert top["risk"]["healthcare_capacity_status"] == "unobserved_not_treated_as_zero"

    assert bottom["zone"] == "Jubilee Hills"
    assert bottom["risk"]["scenario_rank"] == 14
    assert abs(bottom["risk"]["risk_score"] - 0.3275) < 1e-4


def test_ranking_changes_under_combined_disruption(db_session: Session) -> None:
    # A severe grid reduction + water disruption elevates power-heavy zones like HITEC City
    out = run_simulation(
        db_session,
        target_temp_c=45.0,
        grid_capacity_reduction_pct=30.0,
        weights_override=RiskWeightsConfig(
            power_weight=0.65,
            water_weight=0.15,
            transport_weight=0.10,
            hospital_weight=0.10,
            cascade_weight=0.10,
        ),
        persist=False,
    )
    rank_changes = {item["zone_slug"]: item["risk"]["rank_change"] for item in out["results"]}
    assert any(change != 0 for change in rank_changes.values())
    # Verify rank_change == baseline_rank - scenario_rank for every zone
    for item in out["results"]:
        r = item["risk"]
        assert r["rank_change"] == item["baseline_rank"] - r["scenario_rank"]


def test_recommendations_structure_and_disclaimers(db_session: Session) -> None:
    out = run_simulation(
        db_session,
        target_temp_c=45.0,
        grid_capacity_reduction_pct=20.0,
        persist=False,
    )
    recs = {r["zone_slug"]: r for r in out["recommendations"]}
    assert len(recs) == 14

    dilsukh = recs["dilsukhnagar"]
    assert dilsukh["priority"] in {"high", "critical"}
    assert len(dilsukh["triggering_risk_factors"]) >= 2
    assert len(dilsukh["recommended_actions"]) >= 2
    assert "not an official government directive" in dilsukh["disclaimer"].lower()
