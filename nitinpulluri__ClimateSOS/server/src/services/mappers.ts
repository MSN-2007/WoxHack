/** Convert database rows into the DTOs defined in shared/types.ts. */
import type {
  ActivityLog,
  CitizenProfile,
  HazardZone,
  HelpRequest,
  RequestEvent,
  Shelter,
  User,
  VolunteerProfile,
} from '@prisma/client';
import {
  CHECK_IN_STATUSES,
  LANGUAGES,
  MEDICAL_DEPENDENCIES,
  MOBILITY,
  SKILLS,
  VEHICLE_TYPES,
  type ActivityDTO,
  type CheckInStatus,
  type CitizenProfileDTO,
  type HelpRequestDTO,
  type HelpRequestSummaryDTO,
  type Language,
  type Mobility,
  type PriorityLevel,
  type RequestSource,
  type RequestStatus,
  type ScoreItem,
  type ShelterDTO,
  type UserDTO,
  type VehicleType,
  type VolunteerDTO,
} from '@shared/types';
import { computeVulnerability, needsEvacuationSupport, type VulnerabilityInput } from '../engine/priority';
import { responseMinutes } from '../engine/lifecycle';
import type { ZoneShape } from '../engine/geo';
import { zonesAt } from './zones';
import { parseJson, parseList } from '../utils/json';

const oneOf = <T extends string>(value: string, allowed: readonly T[], fallback: T): T =>
  (allowed as readonly string[]).includes(value) ? (value as T) : fallback;

export const iso = (d: Date | null | undefined): string | null => (d ? d.toISOString() : null);

export function toUserDTO(u: User & { volunteerProfile?: { id: string } | null }): UserDTO {
  return {
    id: u.id,
    name: u.name,
    phone: u.phone,
    role: u.role as UserDTO['role'],
    preferredLanguage: oneOf(u.preferredLanguage, LANGUAGES, 'en'),
    createdAt: u.createdAt.toISOString(),
    volunteerProfileId: u.volunteerProfile?.id ?? null,
  };
}

/** The subset of a profile the scoring engine needs. */
export function vulnerabilityInput(p: CitizenProfile): VulnerabilityInput {
  return {
    age: p.age,
    livesAlone: p.livesAlone,
    mobility: oneOf<Mobility>(p.mobility, MOBILITY, 'INDEPENDENT'),
    medicalDependencies: parseList(p.medicalDependencies, MEDICAL_DEPENDENCIES),
    pregnant: p.pregnant,
    pregnancyTrimester: p.pregnancyTrimester,
    childrenUnder5Count: p.childrenUnder5Count,
    visualImpairment: p.visualImpairment,
    hearingImpairment: p.hearingImpairment,
    cognitiveImpairment: p.cognitiveImpairment,
    hasVehicle: p.hasVehicle,
  };
}

export function toRequestSummary(r: HelpRequest): HelpRequestSummaryDTO {
  return {
    id: r.id,
    status: r.status as RequestStatus,
    source: r.source as RequestSource,
    priorityScore: r.priorityScore,
    priorityLevel: r.priorityLevel as PriorityLevel,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export type ProfileWithRelations = CitizenProfile & {
  registeredBy?: User | null;
  requests?: HelpRequest[];
};

export function toProfileDTO(p: ProfileWithRelations, zones: ZoneShape[]): CitizenProfileDTO {
  const inZones = zonesAt(p.lat, p.lng, zones);
  const vuln = computeVulnerability(vulnerabilityInput(p), inZones);
  const active = p.requests?.find((r) => !['EVACUATED', 'SAFE', 'CANCELLED'].includes(r.status));
  return {
    id: p.id,
    registeredById: p.registeredById,
    registeredByName: p.registeredBy?.name,
    fullName: p.fullName,
    age: p.age,
    phone: p.phone,
    address: p.address,
    locality: p.locality,
    lat: p.lat,
    lng: p.lng,
    livesAlone: p.livesAlone,
    mobility: oneOf<Mobility>(p.mobility, MOBILITY, 'INDEPENDENT'),
    visualImpairment: p.visualImpairment,
    hearingImpairment: p.hearingImpairment,
    cognitiveImpairment: p.cognitiveImpairment,
    medicalDependencies: parseList(p.medicalDependencies, MEDICAL_DEPENDENCIES),
    pregnant: p.pregnant,
    pregnancyTrimester: p.pregnancyTrimester,
    childrenUnder5Count: p.childrenUnder5Count,
    hasVehicle: p.hasVehicle,
    primaryLanguage: oneOf<Language>(p.primaryLanguage, LANGUAGES, 'en'),
    emergencyContactName: p.emergencyContactName,
    emergencyContactPhone: p.emergencyContactPhone,
    notes: p.notes,
    vulnerabilityScore: vuln.score,
    vulnerabilityLevel: vuln.level,
    vulnerabilityBreakdown: vuln.breakdown,
    needsEvacuationSupport: needsEvacuationSupport(vuln.score),
    inHazardZones: inZones.map((z) => ({ id: z.id, name: z.name, severity: z.severity })),
    lastCheckIn: iso(p.lastCheckIn),
    checkInStatus: oneOf<CheckInStatus>(p.checkInStatus, CHECK_IN_STATUSES, 'UNKNOWN'),
    createdAt: p.createdAt.toISOString(),
    activeRequest: active ? toRequestSummary(active) : null,
  };
}

export type VolunteerWithUser = VolunteerProfile & { user: User };

export function toVolunteerDTO(v: VolunteerWithUser): VolunteerDTO {
  const vehicleType = oneOf<VehicleType>(v.vehicleType, VEHICLE_TYPES, 'NONE');
  return {
    id: v.id,
    userId: v.userId,
    name: v.user.name,
    phone: v.user.phone,
    lat: v.lat,
    lng: v.lng,
    available: v.available,
    hasVehicle: vehicleType !== 'NONE' && vehicleType !== 'BIKE' ? true : v.hasVehicle,
    vehicleType,
    skills: parseList(v.skills, SKILLS),
    maxCapacity: v.maxCapacity,
    activeAssignmentCount: v.activeAssignmentCount,
    completedCount: v.completedCount,
    locationUpdatedAt: iso(v.locationUpdatedAt),
  };
}

export function toShelterDTO(s: Shelter): ShelterDTO {
  return {
    id: s.id,
    name: s.name,
    address: s.address,
    lat: s.lat,
    lng: s.lng,
    capacity: s.capacity,
    occupancy: s.occupancy,
    accessible: s.accessible,
    hasMedicalSupport: s.hasMedicalSupport,
    hasPowerBackup: s.hasPowerBackup,
  };
}

export type RequestWithRelations = HelpRequest & {
  citizenProfile: ProfileWithRelations;
  assignedVolunteer: VolunteerWithUser | null;
  shelter: Shelter | null;
  hazardZone: HazardZone | null;
  events?: (RequestEvent & { actor: User | null })[];
};

export function toRequestDTO(r: RequestWithRelations, zones: ZoneShape[]): HelpRequestDTO {
  return {
    ...toRequestSummary(r),
    scoreBreakdown: parseJson<ScoreItem[]>(r.scoreBreakdown, []),
    citizenProfileId: r.citizenProfileId,
    profile: toProfileDTO(r.citizenProfile, zones),
    assignedVolunteerId: r.assignedVolunteerId,
    volunteer: r.assignedVolunteer ? toVolunteerDTO(r.assignedVolunteer) : null,
    shelterId: r.shelterId,
    shelter: r.shelter ? toShelterDTO(r.shelter) : null,
    hazardZoneId: r.hazardZoneId,
    hazardZoneName: r.hazardZone?.name ?? null,
    etaMinutes: r.etaMinutes,
    acceptedAt: iso(r.acceptedAt),
    reachedAt: iso(r.reachedAt),
    resolvedAt: iso(r.resolvedAt),
    responseMinutes: responseMinutes(r.createdAt, r.reachedAt),
    events: r.events?.map((e) => ({
      id: e.id,
      type: e.type,
      message: e.message,
      actorName: e.actor?.name ?? null,
      createdAt: e.createdAt.toISOString(),
    })),
  };
}

export function toActivityDTO(a: ActivityLog & { actor: User | null }): ActivityDTO {
  return {
    id: a.id,
    actorName: a.actor?.name ?? null,
    action: a.action,
    entityType: a.entityType,
    entityId: a.entityId,
    details: parseJson<Record<string, unknown> | null>(a.details, null),
    createdAt: a.createdAt.toISOString(),
  };
}
