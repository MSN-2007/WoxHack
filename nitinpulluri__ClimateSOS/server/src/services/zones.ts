import { prisma } from '../prisma/client';
import type { GeoPolygon, HazardType } from '@shared/types';
import { zonesContaining, type ZoneShape } from '../engine/geo';
import { parseJson } from '../utils/json';
import type { HazardZone } from '@prisma/client';

export function toZoneShape(z: HazardZone): ZoneShape {
  return {
    id: z.id,
    name: z.name,
    type: z.type as HazardType,
    severity: z.severity,
    active: z.active,
    polygon: parseJson<GeoPolygon>(z.polygon, { type: 'Polygon', coordinates: [] }),
  };
}

/** Active zones parsed once per call. There are only ever a handful, so no cache is needed. */
export async function loadActiveZones(): Promise<ZoneShape[]> {
  const rows = await prisma.hazardZone.findMany({ where: { active: true } });
  return rows.map(toZoneShape);
}

export function zonesAt(lat: number, lng: number, zones: ZoneShape[]): ZoneShape[] {
  return zonesContaining(lat, lng, zones);
}
