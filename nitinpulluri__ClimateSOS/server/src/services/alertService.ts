/**
 * Alert → check-in → auto-escalation.
 *
 * 1. The control room broadcasts an alert for a hazard zone.
 * 2. Everyone registered inside the zone polygon gets an AlertReceipt and a
 *    real-time full-screen alert asking "I'm safe" / "I need help".
 * 3. "I need help" creates a HelpRequest immediately.
 * 4. When the deadline passes, everyone still silent is marked UNRESPONSIVE and
 *    gets an AUTO_FLAGGED request (+30 priority), so nobody is overlooked.
 */
import type { Alert, AlertReceipt, HazardZone } from '@prisma/client';
import type { AlertDTO, AlertResponse, CitizenAlertDTO } from '@shared/types';
import { pointInPolygon } from '@shared/geo';
import { prisma } from '../prisma/client';
import { AppError } from '../utils/errors';
import type { AuthUser } from '../middleware/auth';
import { countCheckIns, deadlineFor, isPastDeadline, overdueReceipts } from '../engine/checkin';
import { getIO } from '../sockets/io';
import { rooms } from '../sockets/rooms';
import { logActivity } from './activity';
import { createRequest, updateStatus } from './requestService';
import { toZoneShape } from './zones';
import { scheduleStatsBroadcast } from './statsService';
import { logger } from '../utils/logger';

type AlertWithRelations = Alert & { hazardZone: HazardZone; receipts: AlertReceipt[] };

function baseAlert(a: Alert & { hazardZone: HazardZone }): Omit<AlertDTO, 'counts'> {
  return {
    id: a.id,
    hazardZoneId: a.hazardZoneId,
    hazardZoneName: a.hazardZone.name,
    title: a.title,
    messageEn: a.messageEn,
    messageTe: a.messageTe,
    messageHi: a.messageHi,
    severity: a.severity,
    sentAt: a.sentAt.toISOString(),
    checkInDeadlineMinutes: a.checkInDeadlineMinutes,
    deadlineAt: deadlineFor(a.sentAt, a.checkInDeadlineMinutes).toISOString(),
    escalatedAt: a.escalatedAt?.toISOString() ?? null,
  };
}

export function toAlertDTO(a: AlertWithRelations): AlertDTO {
  return {
    ...baseAlert(a),
    counts: countCheckIns(
      a.receipts.map((r) => ({ citizenProfileId: r.citizenProfileId, response: r.response as AlertResponse })),
      !!a.escalatedAt,
    ),
  };
}

const alertInclude = { hazardZone: true, receipts: true } as const;

export async function getAlert(id: string): Promise<AlertDTO> {
  const a = await prisma.alert.findUnique({ where: { id }, include: alertInclude });
  if (!a) throw AppError.notFound('Alert');
  return toAlertDTO(a);
}

export async function listAlerts(): Promise<AlertDTO[]> {
  const rows = await prisma.alert.findMany({ include: alertInclude, orderBy: { sentAt: 'desc' }, take: 50 });
  return rows.map(toAlertDTO);
}

async function pushCounts(alertId: string, citizenProfileId?: string) {
  const dto = await getAlert(alertId);
  getIO()?.to(rooms.admin).emit('checkin:updated', { alertId, counts: dto.counts, citizenProfileId });
  return dto;
}

/** Alerts from the last 24 hours that involve any of this user's people. */
export async function citizenAlerts(userId: string): Promise<CitizenAlertDTO[]> {
  const since = new Date(Date.now() - 24 * 3600_000);
  const receipts = await prisma.alertReceipt.findMany({
    where: { citizenProfile: { registeredById: userId }, alert: { sentAt: { gte: since } } },
    include: { alert: { include: { hazardZone: true } }, citizenProfile: true },
    orderBy: { deliveredAt: 'desc' },
  });
  const byAlert = new Map<string, CitizenAlertDTO>();
  for (const r of receipts) {
    const entry =
      byAlert.get(r.alertId) ?? { alert: baseAlert(r.alert), receipts: [] as CitizenAlertDTO['receipts'] };
    entry.receipts.push({
      citizenProfileId: r.citizenProfileId,
      fullName: r.citizenProfile.fullName,
      response: r.response as AlertResponse,
      respondedAt: r.respondedAt?.toISOString() ?? null,
    });
    byAlert.set(r.alertId, entry);
  }
  return [...byAlert.values()];
}

export interface BroadcastInput {
  hazardZoneId: string;
  title: string;
  messageEn: string;
  messageTe: string;
  messageHi: string;
  checkInDeadlineMinutes: number;
}

export async function broadcastAlert(input: BroadcastInput, actor: AuthUser): Promise<AlertDTO> {
  const zone = await prisma.hazardZone.findUnique({ where: { id: input.hazardZoneId } });
  if (!zone) throw AppError.notFound('Hazard zone');
  if (!zone.active) throw AppError.conflict('Activate the zone before sending an alert for it.');
  const shape = toZoneShape(zone);

  // Point-in-polygon over every registered person.
  const people = await prisma.citizenProfile.findMany();
  const inside = people.filter((p) => pointInPolygon(p.lat, p.lng, shape.polygon));

  const alert = await prisma.alert.create({
    data: {
      hazardZoneId: zone.id,
      title: input.title,
      messageEn: input.messageEn,
      messageTe: input.messageTe,
      messageHi: input.messageHi,
      severity: zone.severity,
      checkInDeadlineMinutes: input.checkInDeadlineMinutes,
      sentById: actor.id,
      receipts: { create: inside.map((p) => ({ citizenProfileId: p.id })) },
    },
    include: alertInclude,
  });
  if (inside.length) {
    await prisma.citizenProfile.updateMany({
      where: { id: { in: inside.map((p) => p.id) }, checkInStatus: { not: 'NEEDS_HELP' } },
      data: { checkInStatus: 'UNKNOWN' },
    });
  }

  await logActivity(actor.id, 'alert.broadcast', 'Alert', alert.id, {
    zone: zone.name,
    people: inside.length,
    deadlineMinutes: input.checkInDeadlineMinutes,
  });

  // Each family gets one message listing only their own people.
  const io = getIO();
  const base = baseAlert(alert);
  const byUser = new Map<string, CitizenAlertDTO>();
  for (const p of inside) {
    const entry = byUser.get(p.registeredById) ?? { alert: base, receipts: [] };
    entry.receipts.push({ citizenProfileId: p.id, fullName: p.fullName, response: 'NONE', respondedAt: null });
    byUser.set(p.registeredById, entry);
  }
  for (const [userId, payload] of byUser) io?.to(rooms.user(userId)).emit('alert:broadcast', payload);

  const dto = toAlertDTO(alert);
  io?.to(rooms.admin).emit('alert:broadcast', dto);
  // Anyone on the public Live page checks their own location against the polygon.
  io?.to(rooms.public).emit('public:alert', { alert: base, polygon: shape.polygon });
  scheduleStatsBroadcast();
  return dto;
}

/** A citizen (or the control room on their behalf) answers the check-in. */
export async function respondToAlert(alertId: string, citizenProfileId: string, response: AlertResponse, actor: AuthUser) {
  const receipt = await prisma.alertReceipt.findUnique({
    where: { alertId_citizenProfileId: { alertId, citizenProfileId } },
    include: { citizenProfile: true, alert: true },
  });
  if (!receipt) throw AppError.notFound('Alert for this person');
  if (actor.role !== 'ADMIN' && receipt.citizenProfile.registeredById !== actor.id) throw AppError.forbidden();

  const now = new Date();
  await prisma.alertReceipt.update({
    where: { alertId_citizenProfileId: { alertId, citizenProfileId } },
    data: { response, respondedAt: now },
  });
  await prisma.citizenProfile.update({
    where: { id: citizenProfileId },
    data: { checkInStatus: response === 'SAFE' ? 'SAFE' : 'NEEDS_HELP', lastCheckIn: now },
  });
  await logActivity(actor.id, response === 'SAFE' ? 'checkin.safe' : 'checkin.need_help', 'CitizenProfile', citizenProfileId, {
    person: receipt.citizenProfile.fullName,
    alert: receipt.alert.title,
  });

  let requestId: string | null = null;
  if (response === 'NEED_HELP') {
    const { request } = await createRequest({ profileId: citizenProfileId, source: 'SELF', actor, alertId, note: 'Replied "I need help" to the alert' });
    requestId = request.id;
  } else {
    // Late "I'm safe" after auto-escalation: stand down the auto-flagged request if nobody is on it yet.
    const flagged = await prisma.helpRequest.findFirst({
      where: { citizenProfileId, source: 'AUTO_FLAGGED', status: 'PENDING' },
    });
    if (flagged) await updateStatus(flagged.id, 'CANCELLED', { ...actor, role: 'ADMIN' }, { note: 'Person checked in safe after the deadline' });
  }

  const dto = await pushCounts(alertId, citizenProfileId);
  getIO()
    ?.to(rooms.user(receipt.citizenProfile.registeredById))
    .emit('checkin:updated', { alertId, counts: dto.counts, citizenProfileId });
  scheduleStatsBroadcast();
  return { alert: dto, requestId };
}

/** Escalate everyone who has not answered one alert. Idempotent. */
export async function escalateAlert(alertId: string, actor: AuthUser | null): Promise<AlertDTO> {
  // Claim the alert first so two concurrent sweeps can't double-escalate.
  const claimed = await prisma.alert.updateMany({ where: { id: alertId, escalatedAt: null }, data: { escalatedAt: new Date() } });
  if (claimed.count === 0) return getAlert(alertId);

  const receipts = await prisma.alertReceipt.findMany({ where: { alertId }, include: { citizenProfile: true } });
  const silent = overdueReceipts(receipts.map((r) => ({ ...r, response: r.response as AlertResponse })));
  for (const r of silent) {
    await prisma.citizenProfile.update({ where: { id: r.citizenProfileId }, data: { checkInStatus: 'UNRESPONSIVE' } });
    await createRequest({ profileId: r.citizenProfileId, source: 'AUTO_FLAGGED', actor, alertId });
  }
  await logActivity(actor?.id ?? null, 'alert.escalated', 'Alert', alertId, {
    unresponsive: silent.length,
    trigger: actor ? 'manual' : 'deadline',
  });
  const dto = await pushCounts(alertId);
  getIO()?.to(rooms.admin).emit('alert:escalated', dto);
  scheduleStatsBroadcast();
  return dto;
}

/** Called by the scheduler every few seconds. */
export async function escalateDueAlerts(now = new Date()): Promise<number> {
  const open = await prisma.alert.findMany({ where: { escalatedAt: null } });
  let escalated = 0;
  for (const a of open) {
    if (isPastDeadline(a.sentAt, a.checkInDeadlineMinutes, now)) {
      try {
        await escalateAlert(a.id, null);
        escalated += 1;
      } catch (err) {
        logger.error({ err, alertId: a.id }, 'Failed to escalate alert');
      }
    }
  }
  return escalated;
}

/** Extend or shorten the check-in window before escalation has happened. */
export async function updateDeadline(alertId: string, minutes: number, actor: AuthUser) {
  const a = await prisma.alert.findUnique({ where: { id: alertId } });
  if (!a) throw AppError.notFound('Alert');
  if (a.escalatedAt) throw AppError.conflict('This alert has already been escalated.');
  await prisma.alert.update({ where: { id: alertId }, data: { checkInDeadlineMinutes: minutes } });
  await logActivity(actor.id, 'alert.deadline_changed', 'Alert', alertId, { minutes });
  const dto = await getAlert(alertId);
  getIO()?.to(rooms.admin).emit('checkin:updated', { alertId, counts: dto.counts });
  return dto;
}
