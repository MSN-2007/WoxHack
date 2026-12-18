import {
  PRIORITY_LEVELS,
  REQUEST_SOURCES,
  REQUEST_STATUSES,
  type AlertResponse,
  type AnalyticsDTO,
  type RequestSource,
  type VehicleType,
} from '@shared/types';
import { prisma } from '../prisma/client';
import { responseMinutes } from '../engine/lifecycle';
import { countCheckIns } from '../engine/checkin';
import { vulnerabilityInput } from './mappers';

export async function getAnalytics(): Promise<AnalyticsDTO> {
  const [requests, profiles, volunteers, receipts] = await Promise.all([
    prisma.helpRequest.findMany({ orderBy: { createdAt: 'asc' }, include: { citizenProfile: { select: { fullName: true } } } }),
    prisma.citizenProfile.findMany(),
    prisma.volunteerProfile.findMany({ include: { user: true }, orderBy: { completedCount: 'desc' }, take: 8 }),
    prisma.alertReceipt.findMany({ include: { alert: { select: { escalatedAt: true } } } }),
  ]);

  const byPriority = PRIORITY_LEVELS.map((level) => ({
    level,
    count: requests.filter((r) => r.priorityLevel === level && !['EVACUATED', 'SAFE', 'CANCELLED'].includes(r.status)).length,
  }));

  // Funnel: how many requests reached at least each stage.
  const order = ['PENDING', 'ASSIGNED', 'EN_ROUTE', 'REACHED'];
  const stageIndex = (s: string) => (s === 'EVACUATED' || s === 'SAFE' ? 4 : order.indexOf(s));
  const nonCancelled = requests.filter((r) => r.status !== 'CANCELLED');
  const statusFunnel = REQUEST_STATUSES.filter((s) => s !== 'CANCELLED' && s !== 'SAFE').map((status) => {
    const idx = status === 'EVACUATED' ? 4 : order.indexOf(status);
    return { status: status === 'EVACUATED' ? ('SAFE' as const) : status, count: nonCancelled.filter((r) => stageIndex(r.status) >= idx).length };
  });

  const responseTimes = requests
    .filter((r) => r.reachedAt)
    .map((r) => ({
      label: r.citizenProfile.fullName.split(' ')[0],
      minutes: responseMinutes(r.createdAt, r.reachedAt) ?? 0,
      at: (r.reachedAt as Date).toISOString(),
    }))
    .sort((a, b) => a.at.localeCompare(b.at));

  const buckets = { 'Elderly (60+)': 0, 'Mobility support': 0, 'Medical dependency': 0, Pregnant: 0, 'Infants at home': 0, 'Lives alone': 0, 'No vehicle': 0 };
  for (const p of profiles) {
    const v = vulnerabilityInput(p);
    if (v.age >= 60) buckets['Elderly (60+)'] += 1;
    if (v.mobility !== 'INDEPENDENT') buckets['Mobility support'] += 1;
    if (v.medicalDependencies.length) buckets['Medical dependency'] += 1;
    if (v.pregnant) buckets.Pregnant += 1;
    if (v.childrenUnder5Count > 0) buckets['Infants at home'] += 1;
    if (v.livesAlone) buckets['Lives alone'] += 1;
    if (!v.hasVehicle) buckets['No vehicle'] += 1;
  }

  const sources = REQUEST_SOURCES.map((source) => ({
    source,
    count: requests.filter((r) => (r.source as RequestSource) === source).length,
  }));

  return {
    byPriority,
    statusFunnel,
    responseTimes,
    vulnerabilityMix: Object.entries(buckets).map(([label, count]) => ({ label, count })),
    sources,
    leaderboard: volunteers.map((v) => ({
      volunteerId: v.id,
      name: v.user.name,
      completed: v.completedCount,
      vehicleType: v.vehicleType as VehicleType,
    })),
    checkInTotals: sumCounts(receipts),
  };
}

/** Check-in totals across all alerts; silence only counts as "unresponsive" once that alert escalated. */
function sumCounts(receipts: { citizenProfileId: string; response: string; alert: { escalatedAt: Date | null } }[]) {
  const escalated = receipts.filter((r) => r.alert.escalatedAt);
  const open = receipts.filter((r) => !r.alert.escalatedAt);
  const toReceipt = (r: (typeof receipts)[number]) => ({ citizenProfileId: r.citizenProfileId, response: r.response as AlertResponse });
  const a = countCheckIns(escalated.map(toReceipt), true);
  const b = countCheckIns(open.map(toReceipt), false);
  return {
    total: a.total + b.total,
    safe: a.safe + b.safe,
    needHelp: a.needHelp + b.needHelp,
    unresponsive: a.unresponsive + b.unresponsive,
    awaiting: a.awaiting + b.awaiting,
  };
}
