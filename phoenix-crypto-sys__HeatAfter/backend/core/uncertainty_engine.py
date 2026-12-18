"""Uncertainty and assumption sensitivity engine across LOW, CENTRAL, and HIGH profiles."""

from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from backend.config import AssumptionProfileName, RiskWeightsConfig, settings
from backend.core.simulation_service import run_simulation


PROFILE_ORDER: tuple[AssumptionProfileName, ...] = ("LOW", "CENTRAL", "HIGH")


def run_uncertainty_analysis(
    db: Session,
    target_temp_c: Optional[float] = None,
    delta_temp_c: Optional[float] = None,
    scenario_name: Optional[str] = None,
    grid_capacity_reduction_pct: float = 0.0,
    water_disruption_input: float = 0.0,
    transport_disruption_input: float = 0.0,
    zone_ids: Optional[List[str]] = None,
    weights_override: Optional[RiskWeightsConfig] = None,
) -> Dict[str, Any]:
    """
    Run the exact same scenario under LOW, CENTRAL, and HIGH assumption profiles.

    Produces deterministic scenario uncertainty bands / assumption sensitivity analysis
    (NOT statistical confidence intervals).
    """
    weights_cfg = weights_override or settings.risk_weights
    profile_outputs: Dict[str, Dict[str, Any]] = {}
    per_zone_profiles: Dict[str, Dict[str, Dict[str, Any]]] = {}

    for prof in PROFILE_ORDER:
        sim = run_simulation(
            db=db,
            target_temp_c=target_temp_c,
            delta_temp_c=delta_temp_c,
            scenario_name=scenario_name,
            grid_capacity_reduction_pct=grid_capacity_reduction_pct,
            water_disruption_input=water_disruption_input,
            transport_disruption_input=transport_disruption_input,
            zone_ids=zone_ids,
            assumption_profile=prof,
            weights_override=weights_cfg,
            persist=False,
        )
        profile_outputs[prof] = sim
        for item in sim["results"]:
            slug = item["zone_slug"]
            per_zone_profiles.setdefault(slug, {})[prof] = item

    zone_uncertainty: List[Dict[str, Any]] = []
    persistent_high_risk_zones: List[str] = []
    rank_volatile_zones: List[str] = []

    central_results = profile_outputs["CENTRAL"]["results"]
    shift_threshold = settings.uncertainty.significant_rank_shift_threshold
    high_threshold = weights_cfg.high_threshold

    for central_item in central_results:
        slug = central_item["zone_slug"]
        low_item = per_zone_profiles[slug]["LOW"]
        high_item = per_zone_profiles[slug]["HIGH"]

        low_score = low_item["risk"]["risk_score"]
        central_score = central_item["risk"]["risk_score"]
        high_score = high_item["risk"]["risk_score"]
        risk_range = round(max(low_score, central_score, high_score) - min(low_score, central_score, high_score), 4)

        low_rank = low_item["risk"]["scenario_rank"]
        central_rank = central_item["risk"]["scenario_rank"]
        high_rank = high_item["risk"]["scenario_rank"]
        rank_spread = max(low_rank, central_rank, high_rank) - min(low_rank, central_rank, high_rank)

        always_high = (
            low_score >= high_threshold
            and central_score >= high_threshold
            and high_score >= high_threshold
        )
        significant_shift = rank_spread >= shift_threshold

        if always_high:
            persistent_high_risk_zones.append(central_item["zone"])
        if significant_shift:
            rank_volatile_zones.append(central_item["zone"])

        sensitivity_note = (
            f"Risk spans {min(low_score, high_score):.3f}–{max(low_score, high_score):.3f} "
            f"(range={risk_range:.3f}) across LOW/CENTRAL/HIGH assumptions; "
            f"rank varies across #{low_rank}/#{central_rank}/#{high_rank} (spread={rank_spread})."
        )
        if always_high:
            sensitivity_note += " Remains high-risk across all three assumption profiles."

        zone_uncertainty.append(
            {
                "zone_slug": slug,
                "zone": central_item["zone"],
                "lat": central_item["lat"],
                "lng": central_item["lng"],
                "risk_scores": {
                    "LOW": low_score,
                    "CENTRAL": central_score,
                    "HIGH": high_score,
                },
                "risk_range": risk_range,
                "rankings": {
                    "LOW": low_rank,
                    "CENTRAL": central_rank,
                    "HIGH": high_rank,
                },
                "rank_spread": rank_spread,
                "sector_stress_by_profile": {
                    "LOW": low_item["final_stress"],
                    "CENTRAL": central_item["final_stress"],
                    "HIGH": high_item["final_stress"],
                },
                "persistent_high_risk": always_high,
                "significant_rank_shift": significant_shift,
                "sensitivity_explanation": sensitivity_note,
            }
        )

    return {
        "analysis_type": "Scenario uncertainty bands / Assumption sensitivity analysis",
        "disclaimer": settings.uncertainty.disclaimer,
        "input_scenario": profile_outputs["CENTRAL"]["input_scenario"],
        "data_status": settings.provenance.data_status,
        "profiles_summary": {
            prof: {
                "description": settings.uncertainty.profiles[prof].description,
                "heat_sensitivity_multiplier": settings.uncertainty.profiles[prof].heat_sensitivity_multiplier,
                "grid_sensitivity_multiplier": settings.uncertainty.profiles[prof].grid_sensitivity_multiplier,
                "cascade_multiplier": settings.uncertainty.profiles[prof].cascade_multiplier,
            }
            for prof in PROFILE_ORDER
        },
        "persistent_high_risk_zones": persistent_high_risk_zones,
        "rank_volatile_zones": rank_volatile_zones,
        "zone_uncertainty": zone_uncertainty,
        "profile_runs": {
            prof: {
                "results": profile_outputs[prof]["results"],
                "recommendations": profile_outputs[prof]["recommendations"],
            }
            for prof in PROFILE_ORDER
        },
    }
