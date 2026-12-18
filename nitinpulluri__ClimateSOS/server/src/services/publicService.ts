import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import type { Mobility, MedicalDependency } from '@shared/types';
import { RESOLVED_STATUSES } from '@shared/types';
import { prisma } from '../prisma/client';
import { AppError } from '../utils/errors';
import { listZones } from './zoneService';
import { listShelters } from './shelterService';
import { createRequest } from './requestService';
import { toAlertDTO } from './alertService';

/** Everything the no-login Live page needs: active zones, shelters, alerts from the last 24 h. */
export async function liveSituation() {
  const since = new Date(Date.now() - 24 * 3600_000);
  const [zones, shelters, alerts] = await Promise.all([
    listZones(),
    listShelters(),
    prisma.alert.findMany({ where: { sentAt: { gte: since } }, include: { hazardZone: true, receipts: true }, orderBy: { sentAt: 'desc' }, take: 10 }),
  ]);
  return { zones: zones.filter((z) => z.active), shelters, alerts: alerts.map(toAlertDTO) };
}

export interface GuestSosInput {
  name: string;
  phone: string;
  lat: number;
  lng: number;
  age?: number | null;
  mobility?: Mobility;
  medicalDependencies?: MedicalDependency[];
  pregnant?: boolean;
  childrenUnder5Count?: number;
  note?: string | null;
}

/**
 * SOS from anyone, no account: we find or create a citizen account for the phone
 * number and a profile for the person, then raise an SOS request like any other.
 */
export async function guestSos(input: GuestSosInput) {
  let user = await prisma.user.findUnique({ where: { phone: input.phone } });
  if (!user) {
    // shortcut: random password, so guests can't sign in yet; add OTP login to let them claim the account.
    user = await prisma.user.create({
      data: { name: input.name, phone: input.phone, role: 'CITIZEN', passwordHash: await bcrypt.hash(randomBytes(12).toString('hex'), 10) },
    });
  }
  let profile = await prisma.citizenProfile.findFirst({ where: { registeredById: user.id, fullName: input.name } });
  const data = {
    lat: input.lat,
    lng: input.lng,
    ...(input.age != null ? { age: input.age } : {}),
    ...(input.mobility ? { mobility: input.mobility } : {}),
    ...(input.medicalDependencies ? { medicalDependencies: JSON.stringify(input.medicalDependencies) } : {}),
    ...(input.pregnant !== undefined ? { pregnant: input.pregnant } : {}),
    ...(input.childrenUnder5Count !== undefined ? { childrenUnder5Count: input.childrenUnder5Count } : {}),
  };
  profile = profile
    ? await prisma.citizenProfile.update({ where: { id: profile.id }, data })
    : await prisma.citizenProfile.create({
        data: { registeredById: user.id, fullName: input.name, phone: input.phone, address: 'Shared via live location', age: input.age ?? 30, ...data },
      });
  const { request } = await createRequest({ profileId: profile.id, source: 'SOS', actor: null, note: input.note ? `Guest SOS: ${input.note}` : 'Guest SOS from the public live page' });
  return { requestId: request.id };
}

/** Minimal, non-identifying status for the guest tracker (request ids are unguessable cuids). */
export async function guestStatus(id: string) {
  const r = await prisma.helpRequest.findUnique({ where: { id }, include: { assignedVolunteer: { include: { user: true } }, shelter: true } });
  if (!r) throw AppError.notFound('Request');
  return {
    id: r.id,
    status: r.status,
    priorityLevel: r.priorityLevel,
    resolved: RESOLVED_STATUSES.includes(r.status as (typeof RESOLVED_STATUSES)[number]),
    volunteer: r.assignedVolunteer ? { name: r.assignedVolunteer.user.name.split(' ')[0], phone: r.assignedVolunteer.user.phone, lat: r.assignedVolunteer.lat, lng: r.assignedVolunteer.lng } : null,
    etaMinutes: r.etaMinutes,
    shelter: r.shelter?.name ?? null,
    updatedAt: r.updatedAt.toISOString(),
  };
}
