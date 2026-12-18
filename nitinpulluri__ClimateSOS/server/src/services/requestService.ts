/**
 * Help-request service: creation, scoring, matching, assignment and the
 * PENDING → ASSIGNED → EN_ROUTE → REACHED → EVACUATED | SAFE lifecycle.
 *
 * Every state change writes a RequestEvent (the timeline), an ActivityLog entry
 * (the audit trail) and is pushed over Socket.IO to the control room, the
 * assigned volunteer and the citizen who owns the profile.
 */
import type { Prisma } from '@prisma/client';
import {
  RESOLVED_STATUSES,
  type HelpRequestDTO,
  type RequestSource,
  type RequestStatus,
  type VolunteerMatchDTO,
} from '@shared/types';
import { STATUS_LABEL } from '@shared/labels';
import { prisma } from '../prisma/client';
import { computePriority } from '../engine/priority';
import { rankVolunteers, type MatchRequest } from '../engine/matching';
import { canTransition, isResolved } from '../engine/lifecycle';
import { etaMinutes, haversineKm } from '@shared/geo';
import type { ZoneShape } from '../engine/geo';
import { AppError } from '../utils/errors';
import type { AuthUser } from '../middleware/auth';
import { getIO } from '../sockets/io';
import { rooms } from '../sockets/rooms';
import { parseList } from '../utils/json';
import { loadActiveZones, zonesAt } from './zones';
import {
  toProfileDTO,
  toRequestDTO,
  toVolunteerDTO,
  vulnerabilityInput,
  type ProfileWithRelations,
  type RequestWithRelations,
} from './mappers';
import { logActivity } from './activity';
import { scheduleStatsBroadcast } from './statsService';

const RESOLVED = [...RESOLVED_STATUSES];

export const requestInclude = (withEvents = false) =>
  ({
    citizenProfile: { include: { registeredBy: true, requests: true } },
    assignedVolunteer: { include: { user: true } },
    shelter: true,
    hazardZone: true,
    ...(withEvents ? { events: { include: { actor: true }, orderBy: { createdAt: 'asc' as const } } } : {}),
  }) satisfies Prisma.HelpRequestInclude;

/* ------------------------------------------------------------------ */
/* Loading and broadcasting                                            */
/* ------------------------------------------------------------------ */

export async function loadRequest(id: string, zones?: ZoneShape[]): Promise<HelpRequestDTO> {
  const row = await prisma.helpRequest.findUnique({ where: { id }, include: requestInclude(true) });
  if (!row) throw AppError.notFound('Request');
  return toRequestDTO(row as RequestWithRelations, zones ?? (await loadActiveZones()));
}

type RequestEventName = 'request:created' | 'request:updated' | 'request:assigned';

/** Push a request to everyone who should see it. */
export function broadcastRequest(dto: HelpRequestDTO, event: RequestEventName, alsoVolunteerIds: string[] = []) {
  const io = getIO();
  if (!io) return;
  const targets = new Set<string>([rooms.admin, rooms.citizen(dto.citizenProfileId), rooms.volunteers]);
  if (dto.assignedVolunteerId) targets.add(rooms.volunteer(dto.assignedVolunteerId));
  for (const id of alsoVolunteerIds) targets.add(rooms.volunteer(id));
  io.to([...targets]).emit(event, dto);
  // The profile summary (status card, active request) changes with the request.
  io.to([rooms.admin, rooms.citizen(dto.citizenProfileId)]).emit('profile:updated', dto.profile);
  scheduleStatsBroadcast();
}

async function addEvent(requestId: string, actorId: string | null, type: string, message: string) {
  await prisma.requestEvent.create({ data: { requestId, actorId, type, message } });
}

/* ------------------------------------------------------------------ */
/* Scoring                                                             */
/* ------------------------------------------------------------------ */

function minutesWaiting(r: { status: string; createdAt: Date; assignedAt: Date | null }, now: Date): number {
  const end = r.status === 'PENDING' ? now : (r.assignedAt ?? r.createdAt);
  return Math.max(0, (end.getTime() - r.createdAt.getTime()) / 60000);
}

function scoreRequest(
  profile: ProfileWithRelations,
  source: RequestSource,
  zones: ZoneShape[],
  waiting: number,
) {
  return computePriority(vulnerabilityInput(profile), {
    zones: zonesAt(profile.lat, profile.lng, zones),
    source,
    unresponsive: source === 'AUTO_FLAGGED',
    minutesWaiting: waiting,
  });
}

/**
 * Re-score every unresolved request (waiting time grows while PENDING) and push
 * only the ones whose score changed. Called every 60 seconds by the scheduler.
 */
export async function rescoreActiveRequests(now = new Date()): Promise<number> {
  const [rows, zones] = await Promise.all([
    prisma.helpRequest.findMany({ where: { status: { notIn: RESOLVED } }, include: { citizenProfile: true } }),
    loadActiveZones(),
  ]);
  const changed: { id: string; priorityScore: number; priorityLevel: HelpRequestDTO['priorityLevel'] }[] = [];
  for (const r of rows) {
    const result = scoreRequest(r.citizenProfile, r.source as RequestSource, zones, minutesWaiting(r, now));
    if (result.score !== r.priorityScore || result.level !== r.priorityLevel) {
      await prisma.helpRequest.update({
        where: { id: r.id },
        data: { priorityScore: result.score, priorityLevel: result.level, scoreBreakdown: JSON.stringify(result.breakdown) },
      });
      changed.push({ id: r.id, priorityScore: result.score, priorityLevel: result.level });
    }
  }
  if (changed.length) {
    getIO()?.to([rooms.admin, rooms.volunteers]).emit('requests:rescored', changed);
    scheduleStatsBroadcast();
  }
  return changed.length;
}

/* ------------------------------------------------------------------ */
/* Creating requests                                                   */
/* ------------------------------------------------------------------ */

const SOURCE_MESSAGE: Record<RequestSource, string> = {
  SELF: 'Asked for help from the app',
  SOS: 'SOS button pressed',
  AUTO_FLAGGED: 'No response to alert before the deadline — automatically flagged',
  ADMIN_ENTERED: 'Logged by the control room',
};

/** Source precedence when a person who already has an open request asks again. */
const SOURCE_RANK: Record<RequestSource, number> = { SOS: 4, AUTO_FLAGGED: 3, SELF: 2, ADMIN_ENTERED: 1 };

export interface CreateRequestInput {
  profileId: string;
  source: RequestSource;
  actor: AuthUser | null;
  note?: string | null;
  alertId?: string | null;
}

/**
 * Create a help request, or escalate the person's existing open request
 * (e.g. they pressed SOS while already waiting). One open request per person
 * keeps the queue honest.
 */
export async function createRequest(input: CreateRequestInput): Promise<{ request: HelpRequestDTO; created: boolean }> {
  const { profileId, source, actor, note, alertId } = input;
  const [profile, zones] = await Promise.all([
    prisma.citizenProfile.findUnique({ where: { id: profileId }, include: { registeredBy: true } }),
    loadActiveZones(),
  ]);
  if (!profile) throw AppError.notFound('Person');

  const existing = await prisma.helpRequest.findFirst({
    where: { citizenProfileId: profileId, status: { notIn: RESOLVED } },
    orderBy: { createdAt: 'desc' },
  });

  if (existing) {
    const upgrade = SOURCE_RANK[source] > SOURCE_RANK[existing.source as RequestSource];
    if (upgrade) {
      const result = scoreRequest(profile, source, zones, minutesWaiting(existing, new Date()));
      await prisma.helpRequest.update({
        where: { id: existing.id },
        data: {
          source,
          priorityScore: result.score,
          priorityLevel: result.level,
          scoreBreakdown: JSON.stringify(result.breakdown),
        },
      });
      await addEvent(existing.id, actor?.id ?? null, 'ESCALATED', `${SOURCE_MESSAGE[source]} — priority raised to ${result.score}`);
    } else if (note) {
      await addEvent(existing.id, actor?.id ?? null, 'NOTE', note);
    }
    const dto = await loadRequest(existing.id, zones);
    broadcastRequest(dto, 'request:updated');
    return { request: dto, created: false };
  }

  const inZones = zonesAt(profile.lat, profile.lng, zones);
  const result = scoreRequest(profile, source, zones, 0);
  const row = await prisma.helpRequest.create({
    data: {
      citizenProfileId: profileId,
      source,
      priorityScore: result.score,
      priorityLevel: result.level,
      scoreBreakdown: JSON.stringify(result.breakdown),
      hazardZoneId: inZones[0]?.id ?? null,
      alertId: alertId ?? null,
      events: {
        create: [
          { type: 'CREATED', message: SOURCE_MESSAGE[source], actorId: actor?.id ?? null },
          ...(note ? [{ type: 'NOTE', message: note, actorId: actor?.id ?? null }] : []),
        ],
      },
    },
  });

  await prisma.citizenProfile.update({
    where: { id: profileId },
    data: { checkInStatus: source === 'AUTO_FLAGGED' ? 'UNRESPONSIVE' : 'NEEDS_HELP', lastCheckIn: source === 'AUTO_FLAGGED' ? undefined : new Date() },
  });

  await logActivity(actor?.id ?? null, `request.created.${source.toLowerCase()}`, 'HelpRequest', row.id, {
    person: profile.fullName,
    locality: profile.locality,
    priority: result.level,
    score: result.score,
  });

  const dto = await loadRequest(row.id, zones);
  broadcastRequest(dto, 'request:created');
  return { request: dto, created: true };
}

/* ------------------------------------------------------------------ */
/* Matching and assignment                                             */
/* ------------------------------------------------------------------ */

function matchRequestFor(row: RequestWithRelations, zones: ZoneShape[]): MatchRequest {
  const p = row.citizenProfile;
  const profile = toProfileDTO(p, zones);
  return {
    lat: p.lat,
    lng: p.lng,
    mobility: profile.mobility,
    medicalDependencies: profile.medicalDependencies,
    hearingImpairment: p.hearingImpairment,
    primaryLanguage: profile.primaryLanguage,
    zones: zonesAt(p.lat, p.lng, zones).map((z) => ({ type: z.type, severity: z.severity })),
    declinedVolunteerIds: parseList(row.declinedVolunteerIds),
  };
}

/** Top 3 volunteers for a request, with reasons. */
export async function getMatches(requestId: string, limit = 3): Promise<VolunteerMatchDTO[]> {
  const [row, zones, volunteers] = await Promise.all([
    prisma.helpRequest.findUnique({ where: { id: requestId }, include: requestInclude() }),
    loadActiveZones(),
    prisma.volunteerProfile.findMany({ where: { available: true }, include: { user: true } }),
  ]);
  if (!row) throw AppError.notFound('Request');
  const candidates = volunteers.map((v) => ({ ...toVolunteerDTO(v) }));
  return rankVolunteers(matchRequestFor(row as RequestWithRelations, zones), candidates, limit).map((m) => ({
    volunteer: m.volunteer,
    score: m.score,
    distanceKm: m.distanceKm,
    etaMinutes: m.etaMinutes,
    reasons: m.reasons,
    summary: m.summary,
  }));
}

/**
 * Assign a volunteer. With no volunteerId the best match is chosen ("Auto-assign").
 * Re-assigning frees the previous volunteer's capacity.
 */
export async function assignRequest(requestId: string, volunteerId: string | undefined, actor: AuthUser): Promise<HelpRequestDTO> {
  const row = await prisma.helpRequest.findUnique({ where: { id: requestId }, include: requestInclude() });
  if (!row) throw AppError.notFound('Request');
  if (isResolved(row.status as RequestStatus)) throw AppError.conflict('This request is already closed.');
  if (row.status === 'REACHED') throw AppError.conflict('The volunteer has already reached this person.');

  let chosenId = volunteerId;
  let eta: number | null = null;
  if (!chosenId) {
    const [best] = await getMatches(requestId, 1);
    if (!best) throw AppError.conflict('No available volunteer can take this request right now.');
    chosenId = best.volunteer.id;
    eta = best.etaMinutes;
  }

  const volunteer = await prisma.volunteerProfile.findUnique({ where: { id: chosenId }, include: { user: true } });
  if (!volunteer) throw AppError.notFound('Volunteer');
  if (row.assignedVolunteerId === volunteer.id) return loadRequest(requestId);
  if (eta === null) eta = etaMinutes(haversineKm(volunteer.lat, volunteer.lng, row.citizenProfile.lat, row.citizenProfile.lng));

  const previousId = row.assignedVolunteerId;
  await prisma.$transaction([
    ...(previousId
      ? [prisma.volunteerProfile.update({ where: { id: previousId }, data: { activeAssignmentCount: { decrement: 1 } } })]
      : []),
    prisma.volunteerProfile.update({ where: { id: volunteer.id }, data: { activeAssignmentCount: { increment: 1 } } }),
    prisma.helpRequest.update({
      where: { id: requestId },
      data: { assignedVolunteerId: volunteer.id, status: 'ASSIGNED', assignedAt: new Date(), acceptedAt: null, etaMinutes: eta },
    }),
    prisma.requestEvent.create({
      data: {
        requestId,
        actorId: actor.id,
        type: 'ASSIGNED',
        message: `${volunteer.user.name} assigned${previousId ? ' (reassigned)' : ''} · ETA ${eta} min`,
      },
    }),
  ]);

  await logActivity(actor.id, volunteerId ? 'request.assigned' : 'request.auto_assigned', 'HelpRequest', requestId, {
    volunteer: volunteer.user.name,
    person: row.citizenProfile.fullName,
  });

  const dto = await loadRequest(requestId);
  broadcastRequest(dto, 'request:assigned', previousId ? [previousId] : []);
  await broadcastVolunteer(volunteer.id);
  if (previousId) await broadcastVolunteer(previousId);
  return dto;
}

/** Bulk action for the control room: auto-assign every unassigned CRITICAL request, highest first. */
export async function autoAssignAllCritical(actor: AuthUser) {
  const pending = await prisma.helpRequest.findMany({
    where: { status: 'PENDING', priorityLevel: 'CRITICAL' },
    orderBy: [{ priorityScore: 'desc' }, { createdAt: 'asc' }],
  });
  const assigned: string[] = [];
  const skipped: string[] = [];
  for (const r of pending) {
    try {
      await assignRequest(r.id, undefined, actor);
      assigned.push(r.id);
    } catch {
      skipped.push(r.id);
    }
  }
  await logActivity(actor.id, 'request.bulk_auto_assign', 'HelpRequest', null, { assigned: assigned.length, skipped: skipped.length });
  return { assigned: assigned.length, skipped: skipped.length };
}

/** A volunteer picks up an open request themselves ("I'll take this"). */
export async function claimRequest(requestId: string, actor: AuthUser): Promise<HelpRequestDTO> {
  const volunteer = await prisma.volunteerProfile.findUnique({ where: { userId: actor.id } });
  if (!volunteer) throw AppError.badRequest('Finish your volunteer profile first.');
  const row = await prisma.helpRequest.findUnique({ where: { id: requestId }, include: requestInclude() });
  if (!row) throw AppError.notFound('Request');
  if (row.status !== 'PENDING') throw AppError.conflict('Someone has already taken this request.');
  if (volunteer.activeAssignmentCount >= volunteer.maxCapacity) {
    throw AppError.conflict('You are at your mission limit. Finish a mission first.');
  }
  const p = row.citizenProfile;
  if ((p.mobility === 'WHEELCHAIR' || p.mobility === 'BEDRIDDEN') && !['CAR', 'VAN', 'BOAT'].includes(volunteer.vehicleType)) {
    throw AppError.conflict('This person needs a car, van or boat to be moved safely.');
  }
  await assignRequest(requestId, volunteer.id, actor);
  // Claiming is an implicit accept.
  return respondToAssignment(requestId, actor, true);
}

/** The assigned volunteer accepts or declines. Declining returns the request to the queue. */
export async function respondToAssignment(requestId: string, actor: AuthUser, accept: boolean, reason?: string | null) {
  const volunteer = await prisma.volunteerProfile.findUnique({ where: { userId: actor.id } });
  const row = await prisma.helpRequest.findUnique({ where: { id: requestId }, include: { citizenProfile: true } });
  if (!row || !volunteer) throw AppError.notFound('Request');
  if (row.assignedVolunteerId !== volunteer.id) throw AppError.forbidden('This request is not assigned to you.');

  if (accept) {
    if (!row.acceptedAt) {
      await prisma.helpRequest.update({ where: { id: requestId }, data: { acceptedAt: new Date() } });
      await addEvent(requestId, actor.id, 'ACCEPTED', `${actor.name} accepted the mission`);
      await logActivity(actor.id, 'request.accepted', 'HelpRequest', requestId, { person: row.citizenProfile.fullName });
    }
  } else {
    if (row.status !== 'ASSIGNED') throw AppError.conflict('You can only decline before starting.');
    const declined = [...new Set([...parseList(row.declinedVolunteerIds), volunteer.id])];
    await prisma.$transaction([
      prisma.helpRequest.update({
        where: { id: requestId },
        data: { status: 'PENDING', assignedVolunteerId: null, assignedAt: null, acceptedAt: null, etaMinutes: null, declinedVolunteerIds: JSON.stringify(declined) },
      }),
      prisma.volunteerProfile.update({ where: { id: volunteer.id }, data: { activeAssignmentCount: { decrement: 1 } } }),
      prisma.requestEvent.create({
        data: { requestId, actorId: actor.id, type: 'DECLINED', message: `${actor.name} declined${reason ? `: ${reason}` : ''} — back in the queue` },
      }),
    ]);
    await logActivity(actor.id, 'request.declined', 'HelpRequest', requestId, { person: row.citizenProfile.fullName, reason });
  }
  const dto = await loadRequest(requestId);
  broadcastRequest(dto, 'request:updated', [volunteer.id]);
  await broadcastVolunteer(volunteer.id);
  return dto;
}

/* ------------------------------------------------------------------ */
/* Status lifecycle                                                    */
/* ------------------------------------------------------------------ */

async function assertCanChangeStatus(actor: AuthUser, row: { assignedVolunteerId: string | null; citizenProfile: { registeredById: string } }, to: RequestStatus) {
  if (actor.role === 'ADMIN') return;
  if (actor.role === 'VOLUNTEER') {
    const v = await prisma.volunteerProfile.findUnique({ where: { userId: actor.id }, select: { id: true } });
    if (v && v.id === row.assignedVolunteerId) return;
    throw AppError.forbidden('Only the assigned volunteer can update this mission.');
  }
  // Citizens may only cancel (or mark safe) their own requests.
  if (row.citizenProfile.registeredById === actor.id && (to === 'CANCELLED' || to === 'SAFE')) return;
  throw AppError.forbidden();
}

export async function updateStatus(
  requestId: string,
  to: RequestStatus,
  actor: AuthUser,
  opts: { shelterId?: string | null; note?: string | null } = {},
): Promise<HelpRequestDTO> {
  const row = await prisma.helpRequest.findUnique({
    where: { id: requestId },
    include: { citizenProfile: true, assignedVolunteer: { include: { user: true } } },
  });
  if (!row) throw AppError.notFound('Request');
  const from = row.status as RequestStatus;
  await assertCanChangeStatus(actor, row, to);

  // A citizen saying "I'm safe now" before anyone was assigned is a cancellation.
  const target: RequestStatus = to === 'SAFE' && from === 'PENDING' && actor.role === 'CITIZEN' ? 'CANCELLED' : to;
  if (from === target) return loadRequest(requestId);
  if (target === 'PENDING' && actor.role !== 'ADMIN') throw AppError.forbidden();
  if (!canTransition(from, target)) {
    throw AppError.conflict(`Can't move from "${STATUS_LABEL[from]}" to "${STATUS_LABEL[target]}".`);
  }
  if (target === 'ASSIGNED') throw AppError.badRequest('Use assign to choose a volunteer.');
  if ((target === 'EN_ROUTE' || target === 'REACHED') && !row.assignedVolunteerId) {
    throw AppError.conflict('Assign a volunteer first.');
  }

  let shelterName: string | null = null;
  if (target === 'EVACUATED') {
    if (!opts.shelterId) throw AppError.badRequest('Choose a shelter for the evacuation.');
    const shelter = await prisma.shelter.findUnique({ where: { id: opts.shelterId } });
    if (!shelter) throw AppError.notFound('Shelter');
    if (shelter.occupancy >= shelter.capacity) throw AppError.conflict(`${shelter.name} is full. Pick another shelter.`);
    shelterName = shelter.name;
  }

  const now = new Date();
  const resolving = isResolved(target);
  const volunteerId = row.assignedVolunteerId;
  const data: Prisma.HelpRequestUpdateInput = { status: target };
  if (target === 'EN_ROUTE' && !row.acceptedAt) data.acceptedAt = now;
  if (target === 'REACHED' && !row.reachedAt) data.reachedAt = now;
  if (target === 'EVACUATED') data.shelter = { connect: { id: opts.shelterId as string } };
  if (resolving) data.resolvedAt = now;
  if (target === 'PENDING') {
    data.assignedVolunteer = { disconnect: true };
    data.assignedAt = null;
    data.acceptedAt = null;
    data.etaMinutes = null;
  }

  const ops: Prisma.PrismaPromise<unknown>[] = [prisma.helpRequest.update({ where: { id: requestId }, data })];
  if (volunteerId && (resolving || target === 'PENDING')) {
    ops.push(
      prisma.volunteerProfile.update({
        where: { id: volunteerId },
        data: {
          activeAssignmentCount: { decrement: 1 },
          ...(target === 'EVACUATED' || target === 'SAFE' ? { completedCount: { increment: 1 } } : {}),
        },
      }),
    );
  }
  if (target === 'EVACUATED') {
    ops.push(prisma.shelter.update({ where: { id: opts.shelterId as string }, data: { occupancy: { increment: 1 } } }));
  }
  if (target === 'EVACUATED' || target === 'SAFE' || target === 'CANCELLED') {
    ops.push(
      prisma.citizenProfile.update({
        where: { id: row.citizenProfileId },
        data: { checkInStatus: 'SAFE', lastCheckIn: now },
      }),
    );
  }
  const messages: Partial<Record<RequestStatus, string>> = {
    PENDING: 'Returned to the queue by the control room',
    EN_ROUTE: `${row.assignedVolunteer?.user.name ?? 'Volunteer'} is on the way`,
    REACHED: `${row.assignedVolunteer?.user.name ?? 'Volunteer'} reached ${row.citizenProfile.fullName}`,
    EVACUATED: `Evacuated to ${shelterName}`,
    SAFE: 'Helped in place — marked safe',
    CANCELLED: actor.role === 'CITIZEN' ? 'Cancelled by the family — person is safe' : 'Cancelled',
  };
  ops.push(
    prisma.requestEvent.create({
      data: { requestId, actorId: actor.id, type: target, message: messages[target] ?? STATUS_LABEL[target] },
    }),
  );
  if (opts.note) ops.push(prisma.requestEvent.create({ data: { requestId, actorId: actor.id, type: 'NOTE', message: opts.note } }));
  await prisma.$transaction(ops);

  await logActivity(actor.id, `request.status.${target.toLowerCase()}`, 'HelpRequest', requestId, {
    person: row.citizenProfile.fullName,
    from,
    to: target,
    shelter: shelterName,
  });

  const dto = await loadRequest(requestId);
  broadcastRequest(dto, 'request:updated', volunteerId ? [volunteerId] : []);
  if (volunteerId) await broadcastVolunteer(volunteerId);
  if (target === 'EVACUATED' && dto.shelter) getIO()?.emit('shelter:updated', dto.shelter);
  return dto;
}

export async function addNote(requestId: string, actor: AuthUser, message: string) {
  const row = await prisma.helpRequest.findUnique({ where: { id: requestId }, include: { citizenProfile: true } });
  if (!row) throw AppError.notFound('Request');
  await assertCanChangeStatus(actor, row, 'CANCELLED').catch(() => {
    throw AppError.forbidden('You cannot add notes to this request.');
  });
  await addEvent(requestId, actor.id, 'NOTE', message);
  const dto = await loadRequest(requestId);
  broadcastRequest(dto, 'request:updated');
  return dto;
}

/** Push a volunteer's latest card (capacity, counts) to the control room and to themselves. */
export async function broadcastVolunteer(volunteerId: string) {
  const v = await prisma.volunteerProfile.findUnique({ where: { id: volunteerId }, include: { user: true } });
  if (!v) return;
  getIO()?.to([rooms.admin, rooms.volunteer(v.id)]).emit('volunteer:updated', toVolunteerDTO(v));
}
