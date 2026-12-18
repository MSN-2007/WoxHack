/**
 * Domain types shared by the ClimateSOS server and client.
 *
 * The database stores enums as strings (SQLite has no native enums and we want the
 * schema to stay Postgres-compatible); these unions are the single source of truth
 * for the allowed values on both sides of the wire.
 */

export const ROLES = ['CITIZEN', 'VOLUNTEER', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const LANGUAGES = ['en', 'te', 'hi'] as const;
export type Language = (typeof LANGUAGES)[number];

export const MOBILITY = ['INDEPENDENT', 'NEEDS_ASSISTANCE', 'WHEELCHAIR', 'BEDRIDDEN'] as const;
export type Mobility = (typeof MOBILITY)[number];

export const MEDICAL_DEPENDENCIES = ['OXYGEN', 'DIALYSIS', 'INSULIN', 'OTHER'] as const;
export type MedicalDependency = (typeof MEDICAL_DEPENDENCIES)[number];

export const CHECK_IN_STATUSES = ['UNKNOWN', 'SAFE', 'NEEDS_HELP', 'UNRESPONSIVE'] as const;
export type CheckInStatus = (typeof CHECK_IN_STATUSES)[number];

export const VEHICLE_TYPES = ['NONE', 'BIKE', 'CAR', 'VAN', 'BOAT'] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export const SKILLS = [
  'FIRST_AID',
  'MEDICAL',
  'SWIMMING',
  'BOAT_OPERATION',
  'HEAVY_LIFTING',
  'SIGN_LANGUAGE',
  'TELUGU',
  'HINDI',
] as const;
export type Skill = (typeof SKILLS)[number];

export const REQUEST_SOURCES = ['SELF', 'SOS', 'AUTO_FLAGGED', 'ADMIN_ENTERED'] as const;
export type RequestSource = (typeof REQUEST_SOURCES)[number];

export const REQUEST_STATUSES = [
  'PENDING',
  'ASSIGNED',
  'EN_ROUTE',
  'REACHED',
  'EVACUATED',
  'SAFE',
  'CANCELLED',
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

/** Statuses after which a request no longer needs anyone. */
export const RESOLVED_STATUSES: readonly RequestStatus[] = ['EVACUATED', 'SAFE', 'CANCELLED'];
/** Statuses where a volunteer is actively working the request. */
export const ACTIVE_MISSION_STATUSES: readonly RequestStatus[] = ['ASSIGNED', 'EN_ROUTE', 'REACHED'];

export const PRIORITY_LEVELS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const;
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];

export const HAZARD_TYPES = ['FLOOD', 'CYCLONE', 'FIRE', 'LANDSLIDE', 'HEATWAVE'] as const;
export type HazardType = (typeof HAZARD_TYPES)[number];

export const ALERT_RESPONSES = ['SAFE', 'NEED_HELP', 'NONE'] as const;
export type AlertResponse = (typeof ALERT_RESPONSES)[number];

/** GeoJSON polygon: coordinates are [lng, lat] rings, first ring is the outer boundary. */
export interface GeoPolygon {
  type: 'Polygon';
  coordinates: [number, number][][];
}

export interface ScoreItem {
  label: string;
  points: number;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}
export interface ApiFailure {
  ok: false;
  error: { code: string; message: string; details?: unknown };
}
export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

/* ------------------------------------------------------------------ */
/* DTOs returned by the API                                            */
/* ------------------------------------------------------------------ */

export interface UserDTO {
  id: string;
  name: string;
  phone: string;
  role: Role;
  preferredLanguage: Language;
  createdAt: string;
  volunteerProfileId: string | null;
}

export interface AuthResponse {
  token: string;
  user: UserDTO;
}

export interface CitizenProfileDTO {
  id: string;
  registeredById: string;
  registeredByName?: string;
  fullName: string;
  age: number;
  phone: string | null;
  address: string;
  locality: string | null;
  lat: number;
  lng: number;
  livesAlone: boolean;
  mobility: Mobility;
  visualImpairment: boolean;
  hearingImpairment: boolean;
  cognitiveImpairment: boolean;
  medicalDependencies: MedicalDependency[];
  pregnant: boolean;
  pregnancyTrimester: number | null;
  childrenUnder5Count: number;
  hasVehicle: boolean;
  primaryLanguage: Language;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  notes: string | null;
  vulnerabilityScore: number;
  vulnerabilityLevel: PriorityLevel;
  vulnerabilityBreakdown: ScoreItem[];
  needsEvacuationSupport: boolean;
  inHazardZones: { id: string; name: string; severity: number }[];
  lastCheckIn: string | null;
  checkInStatus: CheckInStatus;
  createdAt: string;
  activeRequest: HelpRequestSummaryDTO | null;
}

export interface VolunteerDTO {
  id: string;
  userId: string;
  name: string;
  phone: string;
  lat: number;
  lng: number;
  available: boolean;
  hasVehicle: boolean;
  vehicleType: VehicleType;
  skills: Skill[];
  maxCapacity: number;
  activeAssignmentCount: number;
  completedCount: number;
  locationUpdatedAt: string | null;
}

export interface RequestEventDTO {
  id: string;
  type: string;
  message: string;
  actorName: string | null;
  createdAt: string;
}

export interface HelpRequestSummaryDTO {
  id: string;
  status: RequestStatus;
  source: RequestSource;
  priorityScore: number;
  priorityLevel: PriorityLevel;
  createdAt: string;
  updatedAt: string;
}

export interface HelpRequestDTO extends HelpRequestSummaryDTO {
  scoreBreakdown: ScoreItem[];
  citizenProfileId: string;
  profile: CitizenProfileDTO;
  assignedVolunteerId: string | null;
  volunteer: VolunteerDTO | null;
  shelterId: string | null;
  shelter: ShelterDTO | null;
  hazardZoneId: string | null;
  hazardZoneName: string | null;
  etaMinutes: number | null;
  acceptedAt: string | null;
  reachedAt: string | null;
  resolvedAt: string | null;
  responseMinutes: number | null;
  events?: RequestEventDTO[];
}

export interface VolunteerMatchDTO {
  volunteer: VolunteerDTO;
  score: number;
  distanceKm: number;
  etaMinutes: number;
  reasons: string[];
  summary: string;
}

export interface ShelterDTO {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  capacity: number;
  occupancy: number;
  accessible: boolean;
  hasMedicalSupport: boolean;
  hasPowerBackup: boolean;
  distanceKm?: number;
}

export interface HazardZoneDTO {
  id: string;
  name: string;
  type: HazardType;
  severity: number;
  polygon: GeoPolygon;
  active: boolean;
  createdAt: string;
  peopleInside: number;
}

export interface CheckInCounts {
  total: number;
  safe: number;
  needHelp: number;
  unresponsive: number;
  awaiting: number;
}

export interface AlertDTO {
  id: string;
  hazardZoneId: string;
  hazardZoneName: string;
  title: string;
  messageEn: string;
  messageTe: string;
  messageHi: string;
  severity: number;
  sentAt: string;
  checkInDeadlineMinutes: number;
  deadlineAt: string;
  escalatedAt: string | null;
  counts: CheckInCounts;
}

/** An alert as a citizen sees it: which of their profiles still need to answer. */
export interface CitizenAlertDTO {
  alert: Omit<AlertDTO, 'counts'>;
  receipts: {
    citizenProfileId: string;
    fullName: string;
    response: AlertResponse;
    respondedAt: string | null;
  }[];
}

export interface DashboardStats {
  pending: number;
  critical: number;
  activeRequests: number;
  volunteersAvailable: number;
  volunteersTotal: number;
  inShelters: number;
  shelterCapacity: number;
  avgResponseMinutes: number | null;
  resolvedToday: number;
  peopleRegistered: number;
  peopleAtRisk: number;
}

export interface PublicStats {
  peopleRegistered: number;
  volunteers: number;
  peopleHelped: number;
  sheltersOpen: number;
}

export interface ActivityDTO {
  id: string;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CitizenOverviewDTO {
  profiles: CitizenProfileDTO[];
  alerts: CitizenAlertDTO[];
  shelters: ShelterDTO[];
}

export interface VolunteerOverviewDTO {
  profile: VolunteerDTO;
  assignments: HelpRequestDTO[];
  nearby: (HelpRequestDTO & { distanceKm: number })[];
  completed: HelpRequestDTO[];
  shelters: ShelterDTO[];
}

export interface AnalyticsDTO {
  byPriority: { level: PriorityLevel; count: number }[];
  statusFunnel: { status: RequestStatus; count: number }[];
  responseTimes: { label: string; minutes: number; at: string }[];
  vulnerabilityMix: { label: string; count: number }[];
  sources: { source: RequestSource; count: number }[];
  leaderboard: { volunteerId: string; name: string; completed: number; vehicleType: VehicleType }[];
  checkInTotals: CheckInCounts;
}

/* ------------------------------------------------------------------ */
/* Real-time events                                                    */
/* ------------------------------------------------------------------ */

export interface ServerToClientEvents {
  'request:created': (r: HelpRequestDTO) => void;
  'request:updated': (r: HelpRequestDTO) => void;
  'request:assigned': (r: HelpRequestDTO) => void;
  'requests:rescored': (r: { id: string; priorityScore: number; priorityLevel: PriorityLevel }[]) => void;
  'alert:broadcast': (a: CitizenAlertDTO | AlertDTO) => void;
  'alert:escalated': (a: AlertDTO) => void;
  'checkin:updated': (c: { alertId: string; counts: CheckInCounts; citizenProfileId?: string }) => void;
  'volunteer:location': (v: { volunteerId: string; lat: number; lng: number; at: string }) => void;
  'volunteer:availability': (v: { volunteerId: string; available: boolean }) => void;
  'volunteer:updated': (v: VolunteerDTO) => void;
  'stats:updated': (s: DashboardStats) => void;
  'public:stats': (s: PublicStats) => void;
  'public:alert': (a: { alert: Omit<AlertDTO, 'counts'>; polygon: GeoPolygon }) => void;
  'shelter:updated': (s: ShelterDTO) => void;
  'shelter:deleted': (s: { id: string }) => void;
  'zone:updated': (z: HazardZoneDTO) => void;
  'zone:deleted': (z: { id: string }) => void;
  'profile:updated': (p: CitizenProfileDTO) => void;
  'activity:new': (a: ActivityDTO) => void;
}

export interface ClientToServerEvents {
  'rooms:refresh': () => void;
}

export interface LiveSituationDTO {
  zones: HazardZoneDTO[];
  shelters: ShelterDTO[];
  alerts: AlertDTO[];
}

export interface GuestStatusDTO {
  id: string;
  status: RequestStatus;
  priorityLevel: PriorityLevel;
  resolved: boolean;
  volunteer: { name: string; phone: string; lat: number; lng: number } | null;
  etaMinutes: number | null;
  shelter: string | null;
  updatedAt: string;
}
