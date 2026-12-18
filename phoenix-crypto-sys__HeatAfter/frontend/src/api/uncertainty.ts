import { apiRequest } from "./client";
import type { SimulationRequest, UncertaintyResponse } from "../types/api";

export function runUncertaintySimulation(
  payload: SimulationRequest
): Promise<UncertaintyResponse> {
  return apiRequest<UncertaintyResponse>("/simulate/uncertainty", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
