import type { GeoPolygon, HazardType, HazardZoneDTO } from '@shared/types';
import { pointInPolygon } from '@shared/geo';
import type { HazardZone } from '@prisma/client';
import { prisma } from '../prisma/client';
import { AppError } from '../utils/errors';
import type { AuthUser } from '../middleware/auth';
import { getIO } from '../sockets/io';
import { rooms } from '../sockets/rooms';
import { toZoneShape } from './zones';
import { logActivity } from './activity';
import { rescoreActiveRequests } from './requestService';
import { scheduleStatsBroadcast } from './statsService';

async function toDTO(z: HazardZone, people?: { lat: number; lng: number }[]): Promise<HazardZoneDTO> {
  const shape = toZoneShape(z);
  const all = people ?? (await prisma.citizenProfile.findMany({ select: { lat: true, lng: true } }));
  return {
    id: z.id,
    name: z.name,
    type: z.type as HazardType,
    severity: z.severity,
    polygon: shape.polygon,
    active: z.active,
    createdAt: z.createdAt.toISOString(),
    peopleInside: all.filter((p) => pointInPolygon(p.lat, p.lng, shape.polygon)).length,
  };
}

export async function listZones(): Promise<HazardZoneDTO[]> {
  const [zones, people] = await Promise.all([
    prisma.hazardZone.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.citizenProfile.findMany({ select: { lat: true, lng: true } }),
  ]);
  return Promise.all(zones.map((z) => toDTO(z, people)));
}

async function afterChange(dto: HazardZoneDTO) {
  getIO()?.emit('zone:updated', dto);
  // Zone membership changes priority scores; re-score immediately rather than waiting a minute.
  await rescoreActiveRequests();
  scheduleStatsBroadcast();
}

export async function createZone(
  input: { name: string; type: HazardType; severity: number; polygon: GeoPolygon; active: boolean },
  actor: AuthUser,
) {
  const z = await prisma.hazardZone.create({ data: { ...input, polygon: JSON.stringify(input.polygon) } });
  const dto = await toDTO(z);
  await logActivity(actor.id, 'zone.created', 'HazardZone', z.id, { name: z.name, severity: z.severity, people: dto.peopleInside });
  await afterChange(dto);
  return dto;
}

export async function updateZone(id: string, input: { name?: string; severity?: number; active?: boolean }, actor: AuthUser) {
  const exists = await prisma.hazardZone.findUnique({ where: { id } });
  if (!exists) throw AppError.notFound('Hazard zone');
  const z = await prisma.hazardZone.update({ where: { id }, data: input });
  const dto = await toDTO(z);
  await logActivity(actor.id, 'zone.updated', 'HazardZone', id, { name: z.name, ...input });
  await afterChange(dto);
  return dto;
}

export async function deleteZone(id: string, actor: AuthUser) {
  const z = await prisma.hazardZone.findUnique({ where: { id } });
  if (!z) throw AppError.notFound('Hazard zone');
  await prisma.hazardZone.delete({ where: { id } });
  await logActivity(actor.id, 'zone.deleted', 'HazardZone', id, { name: z.name });
  getIO()?.emit('zone:deleted', { id });
  getIO()?.in(rooms.zone(id)).socketsLeave(rooms.zone(id));
  await rescoreActiveRequests();
  scheduleStatsBroadcast();
}
