"""FastAPI application entry point for the HeatAfter v2 backend."""

from contextlib import asynccontextmanager
import json
from typing import Optional

from fastapi import Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from backend.api.routes import recommendations, risk, simulation, zones
from backend.api.schemas.response import (
    GeoJSONFeatureCollectionResponse,
    HealthResponse,
    MetadataResponse,
    RootInfoResponse,
)
from backend.config import AssumptionProfileName, settings
from backend.core.simulation_service import build_geojson_feature_collection, run_simulation
from backend.database.connection import SessionLocal, get_db
from backend.database.repository import get_latest_metadata, init_db, list_zones, seed_initial_data


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize database schema and ensure canonical v2 starter zones are seeded on startup."""
    init_db()
    with SessionLocal() as db:
        seed_initial_data(db, write_report=True)
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "Modular backend API for HeatAfter — Predicting the Chain Reaction of Extreme Heat "
        "(Hyderabad, Telangana, India pilot; synthetic/hybrid demonstration v2)."
    ),
    lifespan=lifespan,
)

# Configurable CORS for frontend development (MapLibre GL JS + Deck.gl / React / Next.js).
# Do NOT set CORS_ORIGINS='*' in production when credentials or restricted access are required.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

app.include_router(zones.router)
app.include_router(simulation.router)
app.include_router(risk.router)
app.include_router(recommendations.router)


@app.get("/", response_model=RootInfoResponse, tags=["System"], summary="Backend discovery info")
def root() -> RootInfoResponse:
    """Return service overview, provenance status, and available endpoint paths."""
    return RootInfoResponse(
        project=settings.provenance.dataset_name,
        pilot_city=settings.provenance.pilot_city,
        version=settings.app_version,
        data_status=settings.provenance.data_status,
        docs_url="/docs",
        endpoints={
            "health": "/health",
            "zones": "/zones",
            "zone_detail": "/zones/{zone_id}",
            "risk_rankings": "/risk/rankings",
            "simulate": "/simulate",
            "simulate_uncertainty": "/simulate/uncertainty",
            "recommendations": "/recommendations",
            "metadata": "/metadata",
            "map_geojson": "/map/geojson",
        },
    )


@app.get("/health", response_model=HealthResponse, tags=["System"], summary="Service and database health")
def health(db: Session = Depends(get_db)) -> HealthResponse:
    """Verify API availability, database connectivity, and seeded zone count."""
    db.execute(text("SELECT 1"))
    zone_count = len(list_zones(db))
    return HealthResponse(
        status="ok",
        database="connected",
        zones_loaded=zone_count,
        app_env=settings.app_env,
    )


@app.get("/metadata", response_model=MetadataResponse, tags=["System"], summary="Dataset metadata and assumptions")
def metadata(db: Session = Depends(get_db)) -> MetadataResponse:
    """Return dataset provenance, units, modelling assumptions, and data-quality summary."""
    meta = get_latest_metadata(db)
    quality_summary = json.loads(meta.quality_summary_json) if meta else {}
    return MetadataResponse(
        dataset_name=settings.provenance.dataset_name,
        dataset_version=settings.provenance.dataset_version,
        pilot_city=settings.provenance.pilot_city,
        data_status=settings.provenance.data_status,
        confidence=settings.provenance.confidence,
        source_note=settings.provenance.source_note,
        temperature_concept=settings.provenance.temperature_concept,
        temperature_disclaimer=settings.provenance.temperature_disclaimer,
        coordinate_disclaimer=settings.provenance.coordinate_disclaimer,
        missing_exposure_policy=settings.provenance.missing_exposure_policy,
        units=settings.provenance.units,
        sector_sensitivity_assumptions=settings.sector_sensitivity.model_dump(),
        cascade_dependency_coefficients=settings.cascade.model_dump(),
        uncertainty_profiles=settings.uncertainty.model_dump(),
        risk_weights=settings.risk_weights.model_dump(),
        quality_summary=quality_summary,
    )


@app.get(
    "/map/geojson",
    response_model=GeoJSONFeatureCollectionResponse,
    tags=["Map & Frontend"],
    summary="GeoJSON Point FeatureCollection for MapLibre GL JS + Deck.gl",
)
def get_map_geojson(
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
    water_disruption_input: float = Query(default=0.0, ge=0.0, le=1.0),
    transport_disruption_input: float = Query(default=0.0, ge=0.0, le=1.0),
    assumption_profile: AssumptionProfileName = Query(default="CENTRAL"),
    db: Session = Depends(get_db),
) -> GeoJSONFeatureCollectionResponse:
    """Return map-ready Point GeoJSON (no fabricated polygons) and cascade connections."""
    if target_temp_c is not None and delta_temp_c is not None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Provide either target_temp_c or delta_temp_c, not both.",
        )

    sim_out = run_simulation(
        db=db,
        target_temp_c=target_temp_c,
        delta_temp_c=0.0 if (target_temp_c is None and delta_temp_c is None) else delta_temp_c,
        grid_capacity_reduction_pct=grid_capacity_reduction_pct,
        water_disruption_input=water_disruption_input,
        transport_disruption_input=transport_disruption_input,
        assumption_profile=assumption_profile,
        persist=False,
    )
    geojson = build_geojson_feature_collection(sim_out)
    return GeoJSONFeatureCollectionResponse.model_validate(geojson)
