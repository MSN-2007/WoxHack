import { describe, expect, it } from 'vitest';
import {
  computePriority,
  computeVulnerability,
  levelForScore,
  needsEvacuationSupport,
  waitingPoints,
  type VulnerabilityInput,
} from '../priority';

/** A healthy 35-year-old with a car: should score 0. */
const base: VulnerabilityInput = {
  age: 35,
  livesAlone: false,
  mobility: 'INDEPENDENT',
  medicalDependencies: [],
  pregnant: false,
  pregnancyTrimester: null,
  childrenUnder5Count: 0,
  visualImpairment: false,
  hearingImpairment: false,
  cognitiveImpairment: false,
  hasVehicle: true,
};

const pointsFor = (label: RegExp, items: { label: string; points: number }[]) =>
  items.find((i) => label.test(i.label))?.points;

describe('priority engine', () => {
  it('scores a healthy adult with a vehicle as 0 / LOW with an empty breakdown', () => {
    const r = computeVulnerability(base);
    expect(r.score).toBe(0);
    expect(r.level).toBe('LOW');
    expect(r.breakdown).toEqual([]);
  });

  it('applies the age bands (75+, 60–74, under 5) exclusively', () => {
    expect(computeVulnerability({ ...base, age: 82 }).score).toBe(25);
    expect(computeVulnerability({ ...base, age: 75 }).score).toBe(25);
    expect(computeVulnerability({ ...base, age: 60 }).score).toBe(15);
    expect(computeVulnerability({ ...base, age: 74 }).score).toBe(15);
    expect(computeVulnerability({ ...base, age: 3 }).score).toBe(20);
    expect(computeVulnerability({ ...base, age: 59 }).score).toBe(0);
  });

  it('adds mobility points by severity', () => {
    expect(computeVulnerability({ ...base, mobility: 'BEDRIDDEN' }).score).toBe(30);
    expect(computeVulnerability({ ...base, mobility: 'WHEELCHAIR' }).score).toBe(25);
    expect(computeVulnerability({ ...base, mobility: 'NEEDS_ASSISTANCE' }).score).toBe(15);
  });

  it('counts each medical dependency once', () => {
    const r = computeVulnerability({
      ...base,
      medicalDependencies: ['OXYGEN', 'DIALYSIS', 'INSULIN', 'OTHER', 'OXYGEN'],
    });
    expect(r.score).toBe(25 + 25 + 15 + 10);
  });

  it('gives third-trimester pregnancy more weight', () => {
    expect(computeVulnerability({ ...base, pregnant: true, pregnancyTrimester: 2 }).score).toBe(20);
    expect(computeVulnerability({ ...base, pregnant: true, pregnancyTrimester: 3 }).score).toBe(25);
  });

  it('caps young-children points at +16', () => {
    expect(computeVulnerability({ ...base, childrenUnder5Count: 1 }).score).toBe(8);
    expect(computeVulnerability({ ...base, childrenUnder5Count: 2 }).score).toBe(16);
    expect(computeVulnerability({ ...base, childrenUnder5Count: 5 }).score).toBe(16);
  });

  it('adds +10 for each impairment and for having no vehicle', () => {
    const r = computeVulnerability({
      ...base,
      visualImpairment: true,
      hearingImpairment: true,
      cognitiveImpairment: true,
      hasVehicle: false,
    });
    expect(r.score).toBe(40);
    expect(r.breakdown).toHaveLength(4);
  });

  it('uses only the most severe hazard zone (severity × 6)', () => {
    const r = computeVulnerability(base, [
      { name: 'Minor zone', severity: 2 },
      { name: 'Musi River Flood Zone', severity: 4 },
    ]);
    expect(r.score).toBe(24);
    expect(r.breakdown[0].label).toContain('Musi River Flood Zone');
  });

  it('adds SOS (+40) and unresponsive (+30) on top of vulnerability', () => {
    expect(computePriority(base, { source: 'SOS' }).score).toBe(40);
    expect(computePriority(base, { unresponsive: true }).score).toBe(30);
    expect(computePriority(base, { source: 'SELF' }).score).toBe(0);
  });

  it('adds one point per 2 waiting minutes, capped at 20', () => {
    expect(waitingPoints(0)).toBe(0);
    expect(waitingPoints(1.9)).toBe(0);
    expect(waitingPoints(7)).toBe(3);
    expect(waitingPoints(40)).toBe(20);
    expect(waitingPoints(400)).toBe(20);
    expect(waitingPoints(Number.NaN)).toBe(0);
  });

  it('caps the total at 100 but keeps the raw sum and every reason', () => {
    const r = computePriority(
      {
        ...base,
        age: 84,
        livesAlone: true,
        mobility: 'BEDRIDDEN',
        medicalDependencies: ['OXYGEN'],
        hasVehicle: false,
      },
      { source: 'SOS', zones: [{ name: 'Flood', severity: 5 }], minutesWaiting: 60 },
    );
    expect(r.score).toBe(100);
    expect(r.rawScore).toBe(25 + 15 + 30 + 25 + 10 + 30 + 40 + 20);
    expect(r.level).toBe('CRITICAL');
    expect(pointsFor(/SOS/, r.breakdown)).toBe(40);
  });

  it('sorts the breakdown with the largest factor first', () => {
    const r = computeVulnerability({ ...base, age: 65, mobility: 'WHEELCHAIR', livesAlone: true });
    expect(r.breakdown.map((b) => b.points)).toEqual([25, 15, 15]);
    expect(r.breakdown[0].label).toBe('Uses wheelchair');
  });

  it('maps scores to levels at the documented thresholds', () => {
    expect(levelForScore(100)).toBe('CRITICAL');
    expect(levelForScore(75)).toBe('CRITICAL');
    expect(levelForScore(74)).toBe('HIGH');
    expect(levelForScore(50)).toBe('HIGH');
    expect(levelForScore(49)).toBe('MEDIUM');
    expect(levelForScore(30)).toBe('MEDIUM');
    expect(levelForScore(29)).toBe('LOW');
    expect(levelForScore(0)).toBe('LOW');
  });

  it('flags people for evacuation support from MEDIUM vulnerability', () => {
    expect(needsEvacuationSupport(29)).toBe(false);
    expect(needsEvacuationSupport(30)).toBe(true);
  });

  it('rates a realistic case: 82-year-old wheelchair user on oxygen living alone in the flood zone', () => {
    const r = computeVulnerability(
      { ...base, age: 82, mobility: 'WHEELCHAIR', medicalDependencies: ['OXYGEN'], livesAlone: true, hasVehicle: false },
      [{ name: 'Musi River Flood Zone', severity: 4 }],
    );
    // 25 + 25 + 25 + 15 + 10 + 24 = 124 → capped
    expect(r.score).toBe(100);
    expect(r.level).toBe('CRITICAL');
  });
});
