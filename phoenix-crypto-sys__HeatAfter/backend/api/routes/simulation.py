"""API routes for what-if heat simulations and uncertainty analysis."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.api.schemas.simulation import (
    SimulationRequest,
    SimulationResponse,
    UncertaintyResponse,
)
from backend.config import RiskWeightsConfig, settings
from backend.core.simulation_service import run_simulation
from backend.core.uncertainty_engine import run_uncertainty_analysis
from backend.database.connection import get_db

router = APIRouter(prefix="/simulate", tags=["Simulation"])


def _resolve_weights(payload: SimulationRequest) -> RiskWeightsConfig | None:
    if payload.weights is None:
        return None
    return RiskWeightsConfig(
        power_weight=payload.weights.power_weight,
        water_weight=payload.weights.water_weight,
        transport_weight=payload.weights.transport_weight,
        hospital_weight=payload.weights.hospital_weight,
        cascade_weight=payload.weights.cascade_weight,
        critical_threshold=settings.risk_weights.critical_threshold,
        high_threshold=settings.risk_weights.high_threshold,
        moderate_threshold=settings.risk_weights.moderate_threshold,
        sector_high_stress_threshold=settings.risk_weights.sector_high_stress_threshold,
    )


@router.post("", response_model=SimulationResponse, summary="Run a what-if heat & cascade simulation")
def simulate_heat_scenario(
    payload: SimulationRequest,
    db: Session = Depends(get_db),
) -> SimulationResponse:
    """Simulate direct impacts, cascading dependencies, rankings, and recommendations."""
    weights_cfg = _resolve_weights(payload)

    try:
        output = run_simulation(
            db=db,
            target_temp_c=payload.target_temp_c,
            delta_temp_c=payload.delta_temp_c,
            scenario_name=payload.scenario,
            grid_capacity_reduction_pct=payload.grid_capacity_reduction_pct,
            water_disruption_input=payload.water_disruption_input,
            transport_disruption_input=payload.transport_disruption_input,
            zone_ids=payload.resolved_zone_ids(),
            assumption_profile=payload.assumption_profile,
            weights_override=weights_cfg,
            persist=payload.persist,
        )
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)) from exc

    return SimulationResponse.model_validate(output)


@router.post(
    "/uncertainty",
    response_model=UncertaintyResponse,
    summary="Run assumption sensitivity analysis across LOW, CENTRAL, and HIGH profiles",
)
def simulate_uncertainty(
    payload: SimulationRequest,
    db: Session = Depends(get_db),
) -> UncertaintyResponse:
    """Run the same scenario under LOW, CENTRAL, and HIGH assumption profiles."""
    weights_cfg = _resolve_weights(payload)

    try:
        output = run_uncertainty_analysis(
            db=db,
            target_temp_c=payload.target_temp_c,
            delta_temp_c=payload.delta_temp_c,
            scenario_name=payload.scenario,
            grid_capacity_reduction_pct=payload.grid_capacity_reduction_pct,
            water_disruption_input=payload.water_disruption_input,
            transport_disruption_input=payload.transport_disruption_input,
            zone_ids=payload.resolved_zone_ids(),
            weights_override=weights_cfg,
        )
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)) from exc

    return UncertaintyResponse.model_validate(output)
