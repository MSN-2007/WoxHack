/**
 * Geo helpers for the engine. The core maths (haversine, ray casting) lives in
 * shared/geo.ts so the client can show the same distances; this module adds
 * server-side helpers for working with stored zones.
 */
import { pointInPolygon } from '@shared/geo';
import type { GeoPolygon, HazardType } from '@shared/types';

export { haversineKm, etaMinutes, pointInPolygon, pointInRing, FLOOD_SPEED_KMH } from '@shared/geo';

export interface ZoneShape {
  id: string;
  name: string;
  type: HazardType;
  severity: number;
  active: boolean;
  polygon: GeoPolygon;
}

/** Active zones that contain the point, most severe first. */
export function zonesContaining<Z extends ZoneShape>(lat: number, lng: number, zones: Z[]): Z[] {
  return zones
    .filter((z) => z.active && pointInPolygon(lat, lng, z.polygon))
    .sort((a, b) => b.severity - a.severity);
}

/** Validate that an unknown value is a usable GeoJSON polygon. */
export function isValidPolygon(value: unknown): value is GeoPolygon {
  if (!value || typeof value !== 'object') return false;
  const v = value as { type?: unknown; coordinates?: unknown };
  if (v.type !== 'Polygon' || !Array.isArray(v.coordinates) || v.coordinates.length === 0) return false;
  const outer = v.coordinates[0];
  return (
    Array.isArray(outer) &&
    outer.length >= 3 &&
    outer.every(
      (pt) =>
        Array.isArray(pt) &&
        pt.length >= 2 &&
        typeof pt[0] === 'number' &&
        typeof pt[1] === 'number' &&
        Math.abs(pt[0]) <= 180 &&
        Math.abs(pt[1]) <= 90,
    )
  );
}
