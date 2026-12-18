"""Pydantic schemas for what-if scenario simulations and uncertainty analysis."""

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, model_validator

from backend.config import AssumptionProfileName, settings
from backend.core.heat_engine import DELTA_TEMP_PRESETS, TARGET_TEMP_PRESETS
from backend.api.schemas.zone import RiskBreakdownOut, ZoneRecommendationOut


class CustomRiskWeightsIn(BaseModel):
    """Optional configurable weights overriding default risk calculation."""

    power_weight: float = Field(default=0.25, ge=0.0, le=1.0)
    water_weight: float = Field(default=0.25, ge=0.0, le=1.0)
    transport_weight: float = Field(default=0.25, ge=0.0, le=1.0)
    hospital_weight: float = Field(default=0.25, ge=0.0, le=1.0)
    cascade_weight: float = Field(default=0.10, ge=0.0, le=1.0)

    @model_validator(mode="after")
    def validate_sector_sum(self) -> "CustomRiskWeightsIn":
        total = self.power_weight + self.water_weight + self.transport_weight + self.hospital_weight
        if total <= 0.0:
            raise ValueError("At least one sector weight must be greater than 0.")
        return self


class SimulationRequest(BaseModel):
    """Request body for running a what-if heat and infrastructure disruption scenario."""

    scenario: Optional[str] = Field(
        default=None,
        description="Optional preset: 'baseline', '43C', '45C', '47C', '+1C', '+2C', '+3C'.",
    )
    target_temp_c: Optional[float] = Field(
        default=None,
        ge=settings.provenance.min_temp_c,
        le=settings.provenance.max_temp_c,
        description="Optional absolute scenario temperature (°C), e.g. 43.0, 45.0, 47.0.",
    )
    delta_temp_c: Optional[float] = Field(
        default=None,
        ge=settings.provenance.min_delta_temp_c,
        le=settings.provenance.max_delta_temp_c,
        description="Optional relative temperature increase (°C) from baseline.",
    )
    grid_capacity_reduction_pct: float = Field(
        default=0.0,
        ge=0.0,
        le=100.0,
        description="Grid electricity capacity reduction percentage (0, 10, 20, 30, or custom).",
    )
    water_disruption_input: float = Field(
        default=0.0,
        ge=0.0,
        le=1.0,
        description="Optional additional water disruption shock in [0.0, 1.0].",
    )
    transport_disruption_input: float = Field(
        default=0.0,
        ge=0.0,
        le=1.0,
        description="Optional additional transport disruption shock in [0.0, 1.0].",
    )
    zone_id: Optional[str] = Field(
        default=None,
        description="Single zone identifier (slug, exact name, or rank 1-14).",
    )
    zone_ids: Optional[List[str]] = Field(
        default=None,
        description="Optional list of zone identifiers. Omit both zone_id and zone_ids for all 14 zones.",
    )
    assumption_profile: AssumptionProfileName = Field(
        default="CENTRAL",
        description="Assumption sensitivity profile: 'LOW', 'CENTRAL', or 'HIGH'.",
    )
    weights: Optional[CustomRiskWeightsIn] = Field(
        default=None,
        description="Optional custom weighting overrides for direct and cascade risk.",
    )
    persist: bool = Field(
        default=True,
        description="Whether to persist this simulation run in the database.",
    )

    @model_validator(mode="after")
    def resolve_inputs(self) -> "SimulationRequest":
        if self.target_temp_c is not None and self.delta_temp_c is not None:
            raise ValueError("Provide either 'target_temp_c' or 'delta_temp_c', not both.")

        if self.target_temp_c is None and self.delta_temp_c is None and self.scenario:
            key = self.scenario.strip().lower().replace("°", "")
            if key in TARGET_TEMP_PRESETS:
                self.target_temp_c = TARGET_TEMP_PRESETS[key]
            elif key in DELTA_TEMP_PRESETS:
                self.delta_temp_c = DELTA_TEMP_PRESETS[key]
            else:
                supported = list(TARGET_TEMP_PRESETS.keys()) + list(DELTA_TEMP_PRESETS.keys())
                raise ValueError(
                    f"Unknown preset scenario '{self.scenario}'. Supported presets: {supported}, "
                    "or provide numeric 'target_temp_c' or 'delta_temp_c'."
                )
        elif self.target_temp_c is None and self.delta_temp_c is None:
            self.delta_temp_c = 0.0

        return self

    def resolved_zone_ids(self) -> Optional[List[str]]:
        """Combine zone_id and zone_ids cleanly."""
        combined: List[str] = []
        if self.zone_id:
            combined.append(self.zone_id)
        if self.zone_ids:
            combined.extend(self.zone_ids)
        return combined or None


class SectorStressMap(BaseModel):
    """Bounded normalized stress scores across all four infrastructure sectors."""

    power_stress: float
    water_stress: float
    transport_stress: float
    hospital_stress: float


class CascadeDependencyEdgeOut(BaseModel):
    """Single directed inter-sector dependency impact."""

    from_sector: str
    to_sector: str
    coefficient: float
    added_stress: float
    explanation: str


class CascadeBreakdownOut(BaseModel):
    """Cascade strength summary, incoming dependencies, and chain explanation."""

    baseline_cascade_strength: float
    dynamic_cascade_delta: float
    effective_cascade_strength: float
    incoming_dependency_effects: Dict[str, List[CascadeDependencyEdgeOut]]
    dependency_impacts: List[CascadeDependencyEdgeOut]
    dependency_chain_explanation: str


class SimulatedZoneOut(BaseModel):
    """Complete per-zone simulation result."""

    zone_slug: str
    zone: str
    lat: float
    lng: float
    baseline_rank: int
    base_temp_c: float
    delta_temp_c: float
    effective_temp_c: float
    heat_intensity: float
    baseline_stress: SectorStressMap
    direct_heat_stress: SectorStressMap
    disruption_shock_delta: SectorStressMap
    direct_delta: SectorStressMap
    direct_stress: SectorStressMap
    additional_cascade_stress: SectorStressMap
    final_stress: SectorStressMap
    driver_notes: Dict[str, str]
    cascade: CascadeBreakdownOut
    risk: RiskBreakdownOut


class SimulationResponse(BaseModel):
    """Full response returned by POST /simulate."""

    run_id: Optional[int] = None
    input_scenario: Dict[str, Any]
    zone_count: int
    critical_infrastructure_sectors: List[str]
    data_status: str
    temperature_concept: str
    temperature_disclaimer: str
    coordinate_disclaimer: str
    model_assumptions: Dict[str, Any]
    results: List[SimulatedZoneOut]
    recommendations: List[ZoneRecommendationOut]


class ZoneUncertaintyOut(BaseModel):
    """Assumption sensitivity summary for one zone across LOW, CENTRAL, and HIGH profiles."""

    zone_slug: str
    zone: str
    lat: float
    lng: float
    risk_scores: Dict[str, float]
    risk_range: float
    rankings: Dict[str, int]
    rank_spread: int
    sector_stress_by_profile: Dict[str, SectorStressMap]
    persistent_high_risk: bool
    significant_rank_shift: bool
    sensitivity_explanation: str


class UncertaintyResponse(BaseModel):
    """Response returned by POST /simulate/uncertainty."""

    analysis_type: str
    disclaimer: str
    input_scenario: Dict[str, Any]
    data_status: str
    profiles_summary: Dict[str, Any]
    persistent_high_risk_zones: List[str]
    rank_volatile_zones: List[str]
    zone_uncertainty: List[ZoneUncertaintyOut]
    profile_runs: Dict[str, Any]
