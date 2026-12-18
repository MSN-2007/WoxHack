import { apiRequest } from "./client";
import type { AssumptionProfile, RecommendationsResponse } from "../types/api";

export interface RecommendationsQuery {
  target_temp_c?: number;
  delta_temp_c?: number;
  grid_capacity_reduction_pct?: number;
  assumption_profile?: AssumptionProfile;
  zone_id?: string;
}

export function fetchRecommendations(
  query: RecommendationsQuery = {}
): Promise<RecommendationsResponse> {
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
  if (query.assumption_profile) {
    params.set("assumption_profile", query.assumption_profile);
  }
  if (query.zone_id) {
    params.set("zone_id", query.zone_id);
  }
  const qs = params.toString();
  return apiRequest<RecommendationsResponse>(`/recommendations${qs ? `?${qs}` : ""}`);
}
