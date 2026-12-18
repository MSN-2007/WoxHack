import { prisma } from '../prisma/client';
import type { DashboardStats, PublicStats } from '@shared/types';
import { RESOLVED_STATUSES } from '@shared/types';
import { getIO } from '../sockets/io';
import { rooms } from '../sockets/rooms';
import { computeVulnerability, needsEvacuationSupport } from '../engine/priority';
import { loadActiveZones, zonesAt } from './zones';
import { vulnerabilityInput } from './mappers';
import { responseMinutes } from '../engine/lifecycle';

const resolved = [...RESOLVED_STATUSES];

export async function getDashboardStats(): Promise<DashboardStats> {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [pending, critical, activeRequests, volunteersAvailable, volunteersTotal, shelters, reached, resolvedToday, profiles, zones] =
    await Promise.all([
      prisma.helpRequest.count({ where: { status: 'PENDING' } }),
      prisma.helpRequest.count({ where: { priorityLevel: 'CRITICAL', status: { notIn: resolved } } }),
      prisma.helpRequest.count({ where: { status: { notIn: resolved } } }),
      prisma.volunteerProfile.count({ where: { available: true } }),
      prisma.volunteerProfile.count(),
      prisma.shelter.aggregate({ _sum: { occupancy: true, capacity: true } }),
      prisma.helpRequest.findMany({ where: { reachedAt: { not: null } }, select: { createdAt: true, reachedAt: true } }),
      prisma.helpRequest.count({ where: { resolvedAt: { gte: startOfDay }, status: { in: ['EVACUATED', 'SAFE'] } } }),
      prisma.citizenProfile.findMany(),
      loadActiveZones(),
    ]);

  const times = reached
    .map((r) => responseMinutes(r.createdAt, r.reachedAt))
    .filter((m): m is number => m !== null);
  const avg = times.length ? Math.round((times.reduce((a, b) => a + b, 0) / times.length) * 10) / 10 : null;

  const peopleAtRisk = profiles.filter((p) =>
    needsEvacuationSupport(computeVulnerability(vulnerabilityInput(p), zonesAt(p.lat, p.lng, zones)).score),
  ).length;

  return {
    pending,
    critical,
    activeRequests,
    volunteersAvailable,
    volunteersTotal,
    inShelters: shelters._sum.occupancy ?? 0,
    shelterCapacity: shelters._sum.capacity ?? 0,
    avgResponseMinutes: avg,
    resolvedToday,
    peopleRegistered: profiles.length,
    peopleAtRisk,
  };
}

export async function getPublicStats(): Promise<PublicStats> {
  const [peopleRegistered, volunteers, peopleHelped, sheltersOpen] = await Promise.all([
    // Public numbers count real sign-ups only, never the seeded demo scenario.
    prisma.citizenProfile.count({ where: { registeredBy: { isDemo: false } } }),
    prisma.volunteerProfile.count({ where: { user: { isDemo: false } } }),
    prisma.helpRequest.count({
      where: { status: { in: ['EVACUATED', 'SAFE'] }, citizenProfile: { registeredBy: { isDemo: false } } },
    }),
    prisma.shelter.count(),
  ]);
  return { peopleRegistered, volunteers, peopleHelped, sheltersOpen };
}

let timer: NodeJS.Timeout | null = null;

/**
 * Push fresh KPIs to the control room and the public landing page.
 * Debounced: a burst of changes (e.g. an alert escalating 20 people) sends one update.
 */
export function scheduleStatsBroadcast(delayMs = 400) {
  if (timer) return;
  timer = setTimeout(async () => {
    timer = null;
    const io = getIO();
    if (!io) return;
    const [dash, pub] = await Promise.all([getDashboardStats(), getPublicStats()]);
    io.to(rooms.admin).emit('stats:updated', dash);
    io.to(rooms.public).emit('public:stats', pub);
  }, delayMs);
}
