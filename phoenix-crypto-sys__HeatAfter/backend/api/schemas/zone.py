"""Pydantic schemas for Zone resources, risk breakdowns, and recommendations."""

from datetime import datetime
from typing import Dict, List
from pydantic import BaseModel, Field


class ZoneOut(BaseModel):
    """Canonical v2 zone baseline record with locality anchor coordinates and provenance."""

    zone_slug: str
    rank: int
    name: str
    temp_c: float
    lat: float
    lng: float
    power_stress: float = Field(ge=0.0, le=1.0)
    water_stress: float = Field(ge=0.0, le=1.0)
    transport_stress: float = Field(ge=0.0, le=1.0)
    hospital_stress: float = Field(ge=0.0, le=1.0)
    cascade_strength: float = Field(ge=0.0, le=1.0)
    risk_direct: float = Field(ge=0.0, le=1.0)
    risk_score: float = Field(ge=0.0, le=1.0)
    data_status: str
    confidence: str
    source_note: str
    dataset_version: str
    last_updated: datetime


class RiskBreakdownOut(BaseModel):
    """Decomposed risk calculation, rank shift, and vulnerability gap status."""

    zone: str
    zone_slug: str
    baseline_rank: int
    scenario_rank: int
    rank_change: int
    risk_direct: float
    cascade_contribution: float
    risk_score: float
    risk_level: str
    color_rgb: List[int]
    high_risk_flag: bool
    multi_sector_alert: bool
    stressed_sectors: List[str]
    main_contributing_sectors: List[str]
    why_ranked: str
    population_exposure_status: str
    healthcare_capacity_status: str
    weights_applied: Dict[str, float]


class SectorActionOut(BaseModel):
    """Sector-specific preparedness actions."""

    sector: str
    stress_score: float
    actions: List[str]


class ZoneRecommendationOut(BaseModel):
    """Zone-level priority recommendation tied to simulated stress scores."""

    zone: str
    zone_slug: str
    priority: str
    risk_score: float
    triggering_risk_factors: List[str]
    explanation: str
    recommended_actions: List[str]
    sector_actions: List[SectorActionOut]
    disclaimer: str
