/** zod schemas for every API input. Controllers receive already-validated data. */
import { z } from 'zod';
import {
  ALERT_RESPONSES,
  HAZARD_TYPES,
  LANGUAGES,
  MEDICAL_DEPENDENCIES,
  MOBILITY,
  PRIORITY_LEVELS,
  REQUEST_SOURCES,
  REQUEST_STATUSES,
  SKILLS,
  VEHICLE_TYPES,
} from '@shared/types';
import { isValidPolygon } from '../engine/geo';

/** Indian mobile numbers: 10 digits starting 6–9. Spaces, dashes and +91 are stripped. */
export const phoneSchema = z
  .string()
  .transform((s) => s.replace(/[\s-]/g, '').replace(/^(\+?91)(?=\d{10}$)/, ''))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number'));

const lat = z.coerce.number().min(-90).max(90);
const lng = z.coerce.number().min(-180).max(180);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

export const idParam = z.object({ id: z.string().min(1).max(64) });

/* ---------------- auth ---------------- */
export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(80),
  phone: phoneSchema,
  password: z.string().min(6, 'Use at least 6 characters').max(100),
  role: z.enum(['CITIZEN', 'VOLUNTEER']),
  preferredLanguage: z.enum(LANGUAGES).default('en'),
});

export const loginSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(1, 'Enter your password'),
});

export const updateMeSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  preferredLanguage: z.enum(LANGUAGES).optional(),
});

/* ---------------- citizen profiles ---------------- */
export const profileBaseSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Please enter a name').max(80),
    age: z.coerce.number().int().min(0).max(120),
    phone: phoneSchema.optional().nullable().or(z.literal('').transform(() => null)),
    address: z.string().trim().min(3, 'Please enter an address').max(200),
    locality: optionalText(60),
    lat,
    lng,
    livesAlone: z.boolean().default(false),
    mobility: z.enum(MOBILITY).default('INDEPENDENT'),
    visualImpairment: z.boolean().default(false),
    hearingImpairment: z.boolean().default(false),
    cognitiveImpairment: z.boolean().default(false),
    medicalDependencies: z.array(z.enum(MEDICAL_DEPENDENCIES)).max(4).default([]),
    pregnant: z.boolean().default(false),
    pregnancyTrimester: z.coerce.number().int().min(1).max(3).optional().nullable(),
    childrenUnder5Count: z.coerce.number().int().min(0).max(10).default(0),
    hasVehicle: z.boolean().default(false),
    primaryLanguage: z.enum(LANGUAGES).default('en'),
    emergencyContactName: optionalText(80),
    emergencyContactPhone: phoneSchema.optional().nullable().or(z.literal('').transform(() => null)),
    notes: optionalText(500),
  })
  .transform((p) => ({
    ...p,
    phone: p.phone ?? null,
    emergencyContactPhone: p.emergencyContactPhone ?? null,
    pregnancyTrimester: p.pregnant ? (p.pregnancyTrimester ?? null) : null,
  }));

export const understandNeedsSchema = z.object({ text: z.string().trim().min(3, 'Tell us a little more').max(1000) });

export type ProfileInput = z.infer<typeof profileBaseSchema>;

/** Control-room "Register by phone call": same fields, plus the caller's phone to own the record. */
export const adminProfileSchema = z.object({
  profile: profileBaseSchema,
  createRequest: z.boolean().default(false),
});

export const profileQuerySchema = z.object({
  search: z.string().trim().max(80).optional(),
  atRisk: z.enum(['true', 'false']).optional(),
  checkInStatus: z.enum(['UNKNOWN', 'SAFE', 'NEEDS_HELP', 'UNRESPONSIVE']).optional(),
  zoneId: z.string().optional(),
});

/* ---------------- requests ---------------- */
export const createRequestSchema = z.object({
  citizenProfileId: z.string().min(1),
  note: optionalText(300),
});

export const helpSchema = z.object({ note: optionalText(300) });

export const requestQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(20),
  priority: z.enum(PRIORITY_LEVELS).optional(),
  status: z.union([z.enum(REQUEST_STATUSES), z.literal('ACTIVE'), z.literal('RESOLVED')]).optional(),
  source: z.enum(REQUEST_SOURCES).optional(),
  zoneId: z.string().optional(),
  search: z.string().trim().max(80).optional(),
  sort: z.enum(['priorityScore', 'createdAt', 'updatedAt', 'status']).default('priorityScore'),
  order: z.enum(['asc', 'desc']).default('desc'),
});

export const assignSchema = z.object({ volunteerId: z.string().min(1).optional() });

export const statusSchema = z
  .object({
    status: z.enum(REQUEST_STATUSES),
    shelterId: z.string().optional().nullable(),
    note: optionalText(300),
  })
  .refine((v) => v.status !== 'EVACUATED' || !!v.shelterId, {
    message: 'Choose a shelter for the evacuation',
    path: ['shelterId'],
  });

export const respondSchema = z.object({ accept: z.boolean(), reason: optionalText(200) });
export const noteSchema = z.object({ message: z.string().trim().min(1).max(500) });

/* ---------------- volunteers ---------------- */
export const volunteerProfileSchema = z.object({
  lat,
  lng,
  vehicleType: z.enum(VEHICLE_TYPES).default('NONE'),
  skills: z.array(z.enum(SKILLS)).max(SKILLS.length).default([]),
  maxCapacity: z.coerce.number().int().min(1).max(5).default(2),
  available: z.boolean().default(true),
});
export const availabilitySchema = z.object({ available: z.boolean() });
export const locationSchema = z.object({ lat, lng });

/* ---------------- shelters ---------------- */
export const shelterSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    address: z.string().trim().min(3).max(200),
    lat,
    lng,
    capacity: z.coerce.number().int().min(1).max(10000),
    occupancy: z.coerce.number().int().min(0).max(10000).default(0),
    accessible: z.boolean().default(false),
    hasMedicalSupport: z.boolean().default(false),
    hasPowerBackup: z.boolean().default(false),
  })
  .refine((s) => s.occupancy <= s.capacity, { message: 'Occupancy cannot exceed capacity', path: ['occupancy'] });

/* ---------------- zones & alerts ---------------- */
const polygonSchema = z.custom<{ type: 'Polygon'; coordinates: [number, number][][] }>(isValidPolygon, {
  message: 'Draw a polygon with at least 3 points',
});

export const zoneSchema = z.object({
  name: z.string().trim().min(2).max(100),
  type: z.enum(HAZARD_TYPES),
  severity: z.coerce.number().int().min(1).max(5),
  polygon: polygonSchema,
  active: z.boolean().default(true),
});
export const zoneUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  severity: z.coerce.number().int().min(1).max(5).optional(),
  active: z.boolean().optional(),
});

export const alertSchema = z.object({
  hazardZoneId: z.string().min(1),
  title: z.string().trim().min(3).max(120),
  messageEn: z.string().trim().min(5).max(600),
  messageTe: z.string().trim().min(5).max(600),
  messageHi: z.string().trim().min(5).max(600),
  checkInDeadlineMinutes: z.coerce.number().min(0.5).max(180).default(2),
});

export const alertRespondSchema = z.object({
  citizenProfileId: z.string().min(1),
  response: z.enum(ALERT_RESPONSES).refine((r) => r !== 'NONE', 'Choose a response'),
});

export const activityQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
  entityType: z.string().max(40).optional(),
  search: z.string().trim().max(80).optional(),
});

export const guestSosSchema = z.object({
  name: z.string().trim().min(2, 'Please enter a name').max(80),
  phone: phoneSchema,
  lat,
  lng,
  age: z.coerce.number().int().min(0).max(120).optional().nullable(),
  mobility: z.enum(MOBILITY).optional(),
  medicalDependencies: z.array(z.enum(MEDICAL_DEPENDENCIES)).max(4).optional(),
  pregnant: z.boolean().optional(),
  childrenUnder5Count: z.coerce.number().int().min(0).max(10).optional(),
  note: optionalText(300),
});
