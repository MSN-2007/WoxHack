import { apiRequest } from "./client";
import type { HealthResponse, MetadataResponse, RootInfoResponse } from "../types/api";

export function fetchRootInfo(): Promise<RootInfoResponse> {
  return apiRequest<RootInfoResponse>("/");
}

export function fetchHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>("/health");
}

export function fetchMetadata(): Promise<MetadataResponse> {
  return apiRequest<MetadataResponse>("/metadata");
}
