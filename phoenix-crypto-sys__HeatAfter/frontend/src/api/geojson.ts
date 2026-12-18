import { apiRequest } from "./client";
import type { AssumptionProfile, GeoJSONResponse } from "../types/api";

export interface GeoJSONQuery {
  target_temp_c?: number;
  delta_temp_c?: number;
  grid_capacity_reduction_pct?: number;
  water_disruption_input?: number;
  transport_disruption_input?: number;
  assumption_profile?: AssumptionProfile;
}

export function fetchMapGeoJSON(query: GeoJSONQuery = {}): Promise<GeoJSONResponse> {
  const params = new URLSearchParams();
  if (query.target_temp_c !== undefined) {
    params.set("target_temp_c", String(query.target_temp_c));
  }
  if (query.delta_temp_c !== undefined) {
    params.set("delta_temp_c", String(query.delta_temp_c));
  }
  if (query.grid_capacity_reduction_pct !== undefined) {
    params.set("grid_capacity_reduction_pct", String(query.grid_capacity_reduction_pct));
  }
  if (query.water_disruption_input !== undefined) {
    params.set("water_disruption_input", String(query.water_disruption_input));
  }
  if (query.transport_disruption_input !== undefined) {
    params.set("transport_disruption_input", String(query.transport_disruption_input));
  }
  if (query.assumption_profile) {
    params.set("assumption_profile", query.assumption_profile);
  }
  const qs = params.toString();
  return apiRequest<GeoJSONResponse>(`/map/geojson${qs ? `?${qs}` : ""}`);
}
