/**
 * Small, dependency-free geo helpers used by both the server engine and the client.
 */
import type { GeoPolygon } from './types';

const EARTH_RADIUS_KM = 6371;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance between two lat/lng points in kilometres (haversine formula). */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Average speed of a rescue vehicle moving through flooded streets. */
export const FLOOD_SPEED_KMH = 20;

/** Travel time in whole minutes at flood speed (minimum 1 minute). */
export function etaMinutes(distanceKm: number, speedKmh = FLOOD_SPEED_KMH): number {
  return Math.max(1, Math.round((distanceKm / speedKmh) * 60));
}

/**
 * Ray-casting point-in-polygon test for a single ring.
 * `ring` is a list of [lng, lat] pairs (GeoJSON order). Works for closed or open rings.
 */
export function pointInRing(lat: number, lng: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const crosses = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

/**
 * True when the point is inside a GeoJSON polygon: inside the outer ring and
 * outside every hole.
 */
export function pointInPolygon(lat: number, lng: number, polygon: GeoPolygon): boolean {
  const [outer, ...holes] = polygon.coordinates;
  if (!outer || outer.length < 3) return false;
  if (!pointInRing(lat, lng, outer)) return false;
  return !holes.some((hole) => pointInRing(lat, lng, hole));
}

/** Arithmetic centre of a polygon's outer ring, returned as [lat, lng]. */
export function polygonCentroid(polygon: GeoPolygon): [number, number] {
  const ring = polygon.coordinates[0] ?? [];
  if (ring.length === 0) return [0, 0];
  const sum = ring.reduce((acc, [lng, lat]) => [acc[0] + lat, acc[1] + lng], [0, 0]);
  return [sum[0] / ring.length, sum[1] / ring.length];
}

export function googleMapsDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`;
}
