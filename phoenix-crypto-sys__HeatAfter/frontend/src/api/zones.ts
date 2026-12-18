import { apiRequest } from "./client";
import type { ZoneListResponse, ZoneOut } from "../types/api";

export function fetchZones(): Promise<ZoneListResponse> {
  return apiRequest<ZoneListResponse>("/zones");
}

export function fetchZoneDetail(zoneId: string): Promise<ZoneOut> {
  return apiRequest<ZoneOut>(`/zones/${encodeURIComponent(zoneId)}`);
}
