import { apiRequest } from "./client";
import type { AssumptionProfile, RiskRankingsResponse } from "../types/api";

export interface RankingsQuery {
  target_temp_c?: number;
  delta_temp_c?: number;
  grid_capacity_reduction_pct?: number;
  assumption_profile?: AssumptionProfile;
}

export function fetchRiskRankings(
  query: RankingsQuery = {}
): Promise<RiskRankingsResponse> {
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
  const qs = params.toString();
  return apiRequest<RiskRankingsResponse>(`/risk/rankings${qs ? `?${qs}` : ""}`);
}
