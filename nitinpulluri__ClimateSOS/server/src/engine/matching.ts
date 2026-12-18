/**
 * Volunteer matching engine.
 *
 * Ranks available volunteers for one help request. Pure: takes plain objects,
 * returns a ranking with plain-English reasons a dispatcher can read at a glance.
 *
 * Rules
 *  - Hard filters: volunteer must be available, under capacity and not have
 *    declined this request. People in a wheelchair or bedridden can only be
 *    moved with a CAR, VAN or BOAT.
 *  - Soft preferences (bonus points):
 *      medical dependency  → MEDICAL (+25) or FIRST_AID (+15)
 *      deep flood (FLOOD zone severity ≥ 4) → BOAT (+30) or SWIMMING/BOAT_OPERATION (+15)
 *      language match (Telugu / Hindi speakers) → +10
 *      sign language for hearing-impaired → +10
 *      heavy lifting for wheelchair / bedridden → +8
 *  - Distance: 50 points at 0 km, falling linearly to 0 at 15 km.
 *  - Load: −10 for every mission the volunteer is already on.
 */
import { etaMinutes, haversineKm } from '@shared/geo';
import { SKILL_LABEL, VEHICLE_LABEL } from '@shared/labels';
import type {
  HazardType,
  Language,
  MedicalDependency,
  Mobility,
  Skill,
  VehicleType,
} from '@shared/types';

export const DISTANCE_WEIGHT = 50;
export const DISTANCE_CUTOFF_KM = 15;
export const LOAD_PENALTY = 10;

export interface MatchRequest {
  lat: number;
  lng: number;
  mobility: Mobility;
  medicalDependencies: MedicalDependency[];
  hearingImpairment: boolean;
  primaryLanguage: Language;
  zones: { type: HazardType; severity: number }[];
  declinedVolunteerIds?: string[];
}

export interface MatchVolunteer {
  id: string;
  lat: number;
  lng: number;
  available: boolean;
  vehicleType: VehicleType;
  skills: Skill[];
  maxCapacity: number;
  activeAssignmentCount: number;
}

export interface MatchResult<V extends MatchVolunteer = MatchVolunteer> {
  volunteer: V;
  score: number;
  distanceKm: number;
  etaMinutes: number;
  reasons: string[];
  /** Reasons joined with " · " — ready to show in the UI. */
  summary: string;
}

const CAN_CARRY_NON_WALKING: VehicleType[] = ['CAR', 'VAN', 'BOAT'];

export function needsCarryingVehicle(mobility: Mobility): boolean {
  return mobility === 'WHEELCHAIR' || mobility === 'BEDRIDDEN';
}

export function isDeepFlood(zones: MatchRequest['zones']): boolean {
  return zones.some((z) => z.type === 'FLOOD' && z.severity >= 4);
}

/** Can this volunteer take this request at all? */
export function isEligible(req: MatchRequest, v: MatchVolunteer): boolean {
  if (!v.available) return false;
  if (v.activeAssignmentCount >= v.maxCapacity) return false;
  if (req.declinedVolunteerIds?.includes(v.id)) return false;
  if (needsCarryingVehicle(req.mobility) && !CAN_CARRY_NON_WALKING.includes(v.vehicleType)) {
    return false;
  }
  return true;
}

/** Score a single eligible volunteer. Higher is better. */
export function scoreVolunteer<V extends MatchVolunteer>(req: MatchRequest, v: V): MatchResult<V> {
  const distanceKm = haversineKm(req.lat, req.lng, v.lat, v.lng);
  const reasons: string[] = [];
  let score = 0;

  if (v.vehicleType !== 'NONE') reasons.push(`Has ${VEHICLE_LABEL[v.vehicleType].toLowerCase()}`);

  // Medical needs: a trained responder is strongly preferred.
  if (req.medicalDependencies.length > 0) {
    if (v.skills.includes('MEDICAL')) {
      score += 25;
      reasons.push(SKILL_LABEL.MEDICAL);
    } else if (v.skills.includes('FIRST_AID')) {
      score += 15;
      reasons.push(SKILL_LABEL.FIRST_AID);
    }
  } else if (v.skills.includes('FIRST_AID')) {
    score += 3;
    reasons.push(SKILL_LABEL.FIRST_AID);
  }

  // Deep flood water: boats first, then strong swimmers.
  if (isDeepFlood(req.zones)) {
    if (v.vehicleType === 'BOAT') {
      score += 30;
    } else if (v.skills.includes('SWIMMING') || v.skills.includes('BOAT_OPERATION')) {
      score += 15;
      reasons.push(v.skills.includes('SWIMMING') ? SKILL_LABEL.SWIMMING : SKILL_LABEL.BOAT_OPERATION);
    }
  }

  // Language: speaking the person's language calms people and saves time.
  if (req.primaryLanguage === 'te' && v.skills.includes('TELUGU')) {
    score += 10;
    reasons.push(SKILL_LABEL.TELUGU);
  } else if (req.primaryLanguage === 'hi' && v.skills.includes('HINDI')) {
    score += 10;
    reasons.push(SKILL_LABEL.HINDI);
  }

  if (req.hearingImpairment && v.skills.includes('SIGN_LANGUAGE')) {
    score += 10;
    reasons.push(SKILL_LABEL.SIGN_LANGUAGE);
  }

  if (needsCarryingVehicle(req.mobility) && v.skills.includes('HEAVY_LIFTING')) {
    score += 8;
    reasons.push(SKILL_LABEL.HEAVY_LIFTING);
  }

  // Distance: closer is better, linear fall-off to zero at the cut-off.
  score += DISTANCE_WEIGHT * Math.max(0, 1 - distanceKm / DISTANCE_CUTOFF_KM);

  // Load: spread missions across volunteers.
  if (v.activeAssignmentCount > 0) {
    score -= LOAD_PENALTY * v.activeAssignmentCount;
    reasons.push(`On ${v.activeAssignmentCount} other mission${v.activeAssignmentCount > 1 ? 's' : ''}`);
  }

  reasons.push(`${distanceKm.toFixed(1)} km away`);

  return {
    volunteer: v,
    score: Math.round(score * 10) / 10,
    distanceKm: Math.round(distanceKm * 100) / 100,
    etaMinutes: etaMinutes(distanceKm),
    reasons,
    summary: reasons.join(' · '),
  };
}

/** Rank eligible volunteers, best first. Ties are broken by distance. */
export function rankVolunteers<V extends MatchVolunteer>(
  req: MatchRequest,
  volunteers: V[],
  limit = 3,
): MatchResult<V>[] {
  return volunteers
    .filter((v) => isEligible(req, v))
    .map((v) => scoreVolunteer(req, v))
    .sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm)
    .slice(0, limit);
}
