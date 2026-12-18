"""API routes for priority zone preparedness recommendations."""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from backend.api.schemas.response import RecommendationsResponse
from backend.config import AssumptionProfileName, settings
from backend.core.simulation_service import run_simulation
from backend.database.connection import get_db

router = APIRouter(prefix="/recommendations", tags=["Recommendations"])


@router.get("", response_model=RecommendationsResponse, summary="Get priority actions by zone")
def get_recommendations(
    target_temp_c: Optional[float] = Query(
        default=None,
        ge=settings.provenance.min_temp_c,
        le=settings.provenance.max_temp_c,
    ),
    delta_temp_c: Optional[float] = Query(
        default=None,
        ge=settings.provenance.min_delta_temp_c,
        le=settings.provenance.max_delta_temp_c,
    ),
    grid_capacity_reduction_pct: float = Query(default=0.0, ge=0.0, le=100.0),
    assumption_profile: AssumptionProfileName = Query(default="CENTRAL"),
    zone_id: Optional[str] = Query(
        default=None,
        description="Optional zone slug, name, or rank to filter recommendations.",
    ),
    db: Session = Depends(get_db),
) -> RecommendationsResponse:
    """Return actionable preparedness recommendations tied to simulated sector scores."""
    if target_temp_c is not None and delta_temp_c is not None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Provide either target_temp_c or delta_temp_c, not both.",
        )

    try:
        sim_out = run_simulation(
            db=db,
            target_temp_c=target_temp_c,
            delta_temp_c=0.0 if (target_temp_c is None and delta_temp_c is None) else delta_temp_c,
            grid_capacity_reduction_pct=grid_capacity_reduction_pct,
            zone_ids=[zone_id] if zone_id else None,
            assumption_profile=assumption_profile,
            persist=False,
        )
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    recs = sim_out["recommendations"]
    return RecommendationsResponse(
        scenario_name=sim_out["input_scenario"]["scenario_name"],
        assumption_profile=assumption_profile,
        count=len(recs),
        recommendations=recs,
    )
