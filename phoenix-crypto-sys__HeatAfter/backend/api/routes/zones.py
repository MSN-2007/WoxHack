"""API routes for querying canonical v2 Hyderabad zones."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.api.schemas.response import ZoneListResponse
from backend.api.schemas.zone import ZoneOut
from backend.config import settings
from backend.database.connection import get_db
from backend.database.repository import get_zone_by_identifier, list_zones

router = APIRouter(prefix="/zones", tags=["Zones"])


@router.get("", response_model=ZoneListResponse, summary="List all 14 Hyderabad zones")
def read_zones(db: Session = Depends(get_db)) -> ZoneListResponse:
    """Return all canonical baseline zones ordered by rank, including lat/lng anchors."""
    zones = list_zones(db)
    return ZoneListResponse(
        count=len(zones),
        data_status=settings.provenance.data_status,
        temperature_disclaimer=settings.provenance.temperature_disclaimer,
        coordinate_disclaimer=settings.provenance.coordinate_disclaimer,
        zones=[ZoneOut.model_validate(z, from_attributes=True) for z in zones],
    )


@router.get("/{zone_id}", response_model=ZoneOut, summary="Get a single zone by slug, name, or rank")
def read_zone(zone_id: str, db: Session = Depends(get_db)) -> ZoneOut:
    """Retrieve baseline data, locality coordinates, and provenance for one zone."""
    zone = get_zone_by_identifier(db, zone_id)
    if zone is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Zone '{zone_id}' not found. Use GET /zones to inspect valid zone_slug or rank values.",
        )
    return ZoneOut.model_validate(zone, from_attributes=True)
