import type { CitizenOverviewDTO, CitizenProfileDTO, ScoreItem } from '@shared/types';
import { haversineKm } from '@shared/geo';
import { prisma } from '../prisma/client';
import { AppError } from '../utils/errors';
import type { AuthUser } from '../middleware/auth';
import type { ProfileInput } from '../validators/schemas';
import { computeVulnerability } from '../engine/priority';
import { getIO } from '../sockets/io';
import { rooms } from '../sockets/rooms';
import { loadActiveZones, zonesAt } from './zones';
import { toProfileDTO, toShelterDTO, vulnerabilityInput } from './mappers';
import { logActivity } from './activity';
import { citizenAlerts } from './alertService';
import { scheduleStatsBroadcast } from './statsService';
import { createRequest } from './requestService';

const profileInclude = { registeredBy: true, requests: { orderBy: { createdAt: 'desc' as const }, take: 5 } };

function toData(input: ProfileInput) {
  return { ...input, medicalDependencies: JSON.stringify(input.medicalDependencies) };
}

/** Score a person without saving them (live preview on the wizard's review step). */
export async function previewScore(input: ProfileInput): Promise<{ score: number; level: string; breakdown: ScoreItem[]; zones: string[] }> {
  const zones = zonesAt(input.lat, input.lng, await loadActiveZones());
  const r = computeVulnerability(
    {
      age: input.age,
      livesAlone: input.livesAlone,
      mobility: input.mobility,
      medicalDependencies: input.medicalDependencies,
      pregnant: input.pregnant,
      pregnancyTrimester: input.pregnancyTrimester ?? null,
      childrenUnder5Count: input.childrenUnder5Count,
      visualImpairment: input.visualImpairment,
      hearingImpairment: input.hearingImpairment,
      cognitiveImpairment: input.cognitiveImpairment,
      hasVehicle: input.hasVehicle,
    },
    zones,
  );
  return { score: r.score, level: r.level, breakdown: r.breakdown, zones: zones.map((z) => z.name) };
}

async function persistScore(id: string) {
  const [p, zones] = await Promise.all([prisma.citizenProfile.findUniqueOrThrow({ where: { id } }), loadActiveZones()]);
  const score = computeVulnerability(vulnerabilityInput(p), zonesAt(p.lat, p.lng, zones)).score;
  await prisma.citizenProfile.update({ where: { id }, data: { vulnerabilityScore: score } });
}

export async function getProfile(id: string, actor: AuthUser): Promise<CitizenProfileDTO> {
  const p = await prisma.citizenProfile.findUnique({ where: { id }, include: profileInclude });
  if (!p) throw AppError.notFound('Person');
  if (actor.role === 'CITIZEN' && p.registeredById !== actor.id) throw AppError.forbidden();
  return toProfileDTO(p, await loadActiveZones());
}

function emitProfile(dto: CitizenProfileDTO) {
  getIO()?.to([rooms.admin, rooms.citizen(dto.id)]).emit('profile:updated', dto);
  scheduleStatsBroadcast();
}

export async function createProfile(input: ProfileInput, actor: AuthUser, ownerId = actor.id): Promise<CitizenProfileDTO> {
  const row = await prisma.citizenProfile.create({ data: { ...toData(input), registeredById: ownerId } });
  await persistScore(row.id);
  await logActivity(actor.id, actor.role === 'ADMIN' ? 'profile.created_by_phone' : 'profile.created', 'CitizenProfile', row.id, {
    person: input.fullName,
    locality: input.locality,
  });
  const dto = await getProfile(row.id, { ...actor, role: 'ADMIN' });
  emitProfile(dto);
  return dto;
}

export async function updateProfile(id: string, input: ProfileInput, actor: AuthUser): Promise<CitizenProfileDTO> {
  await getProfile(id, actor); // ownership check
  await prisma.citizenProfile.update({ where: { id }, data: toData(input) });
  await persistScore(id);
  await logActivity(actor.id, 'profile.updated', 'CitizenProfile', id, { person: input.fullName });
  const dto = await getProfile(id, actor);
  emitProfile(dto);
  return dto;
}

export async function deleteProfile(id: string, actor: AuthUser) {
  const dto = await getProfile(id, actor);
  await prisma.citizenProfile.delete({ where: { id } });
  await logActivity(actor.id, 'profile.deleted', 'CitizenProfile', id, { person: dto.fullName });
  scheduleStatsBroadcast();
}

export async function listProfiles(filters: { search?: string; atRisk?: 'true' | 'false'; checkInStatus?: string; zoneId?: string }) {
  const zones = await loadActiveZones();
  const rows = await prisma.citizenProfile.findMany({
    where: {
      ...(filters.checkInStatus ? { checkInStatus: filters.checkInStatus } : {}),
      ...(filters.search
        ? { OR: [{ fullName: { contains: filters.search } }, { locality: { contains: filters.search } }, { address: { contains: filters.search } }, { phone: { contains: filters.search } }] }
        : {}),
    },
    include: profileInclude,
  });
  let list = rows.map((p) => toProfileDTO(p, zones));
  if (filters.atRisk === 'true') list = list.filter((p) => p.needsEvacuationSupport);
  if (filters.zoneId) list = list.filter((p) => p.inHazardZones.some((z) => z.id === filters.zoneId));
  return list.sort((a, b) => b.vulnerabilityScore - a.vulnerabilityScore);
}

export async function myProfiles(userId: string) {
  const zones = await loadActiveZones();
  const rows = await prisma.citizenProfile.findMany({ where: { registeredById: userId }, include: profileInclude, orderBy: { createdAt: 'asc' } });
  return rows.map((p) => toProfileDTO(p, zones));
}

/** Everything the citizen home screen needs in one call. */
export async function citizenOverview(userId: string): Promise<CitizenOverviewDTO> {
  const [profiles, alerts, shelters] = await Promise.all([
    myProfiles(userId),
    citizenAlerts(userId),
    prisma.shelter.findMany(),
  ]);
  const anchor = profiles[0];
  const withDistance = shelters
    .map((s) => ({ ...toShelterDTO(s), distanceKm: anchor ? Math.round(haversineKm(anchor.lat, anchor.lng, s.lat, s.lng) * 100) / 100 : undefined }))
    .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
  return { profiles, alerts, shelters: withDistance };
}

/** SOS / "I need help" from the citizen app. */
export async function requestHelp(profileId: string, actor: AuthUser, source: 'SOS' | 'SELF', note?: string | null) {
  await getProfile(profileId, actor);
  return createRequest({ profileId, source, actor, note });
}
