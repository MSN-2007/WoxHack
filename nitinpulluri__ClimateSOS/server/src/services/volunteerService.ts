import type { HelpRequestDTO, ShelterDTO, VolunteerDTO, VolunteerOverviewDTO } from '@shared/types';
import { RESOLVED_STATUSES } from '@shared/types';
import { haversineKm } from '@shared/geo';
import { prisma } from '../prisma/client';
import { AppError } from '../utils/errors';
import type { AuthUser } from '../middleware/auth';
import { getIO } from '../sockets/io';
import { rooms } from '../sockets/rooms';
import { toRequestDTO, toShelterDTO, toVolunteerDTO, type RequestWithRelations } from './mappers';
import { loadActiveZones } from './zones';
import { requestInclude } from './requestService';
import { logActivity } from './activity';
import { scheduleStatsBroadcast } from './statsService';

const RESOLVED = [...RESOLVED_STATUSES];

export async function listVolunteers(): Promise<VolunteerDTO[]> {
  const rows = await prisma.volunteerProfile.findMany({ include: { user: true }, orderBy: { completedCount: 'desc' } });
  return rows.map(toVolunteerDTO);
}

async function mine(userId: string) {
  const v = await prisma.volunteerProfile.findUnique({ where: { userId }, include: { user: true } });
  if (!v) throw new AppError(404, 'NO_VOLUNTEER_PROFILE', 'Set up your volunteer profile first.');
  return v;
}

export async function upsertMyProfile(
  actor: AuthUser,
  input: { lat: number; lng: number; vehicleType: VolunteerDTO['vehicleType']; skills: VolunteerDTO['skills']; maxCapacity: number; available: boolean },
): Promise<VolunteerDTO> {
  const data = {
    lat: input.lat,
    lng: input.lng,
    vehicleType: input.vehicleType,
    hasVehicle: input.vehicleType !== 'NONE',
    skills: JSON.stringify(input.skills),
    maxCapacity: input.maxCapacity,
    available: input.available,
    locationUpdatedAt: new Date(),
  };
  const existing = await prisma.volunteerProfile.findUnique({ where: { userId: actor.id } });
  const row = await prisma.volunteerProfile.upsert({
    where: { userId: actor.id },
    create: { ...data, userId: actor.id },
    update: data,
    include: { user: true },
  });
  await logActivity(actor.id, existing ? 'volunteer.updated' : 'volunteer.registered', 'VolunteerProfile', row.id, {
    vehicle: input.vehicleType,
    skills: input.skills,
  });
  const dto = toVolunteerDTO(row);
  getIO()?.to(rooms.admin).emit('volunteer:updated', dto);
  scheduleStatsBroadcast();
  return dto;
}

export async function setAvailability(actor: AuthUser, available: boolean): Promise<VolunteerDTO> {
  const v = await mine(actor.id);
  const row = await prisma.volunteerProfile.update({ where: { id: v.id }, data: { available }, include: { user: true } });
  await logActivity(actor.id, available ? 'volunteer.available' : 'volunteer.unavailable', 'VolunteerProfile', v.id);
  getIO()?.to(rooms.admin).emit('volunteer:availability', { volunteerId: v.id, available });
  scheduleStatsBroadcast();
  return toVolunteerDTO(row);
}

/** Live location ping (every 15 s during a mission). Shared with the control room and the people being helped. */
export async function updateLocation(actor: AuthUser, lat: number, lng: number) {
  const v = await mine(actor.id);
  const at = new Date();
  await prisma.volunteerProfile.update({ where: { id: v.id }, data: { lat, lng, locationUpdatedAt: at } });
  const active = await prisma.helpRequest.findMany({
    where: { assignedVolunteerId: v.id, status: { notIn: RESOLVED } },
    select: { citizenProfileId: true },
  });
  const payload = { volunteerId: v.id, lat, lng, at: at.toISOString() };
  getIO()
    ?.to([rooms.admin, rooms.volunteer(v.id), ...active.map((r) => rooms.citizen(r.citizenProfileId))])
    .emit('volunteer:location', payload);
  return payload;
}

export async function volunteerOverview(actor: AuthUser): Promise<VolunteerOverviewDTO> {
  const v = await mine(actor.id);
  const [zones, assigned, open, completed, shelters] = await Promise.all([
    loadActiveZones(),
    prisma.helpRequest.findMany({ where: { assignedVolunteerId: v.id, status: { notIn: RESOLVED } }, include: requestInclude(true) }),
    prisma.helpRequest.findMany({ where: { status: 'PENDING' }, include: requestInclude() }),
    prisma.helpRequest.findMany({
      where: { assignedVolunteerId: v.id, status: { in: ['EVACUATED', 'SAFE'] } },
      include: requestInclude(),
      orderBy: { resolvedAt: 'desc' },
      take: 20,
    }),
    prisma.shelter.findMany(),
  ]);
  const toDto = (r: (typeof assigned)[number] | (typeof open)[number]) => toRequestDTO(r as RequestWithRelations, zones);
  const nearby = open
    .map((r) => ({ ...toDto(r), distanceKm: Math.round(haversineKm(v.lat, v.lng, r.citizenProfile.lat, r.citizenProfile.lng) * 100) / 100 }))
    .filter((r) => r.distanceKm <= 15)
    .sort((a, b) => b.priorityScore - a.priorityScore || a.distanceKm - b.distanceKm)
    .slice(0, 15);
  const shelterDtos: ShelterDTO[] = shelters
    .map((s) => ({ ...toShelterDTO(s), distanceKm: Math.round(haversineKm(v.lat, v.lng, s.lat, s.lng) * 100) / 100 }))
    .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
  return {
    profile: toVolunteerDTO(v),
    assignments: assigned.map(toDto).sort((a: HelpRequestDTO, b: HelpRequestDTO) => b.priorityScore - a.priorityScore),
    nearby,
    completed: completed.map(toDto),
    shelters: shelterDtos,
  };
}
