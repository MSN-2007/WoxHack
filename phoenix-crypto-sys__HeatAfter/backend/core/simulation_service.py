"""End-to-end simulation pipeline orchestrator and MapLibre/Deck.gl GeoJSON builder."""

from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from backend.config import AssumptionProfileName, RiskWeightsConfig, settings
from backend.core.cascade_engine import compute_cascade_impacts
from backend.core.heat_engine import evaluate_heat_scenario
from backend.core.impact_engine import compute_direct_impacts
from backend.core.recommendation_engine import generate_recommendations_for_zones
from backend.core.vulnerability_engine import evaluate_zone_risk, rank_evaluated_zones
from backend.database.models import Zone
from backend.database.repository import (
    get_zones_by_identifiers,
    list_zones,
    save_simulation_run,
)


def run_simulation(
    db: Session,
    target_temp_c: Optional[float] = None,
    delta_temp_c: Optional[float] = None,
    scenario_name: Optional[str] = None,
    grid_capacity_reduction_pct: float = 0.0,
    water_disruption_input: float = 0.0,
    transport_disruption_input: float = 0.0,
    zone_ids: Optional[List[str]] = None,
    assumption_profile: AssumptionProfileName = "CENTRAL",
    weights_override: Optional[RiskWeightsConfig] = None,
    persist: bool = True,
) -> Dict[str, Any]:
    """Run a conditional what-if heat & cascade simulation for selected zones or all 14 zones."""
    weights_cfg = weights_override or settings.risk_weights
    profile_cfg = settings.uncertainty.profiles[assumption_profile]

    if zone_ids:
        target_zones: List[Zone] = get_zones_by_identifiers(db, zone_ids)
        target_slugs: Optional[List[str]] = [z.zone_slug for z in target_zones]
    else:
        target_zones = list_zones(db)
        if not target_zones:
            raise RuntimeError("No zones loaded in database; run database seed first.")
        target_slugs = None

    evaluated_items: List[Dict[str, Any]] = []
    resolved_name = ""

    for z in target_zones:
        heat_ctx = evaluate_heat_scenario(
            base_temp_c=z.temp_c,
            target_temp_c=target_temp_c,
            delta_temp_c=delta_temp_c,
            scenario_name=scenario_name,
        )
        resolved_name = heat_ctx.scenario_name

        direct_res = compute_direct_impacts(
            baseline_power=z.power_stress,
            baseline_water=z.water_stress,
            baseline_transport=z.transport_stress,
            baseline_hospital=z.hospital_stress,
            heat_ctx=heat_ctx,
            grid_capacity_reduction_pct=grid_capacity_reduction_pct,
            water_disruption_input=water_disruption_input,
            transport_disruption_input=transport_disruption_input,
            heat_multiplier=profile_cfg.heat_sensitivity_multiplier,
            grid_multiplier=profile_cfg.grid_sensitivity_multiplier,
        )

        cascade_res = compute_cascade_impacts(
            direct_result=direct_res,
            baseline_cascade_strength=z.cascade_strength,
            cascade_multiplier=profile_cfg.cascade_multiplier,
        )

        risk_summary = evaluate_zone_risk(
            zone_name=z.name,
            zone_slug=z.zone_slug,
            baseline_rank=z.rank,
            direct_result=direct_res,
            cascade_result=cascade_res,
            weights_cfg=weights_cfg,
        )

        evaluated_items.append(
            {
                "zone_slug": z.zone_slug,
                "zone": z.name,
                "lat": z.lat,
                "lng": z.lng,
                "baseline_rank": z.rank,
                "base_temp_c": z.temp_c,
                "delta_temp_c": heat_ctx.delta_temp_c,
                "effective_temp_c": heat_ctx.effective_temp_c,
                "heat_intensity": heat_ctx.heat_intensity,
                "baseline_stress": {k: round(v, 4) for k, v in direct_res.baseline_stress.items()},
                "direct_heat_stress": {k: round(v, 4) for k, v in direct_res.direct_heat_delta.items()},
                "disruption_shock_delta": {
                    k: round(v, 4) for k, v in direct_res.disruption_shock_delta.items()
                },
                "direct_delta": {k: round(v, 4) for k, v in direct_res.direct_delta.items()},
                "direct_stress": {k: round(v, 4) for k, v in direct_res.direct_stress.items()},
                "additional_cascade_stress": {
                    k: round(v, 4) for k, v in cascade_res.additional_cascade_stress.items()
                },
                "final_stress": {k: round(v, 4) for k, v in cascade_res.final_stress.items()},
                "driver_notes": direct_res.driver_notes,
                "cascade": {
                    "baseline_cascade_strength": round(cascade_res.baseline_cascade_strength, 4),
                    "dynamic_cascade_delta": round(cascade_res.dynamic_cascade_delta, 4),
                    "effective_cascade_strength": round(cascade_res.effective_cascade_strength, 4),
                    "incoming_dependency_effects": cascade_res.incoming_dependency_effects,
                    "dependency_impacts": cascade_res.dependency_impacts,
                    "dependency_chain_explanation": cascade_res.dependency_chain_explanation,
                },
                "risk": risk_summary,
            }
        )

    ranked_items = rank_evaluated_zones(evaluated_items)
    recommendations = generate_recommendations_for_zones(ranked_items, cfg=weights_cfg)

    run_id: Optional[int] = None
    if persist:
        config_snapshot = {
            "assumption_profile": profile_cfg.model_dump(),
            "sector_sensitivity": settings.sector_sensitivity.model_dump(),
            "cascade": settings.cascade.model_dump(),
            "risk_weights": weights_cfg.model_dump(),
        }
        run_record = save_simulation_run(
            db=db,
            scenario_name=resolved_name,
            assumption_profile=assumption_profile,
            target_temp_c=target_temp_c,
            delta_temp_c=delta_temp_c,
            grid_capacity_reduction_pct=grid_capacity_reduction_pct,
            water_disruption_input=water_disruption_input,
            transport_disruption_input=transport_disruption_input,
            target_zone_slugs=target_slugs,
            config_snapshot=config_snapshot,
            simulated_items=ranked_items,
            recommendation_items=recommendations,
        )
        run_id = run_record.id

    critical_sectors = sorted(
        {
            sector
            for item in ranked_items
            for sector in item["risk"]["stressed_sectors"]
        }
    )

    return {
        "run_id": run_id,
        "input_scenario": {
            "scenario_name": resolved_name,
            "assumption_profile": assumption_profile,
            "target_temp_c": target_temp_c,
            "delta_temp_c": delta_temp_c,
            "grid_capacity_reduction_pct": grid_capacity_reduction_pct,
            "water_disruption_input": water_disruption_input,
            "transport_disruption_input": transport_disruption_input,
            "selected_zones": target_slugs,
        },
        "zone_count": len(ranked_items),
        "critical_infrastructure_sectors": critical_sectors,
        "data_status": settings.provenance.data_status,
        "temperature_concept": settings.provenance.temperature_concept,
        "temperature_disclaimer": (
            f"{settings.provenance.temperature_disclaimer} "
            "Scenario outputs are conditional simulations, not weather forecasts."
        ),
        "coordinate_disclaimer": settings.provenance.coordinate_disclaimer,
        "model_assumptions": {
            "profile": profile_cfg.model_dump(),
            "sector_sensitivity": settings.sector_sensitivity.model_dump(),
            "cascade": settings.cascade.model_dump(),
            "risk_weights": weights_cfg.model_dump(),
        },
        "results": ranked_items,
        "recommendations": recommendations,
    }


def build_geojson_feature_collection(sim_output: Dict[str, Any]) -> Dict[str, Any]:
    """Build a map-ready RFC 7946 Point FeatureCollection for MapLibre GL JS + Deck.gl."""
    features: List[Dict[str, Any]] = []
    cascade_connections: List[Dict[str, Any]] = []

    for item in sim_output["results"]:
        risk = item["risk"]
        fs = item["final_stress"]
        features.append(
            {
                "type": "Feature",
                "id": item["zone_slug"],
                "geometry": {
                    "type": "Point",
                    "coordinates": [item["lng"], item["lat"]],
                },
                "properties": {
                    "zone_slug": item["zone_slug"],
                    "zone": item["zone"],
                    "lat": item["lat"],
                    "lng": item["lng"],
                    "baseline_rank": item["baseline_rank"],
                    "scenario_rank": risk["scenario_rank"],
                    "rank_change": risk["rank_change"],
                    "base_temp_c": item["base_temp_c"],
                    "effective_temp_c": item["effective_temp_c"],
                    "heat_intensity": item["heat_intensity"],
                    "power_stress": fs["power_stress"],
                    "water_stress": fs["water_stress"],
                    "transport_stress": fs["transport_stress"],
                    "hospital_stress": fs["hospital_stress"],
                    "cascade_strength": item["cascade"]["effective_cascade_strength"],
                    "risk_direct": risk["risk_direct"],
                    "cascade_contribution": risk["cascade_contribution"],
                    "risk_score": risk["risk_score"],
                    "risk_level": risk["risk_level"],
                    "color_rgb": risk["color_rgb"],
                    "extrusion_height_m": round(risk["risk_score"] * 1200.0, 1),
                    "main_contributing_sectors": risk["main_contributing_sectors"],
                    "geometry_disclaimer": "locality_anchor_point_not_surveyed_polygon",
                },
            }
        )

        for edge in item["cascade"]["dependency_impacts"]:
            cascade_connections.append(
                {
                    "zone_slug": item["zone_slug"],
                    "zone": item["zone"],
                    "anchor_coordinates": [item["lng"], item["lat"]],
                    "from_sector": edge["from_sector"],
                    "to_sector": edge["to_sector"],
                    "added_stress": edge["added_stress"],
                    "explanation": edge["explanation"],
                }
            )

    return {
        "type": "FeatureCollection",
        "metadata": {
            "scenario": sim_output["input_scenario"],
            "data_status": sim_output["data_status"],
            "coordinate_disclaimer": sim_output["coordinate_disclaimer"],
            "feature_count": len(features),
        },
        "features": features,
        "cascade_connections": cascade_connections,
    }
