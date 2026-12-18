/**
 * Priority scoring engine.
 *
 * Pure functions only: no database, no clock (callers pass `now`). Every point
 * that is added is recorded as a human-readable line in the breakdown so the
 * control room, the volunteer and the citizen can all see *why* someone is
 * prioritised. That explainability matters: dispatchers must be able to trust
 * and override the ranking.
 *
 *   Age ≥ 75 +25 | 60–74 +15 | under 5 +20
 *   Lives alone +15
 *   Bedridden +30 | Wheelchair +25 | Needs assistance +15
 *   Oxygen / Dialysis +25 each | Insulin +15 | Other medical +10
 *   Pregnant +20 (3rd trimester +25)
 *   Children under 5 in household +8 each (max +16)
 *   Visual / hearing / cognitive impairment +10 each
 *   No vehicle +10
 *   Inside an active hazard zone + severity × 6 (most severe zone only)
 *   SOS +40 | Unresponsive after alert +30
 *   Waiting time +1 per 2 minutes pending (max +20)
 *   Total capped at 100.
 */
import type {
  MedicalDependency,
  Mobility,
  PriorityLevel,
  RequestSource,
  ScoreItem,
} from '@shared/types';

export const MAX_SCORE = 100;
export const MAX_WAITING_POINTS = 20;

export interface VulnerabilityInput {
  age: number;
  livesAlone: boolean;
  mobility: Mobility;
  medicalDependencies: MedicalDependency[];
  pregnant: boolean;
  pregnancyTrimester: number | null;
  childrenUnder5Count: number;
  visualImpairment: boolean;
  hearingImpairment: boolean;
  cognitiveImpairment: boolean;
  hasVehicle: boolean;
}

export interface ZoneHit {
  name: string;
  severity: number;
}

export interface PriorityContext {
  /** Active hazard zones the person is inside. Only the most severe one counts. */
  zones?: ZoneHit[];
  source?: RequestSource;
  /** True when the person did not answer an alert check-in before the deadline. */
  unresponsive?: boolean;
  /** Minutes the request has been waiting for a volunteer. */
  minutesWaiting?: number;
}

export interface PriorityResult {
  score: number;
  /** Uncapped sum, kept for analytics and tie-breaking. */
  rawScore: number;
  level: PriorityLevel;
  breakdown: ScoreItem[];
}

const MOBILITY_POINTS: Record<Mobility, { points: number; label: string } | null> = {
  INDEPENDENT: null,
  NEEDS_ASSISTANCE: { points: 15, label: 'Needs help walking' },
  WHEELCHAIR: { points: 25, label: 'Uses wheelchair' },
  BEDRIDDEN: { points: 30, label: 'Bedridden' },
};

const MEDICAL_POINTS: Record<MedicalDependency, { points: number; label: string }> = {
  OXYGEN: { points: 25, label: 'Depends on oxygen' },
  DIALYSIS: { points: 25, label: 'Needs dialysis' },
  INSULIN: { points: 15, label: 'Insulin dependent' },
  OTHER: { points: 10, label: 'Other medical dependency' },
};

/** Map a 0–100 score onto a priority level. */
export function levelForScore(score: number): PriorityLevel {
  if (score >= 75) return 'CRITICAL';
  if (score >= 50) return 'HIGH';
  if (score >= 30) return 'MEDIUM';
  return 'LOW';
}

/** Points earned purely from who the person is (no location, no incident). */
export function personalFactors(p: VulnerabilityInput): ScoreItem[] {
  const items: ScoreItem[] = [];

  if (p.age >= 75) items.push({ label: `Aged ${p.age} (75+)`, points: 25 });
  else if (p.age >= 60) items.push({ label: `Aged ${p.age} (60–74)`, points: 15 });
  else if (p.age < 5) items.push({ label: 'Young child (under 5)', points: 20 });

  if (p.livesAlone) items.push({ label: 'Lives alone', points: 15 });

  const mobility = MOBILITY_POINTS[p.mobility];
  if (mobility) items.push({ ...mobility });

  // De-duplicate so a malformed list can't double count.
  for (const dep of new Set(p.medicalDependencies)) {
    const m = MEDICAL_POINTS[dep];
    if (m) items.push({ ...m });
  }

  if (p.pregnant) {
    items.push(
      p.pregnancyTrimester === 3
        ? { label: 'Pregnant (3rd trimester)', points: 25 }
        : { label: 'Pregnant', points: 20 },
    );
  }

  const kids = Math.max(0, Math.floor(p.childrenUnder5Count));
  if (kids > 0) {
    items.push({
      label: `${kids} ${kids === 1 ? 'child' : 'children'} under 5 at home`,
      points: Math.min(16, kids * 8),
    });
  }

  if (p.visualImpairment) items.push({ label: 'Visual impairment', points: 10 });
  if (p.hearingImpairment) items.push({ label: 'Hearing impairment', points: 10 });
  if (p.cognitiveImpairment) items.push({ label: 'Cognitive impairment', points: 10 });
  if (!p.hasVehicle) items.push({ label: 'No vehicle to evacuate', points: 10 });

  return items;
}

/** Points from the hazard zone (most severe active zone the person is in). */
export function zoneFactor(zones: ZoneHit[] = []): ScoreItem | null {
  if (zones.length === 0) return null;
  const worst = zones.reduce((a, b) => (b.severity > a.severity ? b : a));
  const severity = Math.min(5, Math.max(1, Math.round(worst.severity)));
  return { label: `Inside ${worst.name} (severity ${severity})`, points: severity * 6 };
}

/** +1 point for every full 2 minutes waiting, capped at +20. */
export function waitingPoints(minutesWaiting: number): number {
  if (!Number.isFinite(minutesWaiting) || minutesWaiting <= 0) return 0;
  return Math.min(MAX_WAITING_POINTS, Math.floor(minutesWaiting / 2));
}

function finalise(items: ScoreItem[]): PriorityResult {
  const breakdown = items.filter((i) => i.points > 0).sort((a, b) => b.points - a.points);
  const rawScore = breakdown.reduce((sum, i) => sum + i.points, 0);
  const score = Math.min(MAX_SCORE, rawScore);
  return { score, rawScore, level: levelForScore(score), breakdown };
}

/**
 * Baseline vulnerability of a person (personal factors + hazard zone).
 * Used to flag people who may need evacuation support before anyone asks for help.
 */
export function computeVulnerability(p: VulnerabilityInput, zones: ZoneHit[] = []): PriorityResult {
  const items = personalFactors(p);
  const zone = zoneFactor(zones);
  if (zone) items.push(zone);
  return finalise(items);
}

/** Full priority of a help request: vulnerability + how the request arose + time waiting. */
export function computePriority(p: VulnerabilityInput, ctx: PriorityContext = {}): PriorityResult {
  const items = personalFactors(p);
  const zone = zoneFactor(ctx.zones);
  if (zone) items.push(zone);

  if (ctx.source === 'SOS') items.push({ label: 'Pressed SOS', points: 40 });
  if (ctx.unresponsive) items.push({ label: 'Did not respond to alert', points: 30 });

  const wait = waitingPoints(ctx.minutesWaiting ?? 0);
  if (wait > 0) {
    items.push({ label: `Waiting ${Math.floor(ctx.minutesWaiting ?? 0)} min`, points: wait });
  }
  return finalise(items);
}

/** A person is flagged for proactive evacuation support from MEDIUM vulnerability upwards. */
export function needsEvacuationSupport(score: number): boolean {
  return score >= 30;
}
