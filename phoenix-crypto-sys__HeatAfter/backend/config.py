"""Central configuration and transparent scenario assumptions for the HeatAfter backend."""

from pathlib import Path
from typing import Dict, Literal
from pydantic import BaseModel, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


PROJECT_ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = Path(__file__).resolve().parent
RAW_DATA_DIR = BACKEND_DIR / "data" / "raw"
PROCESSED_DATA_DIR = BACKEND_DIR / "data" / "processed"
METADATA_DATA_DIR = BACKEND_DIR / "data" / "metadata"

AssumptionProfileName = Literal["LOW", "CENTRAL", "HIGH"]


class DatasetProvenanceConfig(BaseModel):
    """Explicit provenance, coordinate disclaimer, and limitations for the starter v2 dataset."""

    dataset_name: str = "Synthetic/Hybrid Hyderabad Demonstration Dataset (v2)"
    dataset_version: str = "2.0.0-starter-hybrid"
    pilot_city: str = "Hyderabad, Telangana, India"
    data_status: str = "synthetic_hybrid_scenario_input"
    confidence: str = "low_prototype_scenario"
    source_note: str = (
        "Synthetic/Hybrid Hyderabad Demonstration Dataset (v2) with locality coordinates for "
        "WoxHack Problem Statement 8.3. Not verified ward-level sensor measurements, official utility "
        "outage records, or satellite LST. Note: upstream starter README wording ('Verified 14-zone "
        "dataset') was corrected in documentation to prevent misrepresenting synthetic inputs as verified."
    )
    temperature_concept: str = "scenario_reference_temperature_c"
    temperature_disclaimer: str = (
        "temp_c is a hypothetical scenario reference temperature in Celsius, not observed IMD air "
        "temperature, satellite land surface temperature (LST), or Urban Heat Island (UHI) intensity."
    )
    coordinate_disclaimer: str = (
        "Supplied lat/lng coordinates are locality map anchors for point/heatmap rendering, not "
        "surveyed administrative ward or zone polygon boundaries."
    )
    missing_exposure_policy: str = (
        "Zone-level population exposure and hospital bed capacity datasets are not yet integrated; "
        "these indicators are marked unobserved rather than treated as zero vulnerability."
    )
    units: Dict[str, str] = Field(
        default_factory=lambda: {
            "temp_c": "degrees_celsius (scenario reference)",
            "target_temp_c": "degrees_celsius (what-if scenario temperature)",
            "delta_temp_c": "degrees_celsius (hypothetical temperature change)",
            "grid_capacity_reduction_pct": "percentage [0.0, 100.0] (what-if power capacity loss)",
            "water_disruption_input": "normalized_shock [0.0, 1.0]",
            "transport_disruption_input": "normalized_shock [0.0, 1.0]",
            "power_stress": "normalized_index [0.0, 1.0]",
            "water_stress": "normalized_index [0.0, 1.0]",
            "transport_stress": "normalized_index [0.0, 1.0]",
            "hospital_stress": "normalized_index [0.0, 1.0]",
            "cascade_strength": "normalized_index [0.0, 1.0]",
            "risk_direct": "normalized_score [0.0, 1.0]",
            "risk_score": "normalized_score [0.0, 1.0]",
            "lat": "WGS84 decimal degrees latitude (locality anchor)",
            "lng": "WGS84 decimal degrees longitude (locality anchor)",
        }
    )
    min_temp_c: float = 20.0
    max_temp_c: float = 60.0
    min_delta_temp_c: float = -5.0
    max_delta_temp_c: float = 12.0
    hyderabad_lat_bounds: tuple[float, float] = (16.8, 18.0)
    hyderabad_lng_bounds: tuple[float, float] = (77.8, 79.0)


class SectorSensitivityConfig(BaseModel):
    """Configurable uncalibrated scenario sensitivities per infrastructure sector."""

    # Electricity: cooling surge sensitivity + grid capacity reduction sensitivity
    power_temp_sensitivity: float = 0.048
    power_baseline_load_factor: float = 0.60
    power_baseline_amp_factor: float = 0.40
    grid_reduction_sensitivity: float = 0.65

    # Water: heat demand sensitivity (pumping dependence comes from electricity cascade)
    water_temp_sensitivity: float = 0.032
    water_baseline_load_factor: float = 0.50
    water_baseline_amp_factor: float = 0.50

    # Transportation: thermal exposure sensitivity + smooth ramp above pivot
    transport_temp_sensitivity: float = 0.036
    transport_baseline_load_factor: float = 0.50
    transport_baseline_amp_factor: float = 0.50
    transport_heat_ramp_pivot_c: float = 40.0
    transport_heat_ramp_gain: float = 0.004

    # Healthcare: heat-illness demand sensitivity + smooth ramp above pivot
    hospital_temp_sensitivity: float = 0.038
    hospital_baseline_load_factor: float = 0.50
    hospital_baseline_amp_factor: float = 0.50
    hospital_heat_ramp_pivot_c: float = 41.0
    hospital_heat_ramp_gain: float = 0.005

    calibration_status: str = (
        "Scenario prototype parameters (uncalibrated). Intended for transparent sensitivity exploration, "
        "not empirical outage forecasting."
    )


class CascadeDependencyConfig(BaseModel):
    """Directed acyclic cascade coupling coefficients (uncalibrated scenario parameters)."""

    # 1-pass DAG edges: power -> water, power -> transport, and (power, water, transport) -> hospital
    power_to_water: float = 0.35
    power_to_transport: float = 0.20
    power_to_hospital: float = 0.25
    water_to_hospital: float = 0.30
    transport_to_hospital: float = 0.20

    # Multiplier converting cumulative indirect sector deltas into dynamic cascade strength
    cascade_strength_scale: float = 2.5


class AssumptionProfileParams(BaseModel):
    """Multipliers defining LOW, CENTRAL, and HIGH assumption sensitivity profiles."""

    label: AssumptionProfileName
    description: str
    heat_sensitivity_multiplier: float
    grid_sensitivity_multiplier: float
    cascade_multiplier: float


class UncertaintyProfilesConfig(BaseModel):
    """Scenario uncertainty band profiles (NOT statistical confidence intervals)."""

    disclaimer: str = (
        "Scenario uncertainty bands / assumption sensitivity analysis across LOW, CENTRAL, and HIGH "
        "parameter profiles. These are deterministic assumption bounds, not statistical confidence intervals."
    )
    significant_rank_shift_threshold: int = 2
    profiles: Dict[AssumptionProfileName, AssumptionProfileParams] = Field(
        default_factory=lambda: {
            "LOW": AssumptionProfileParams(
                label="LOW",
                description="Lower heat sensitivity (0.70x) and weaker inter-sector cascade coupling (0.65x).",
                heat_sensitivity_multiplier=0.70,
                grid_sensitivity_multiplier=0.75,
                cascade_multiplier=0.65,
            ),
            "CENTRAL": AssumptionProfileParams(
                label="CENTRAL",
                description="Default documented scenario assumptions (1.00x).",
                heat_sensitivity_multiplier=1.00,
                grid_sensitivity_multiplier=1.00,
                cascade_multiplier=1.00,
            ),
            "HIGH": AssumptionProfileParams(
                label="HIGH",
                description="Higher heat sensitivity (1.35x) and stronger inter-sector cascade coupling (1.35x).",
                heat_sensitivity_multiplier=1.35,
                grid_sensitivity_multiplier=1.25,
                cascade_multiplier=1.35,
            ),
        }
    )


class RiskWeightsConfig(BaseModel):
    """Configurable weights for direct risk, cascade contribution, and risk bands."""

    power_weight: float = 0.25
    water_weight: float = 0.25
    transport_weight: float = 0.25
    hospital_weight: float = 0.25
    cascade_weight: float = 0.10

    critical_threshold: float = 0.70
    high_threshold: float = 0.60
    moderate_threshold: float = 0.45
    sector_high_stress_threshold: float = 0.60


class Settings(BaseSettings):
    """Application settings loaded from environment variables or defaults."""

    model_config = SettingsConfigDict(
        env_file=str(PROJECT_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "HeatAfter Backend API"
    app_version: str = "0.2.0"
    app_env: str = "development"
    debug: bool = True

    database_url: str = f"sqlite:///{(PROCESSED_DATA_DIR / 'heatafter.db').as_posix()}"
    cors_origins: str = (
        "http://localhost:3000,http://127.0.0.1:3000,"
        "http://localhost:5173,http://127.0.0.1:5173"
    )
    log_level: str = "INFO"

    provenance: DatasetProvenanceConfig = Field(default_factory=DatasetProvenanceConfig)
    sector_sensitivity: SectorSensitivityConfig = Field(default_factory=SectorSensitivityConfig)
    cascade: CascadeDependencyConfig = Field(default_factory=CascadeDependencyConfig)
    uncertainty: UncertaintyProfilesConfig = Field(default_factory=UncertaintyProfilesConfig)
    risk_weights: RiskWeightsConfig = Field(default_factory=RiskWeightsConfig)

    @property
    def cors_origin_list(self) -> list[str]:
        """Parse comma-separated CORS origins cleanly."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
