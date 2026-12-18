import { apiRequest } from "./client";
import type { SimulationRequest, SimulationResponse } from "../types/api";

export function runScenarioSimulation(
  payload: SimulationRequest
): Promise<SimulationResponse> {
  return apiRequest<SimulationResponse>("/simulate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
