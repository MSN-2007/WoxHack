export type AssumptionProfile = "LOW" | "CENTRAL" | "HIGH";
export type RiskLevel = "critical" | "high" | "moderate" | "low";
export type SectorKey = "power" | "water" | "transport" | "hospital";

export interface RootInfoResponse {
  project: string;
  pilot_city: string;
  version: string;
  data_status: string;
  docs_url: string;
  endpoints: Record<string, string>;
}

export interface HealthResponse {
  status: string;
  database: string;
  zones_loaded: number;
  app_env: string;
}

export interface ZoneOut {
  zone_slug: string;
  rank: number;
  name: string;
  temp_c: number;
  lat: number;
  lng: number;
  power_stress: number;
  water_stress: number;
  transport_stress: number;
  hospital_stress: number;
  cascade_strength: number;
  risk_direct: number;
  risk_score: number;
  data_status: string;
  confidence: string;
  source_note: string;
  dataset_version: string;
  last_updated: string;
}

export interface ZoneListResponse {
  count: number;
  data_status: string;
  temperature_disclaimer: string;
  coordinate_disclaimer: string;
  zones: ZoneOut[];
}

export interface SectorStressMap {
  power_stress: number;
  water_stress: number;
  transport_stress: number;
  hospital_stress: number;
}

export interface CascadeEdge {
  from_sector: string;
  to_sector: string;
  coefficient: number;
  added_stress: number;
  explanation: string;
}

export interface CascadeBreakdown {
  baseline_cascade_strength: number;
  dynamic_cascade_delta: number;
  effective_cascade_strength: number;
  incoming_dependency_effects: Record<string, CascadeEdge[]>;
  dependency_impacts: CascadeEdge[];
  dependency_chain_explanation: string;
}

export interface RiskBreakdown {
  zone: string;
  zone_slug: string;
  baseline_rank: number;
  scenario_rank: number;
  rank_change: number;
  risk_direct: number;
  cascade_contribution: number;
  risk_score: number;
  risk_level: RiskLevel;
  color_rgb: [number, number, number];
  high_risk_flag: boolean;
  multi_sector_alert: boolean;
  stressed_sectors: string[];
  main_contributing_sectors: string[];
  why_ranked: string;
  population_exposure_status: string;
  healthcare_capacity_status: string;
  weights_applied: Record<string, number>;
}

export interface SimulatedZone {
  zone_slug: string;
  zone: string;
  lat: number;
  lng: number;
  baseline_rank: number;
  base_temp_c: number;
  delta_temp_c: number;
  effective_temp_c: number;
  heat_intensity: number;
  baseline_stress: SectorStressMap;
  direct_heat_stress: SectorStressMap;
  disruption_shock_delta: SectorStressMap;
  direct_delta: SectorStressMap;
  direct_stress: SectorStressMap;
  additional_cascade_stress: SectorStressMap;
  final_stress: SectorStressMap;
  driver_notes: Record<string, string>;
  cascade: CascadeBreakdown;
  risk: RiskBreakdown;
}

export interface SectorAction {
  sector: string;
  stress_score: number;
  actions: string[];
}

export interface ZoneRecommendation {
  zone: string;
  zone_slug: string;
  priority: RiskLevel;
  risk_score: number;
  triggering_risk_factors: string[];
  explanation: string;
  recommended_actions: string[];
  sector_actions: SectorAction[];
  disclaimer: string;
}

export interface SimulationRequest {
  scenario?: string;
  target_temp_c?: number;
  delta_temp_c?: number;
  grid_capacity_reduction_pct?: number;
  water_disruption_input?: number;
  transport_disruption_input?: number;
  zone_id?: string;
  zone_ids?: string[];
  assumption_profile?: AssumptionProfile;
  persist?: boolean;
}

export interface SimulationInputEcho {
  scenario_name: string;
  assumption_profile: AssumptionProfile;
  target_temp_c: number | null;
  delta_temp_c: number | null;
  grid_capacity_reduction_pct: number;
  water_disruption_input: number;
  transport_disruption_input: number;
  selected_zones: string[] | null;
}

export interface SimulationResponse {
  run_id: number | null;
  input_scenario: SimulationInputEcho;
  zone_count: number;
  critical_infrastructure_sectors: string[];
  data_status: string;
  temperature_concept: string;
  temperature_disclaimer: string;
  coordinate_disclaimer: string;
  model_assumptions: Record<string, unknown>;
  results: SimulatedZone[];
  recommendations: ZoneRecommendation[];
}

export interface ZoneUncertainty {
  zone_slug: string;
  zone: string;
  lat: number;
  lng: number;
  risk_scores: Record<AssumptionProfile, number>;
  risk_range: number;
  rankings: Record<AssumptionProfile, number>;
  rank_spread: number;
  sector_stress_by_profile: Record<AssumptionProfile, SectorStressMap>;
  persistent_high_risk: boolean;
  significant_rank_shift: boolean;
  sensitivity_explanation: string;
}

export interface UncertaintyResponse {
  analysis_type: string;
  disclaimer: string;
  input_scenario: SimulationInputEcho;
  data_status: string;
  profiles_summary: Record<
    AssumptionProfile,
    {
      description: string;
      heat_sensitivity_multiplier: number;
      grid_sensitivity_multiplier: number;
      cascade_multiplier: number;
    }
  >;
  persistent_high_risk_zones: string[];
  rank_volatile_zones: string[];
  zone_uncertainty: ZoneUncertainty[];
  profile_runs: Record<
    AssumptionProfile,
    {
      results: SimulatedZone[];
      recommendations: ZoneRecommendation[];
    }
  >;
}

export interface RiskRankingsResponse {
  scenario_name: string;
  assumption_profile: AssumptionProfile;
  count: number;
  high_risk_count: number;
  multi_sector_alert_count: number;
  rankings: RiskBreakdown[];
}

export interface RecommendationsResponse {
  scenario_name: string;
  assumption_profile: AssumptionProfile;
  count: number;
  recommendations: ZoneRecommendation[];
}

export interface MetadataResponse {
  dataset_name: string;
  dataset_version: string;
  pilot_city: string;
  data_status: string;
  confidence: string;
  source_note: string;
  temperature_concept: string;
  temperature_disclaimer: string;
  coordinate_disclaimer: string;
  missing_exposure_policy: string;
  units: Record<string, string>;
  sector_sensitivity_assumptions: Record<string, unknown>;
  cascade_dependency_coefficients: Record<string, unknown>;
  uncertainty_profiles: Record<string, unknown>;
  risk_weights: Record<string, unknown>;
  quality_summary: Record<string, unknown>;
}

export interface GeoJSONFeatureProperties {
  zone_slug: string;
  zone: string;
  lat: number;
  lng: number;
  baseline_rank: number;
  scenario_rank: number;
  rank_change: number;
  base_temp_c: number;
  effective_temp_c: number;
  heat_intensity: number;
  power_stress: number;
  water_stress: number;
  transport_stress: number;
  hospital_stress: number;
  cascade_strength: number;
  risk_direct: number;
  cascade_contribution: number;
  risk_score: number;
  risk_level: RiskLevel;
  color_rgb: [number, number, number];
  extrusion_height_m: number;
  main_contributing_sectors: string[];
  geometry_disclaimer: string;
}

export interface GeoJSONFeature {
  type: "Feature";
  id: string;
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
  properties: GeoJSONFeatureProperties;
}

export interface GeoJSONCascadeConnection {
  zone_slug: string;
  zone: string;
  anchor_coordinates: [number, number];
  from_sector: string;
  to_sector: string;
  added_stress: number;
  explanation: string;
}

export interface GeoJSONResponse {
  type: "FeatureCollection";
  metadata: {
    scenario: SimulationInputEcho;
    data_status: string;
    coordinate_disclaimer: string;
    feature_count: number;
  };
  features: GeoJSONFeature[];
  cascade_connections: GeoJSONCascadeConnection[];
}

export interface SessionSimulationEntry {
  id: string;
  timestamp: string;
  run_id: number | null;
  response: SimulationResponse;
}
