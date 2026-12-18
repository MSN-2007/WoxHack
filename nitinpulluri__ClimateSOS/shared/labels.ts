/** Human-readable labels for enum values, used in UI and in plain-English explanations. */
import type {
  HazardType,
  MedicalDependency,
  Mobility,
  PriorityLevel,
  RequestSource,
  RequestStatus,
  Skill,
  VehicleType,
} from './types';

export const MOBILITY_LABEL: Record<Mobility, string> = {
  INDEPENDENT: 'Walks independently',
  NEEDS_ASSISTANCE: 'Needs help walking',
  WHEELCHAIR: 'Uses wheelchair',
  BEDRIDDEN: 'Bedridden',
};

export const MEDICAL_LABEL: Record<MedicalDependency, string> = {
  OXYGEN: 'On oxygen',
  DIALYSIS: 'Needs dialysis',
  INSULIN: 'Insulin dependent',
  OTHER: 'Other medical need',
};

export const SKILL_LABEL: Record<Skill, string> = {
  FIRST_AID: 'First aid',
  MEDICAL: 'Medical',
  SWIMMING: 'Swimming',
  BOAT_OPERATION: 'Boat operation',
  HEAVY_LIFTING: 'Heavy lifting',
  SIGN_LANGUAGE: 'Sign language',
  TELUGU: 'Speaks Telugu',
  HINDI: 'Speaks Hindi',
};

export const VEHICLE_LABEL: Record<VehicleType, string> = {
  NONE: 'No vehicle',
  BIKE: 'Bike',
  CAR: 'Car',
  VAN: 'Van',
  BOAT: 'Boat',
};

export const STATUS_LABEL: Record<RequestStatus, string> = {
  PENDING: 'Waiting for volunteer',
  ASSIGNED: 'Volunteer assigned',
  EN_ROUTE: 'Help on the way',
  REACHED: 'Volunteer arrived',
  EVACUATED: 'Evacuated to shelter',
  SAFE: 'Safe',
  CANCELLED: 'Cancelled',
};

export const SOURCE_LABEL: Record<RequestSource, string> = {
  SELF: 'Self request',
  SOS: 'SOS',
  AUTO_FLAGGED: 'Auto-flagged',
  ADMIN_ENTERED: 'Control room',
};

export const PRIORITY_LABEL: Record<PriorityLevel, string> = {
  CRITICAL: 'Critical',
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low',
};

export const HAZARD_LABEL: Record<HazardType, string> = {
  FLOOD: 'Flood',
  CYCLONE: 'Cyclone',
  FIRE: 'Fire',
  LANDSLIDE: 'Landslide',
  HEATWAVE: 'Heatwave',
};
