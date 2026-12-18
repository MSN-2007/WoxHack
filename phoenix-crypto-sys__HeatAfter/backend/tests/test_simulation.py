"""Tests for temperature scenarios, grid reduction, cascade DAG, and uncertainty profiles."""

import pytest
from sqlalchemy.orm import Session

from backend.core.heat_engine import validate_delta_temp, validate_target_temp
from backend.core.simulation_service import build_geojson_feature_collection, run_simulation
from backend.core.uncertainty_engine import run_uncertainty_analysis


@pytest.mark.parametrize("target_t", [43.0, 45.0, 47.0, 44.5])
def test_target_temperature_scenarios_all_14_zones_bounded(db_session: Session, target_t: float) -> None:
    out = run_simulation(db_session, target_temp_c=target_t, persist=True)
    assert out["run_id"] is not None
    assert out["zone_count"] == 14

    for item in out["results"]:
        assert item["effective_temp_c"] == pytest.approx(target_t, abs=1e-4)
        for val in item["final_stress"].values():
            assert 0.0 <= val <= 1.0
        assert 0.0 <= item["risk"]["risk_direct"] <= 1.0
        assert 0.0 <= item["risk"]["risk_score"] <= 1.0
        assert 0.0 <= item["cascade"]["effective_cascade_strength"] <= 1.0


@pytest.mark.parametrize("grid_pct", [0.0, 10.0, 20.0, 30.0, 25.0])
def test_grid_capacity_reduction_increases_power_and_cascades(db_session: Session, grid_pct: float) -> None:
    out = run_simulation(
        db_session,
        target_temp_c=45.0,
        grid_capacity_reduction_pct=grid_pct,
        zone_ids=["dilsukhnagar"],
        persist=False,
    )
    res = out["results"][0]
    assert 0.0 <= res["final_stress"]["power_stress"] <= 1.0
    if grid_pct > 0.0:
        assert res["disruption_shock_delta"]["power_stress"] > 0.0
        assert res["additional_cascade_stress"]["water_stress"] > 0.0
        assert res["additional_cascade_stress"]["hospital_stress"] > 0.0


def test_combined_disruptions_and_cascade_explanation(db_session: Session) -> None:
    out = run_simulation(
        db_session,
        target_temp_c=47.0,
        grid_capacity_reduction_pct=20.0,
        water_disruption_input=0.25,
        transport_disruption_input=0.30,
        zone_ids=["hitec-city", "uppal"],
        persist=False,
    )
    assert out["zone_count"] == 2
    for item in out["results"]:
        cascade = item["cascade"]
        assert len(cascade["dependency_impacts"]) == 5
        assert len(cascade["incoming_dependency_effects"]["hospital"]) == 3
        assert "Topological cascade" in cascade["dependency_chain_explanation"]


def test_uncertainty_profiles_produce_distinguishable_results(db_session: Session) -> None:
    unc = run_uncertainty_analysis(
        db_session,
        target_temp_c=45.0,
        grid_capacity_reduction_pct=20.0,
    )
    assert unc["analysis_type"] == "Scenario uncertainty bands / Assumption sensitivity analysis"
    assert len(unc["zone_uncertainty"]) == 14
    assert len(unc["persistent_high_risk_zones"]) >= 1

    for z in unc["zone_uncertainty"]:
        low_s = z["risk_scores"]["LOW"]
        cen_s = z["risk_scores"]["CENTRAL"]
        high_s = z["risk_scores"]["HIGH"]
        assert low_s < cen_s < high_s
        assert z["risk_range"] == pytest.approx(high_s - low_s, abs=1e-4)


def test_geojson_valid_point_features_without_polygons(db_session: Session) -> None:
    sim = run_simulation(db_session, target_temp_c=45.0, persist=False)
    gj = build_geojson_feature_collection(sim)
    assert gj["type"] == "FeatureCollection"
    assert len(gj["features"]) == 14
    assert len(gj["cascade_connections"]) > 0
    for feat in gj["features"]:
        assert feat["geometry"]["type"] == "Point"
        lng, lat = feat["geometry"]["coordinates"]
        assert 77.8 <= lng <= 79.0
        assert 16.8 <= lat <= 18.0
        assert feat["properties"]["geometry_disclaimer"] == "locality_anchor_point_not_surveyed_polygon"


def test_invalid_inputs_raise_errors(db_session: Session) -> None:
    with pytest.raises(LookupError):
        run_simulation(db_session, target_temp_c=45.0, zone_ids=["unknown-zone"], persist=False)
    with pytest.raises(ValueError):
        validate_target_temp(75.0)
    with pytest.raises(ValueError):
        validate_delta_temp(25.0)
