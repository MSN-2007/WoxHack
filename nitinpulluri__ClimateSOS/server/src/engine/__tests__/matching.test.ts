import { describe, expect, it } from 'vitest';
import { isEligible, rankVolunteers, scoreVolunteer, type MatchRequest, type MatchVolunteer } from '../matching';

// Chaderghat, Hyderabad
const req: MatchRequest = {
  lat: 17.3786,
  lng: 78.4867,
  mobility: 'INDEPENDENT',
  medicalDependencies: [],
  hearingImpairment: false,
  primaryLanguage: 'en',
  zones: [],
};

const vol = (id: string, over: Partial<MatchVolunteer> = {}): MatchVolunteer => ({
  id,
  lat: 17.3786,
  lng: 78.4867,
  available: true,
  vehicleType: 'BIKE',
  skills: [],
  maxCapacity: 2,
  activeAssignmentCount: 0,
  ...over,
});

describe('volunteer matching', () => {
  it('excludes unavailable, full and previously-declined volunteers', () => {
    expect(isEligible(req, vol('a', { available: false }))).toBe(false);
    expect(isEligible(req, vol('b', { activeAssignmentCount: 2, maxCapacity: 2 }))).toBe(false);
    expect(isEligible({ ...req, declinedVolunteerIds: ['c'] }, vol('c'))).toBe(false);
    expect(isEligible(req, vol('d'))).toBe(true);
  });

  it('requires a car, van or boat for wheelchair and bedridden people', () => {
    const wheelchair = { ...req, mobility: 'WHEELCHAIR' as const };
    expect(isEligible(wheelchair, vol('bike', { vehicleType: 'BIKE' }))).toBe(false);
    expect(isEligible(wheelchair, vol('none', { vehicleType: 'NONE' }))).toBe(false);
    expect(isEligible(wheelchair, vol('car', { vehicleType: 'CAR' }))).toBe(true);
    expect(isEligible({ ...req, mobility: 'BEDRIDDEN' }, vol('van', { vehicleType: 'VAN' }))).toBe(true);
  });

  it('prefers the closer volunteer when everything else is equal', () => {
    const near = vol('near', { lat: 17.381, lng: 78.49 });
    const far = vol('far', { lat: 17.44, lng: 78.38 });
    const ranked = rankVolunteers(req, [far, near]);
    expect(ranked.map((r) => r.volunteer.id)).toEqual(['near', 'far']);
    expect(ranked[0].distanceKm).toBeLessThan(ranked[1].distanceKm);
  });

  it('prefers MEDICAL over FIRST_AID for people with a medical dependency', () => {
    const medReq = { ...req, medicalDependencies: ['OXYGEN' as const] };
    const ranked = rankVolunteers(medReq, [
      vol('aid', { skills: ['FIRST_AID'] }),
      vol('med', { skills: ['MEDICAL'] }),
      vol('plain'),
    ]);
    expect(ranked.map((r) => r.volunteer.id)).toEqual(['med', 'aid', 'plain']);
    expect(ranked[0].summary).toContain('Medical');
  });

  it('prefers a boat, then a swimmer, in a severity ≥ 4 flood zone', () => {
    const flood = { ...req, zones: [{ type: 'FLOOD' as const, severity: 4 }] };
    const ranked = rankVolunteers(flood, [
      vol('car', { vehicleType: 'CAR' }),
      vol('swim', { skills: ['SWIMMING'] }),
      vol('boat', { vehicleType: 'BOAT' }),
    ]);
    expect(ranked.map((r) => r.volunteer.id)).toEqual(['boat', 'swim', 'car']);
  });

  it('does not give the boat bonus in shallow floods', () => {
    const shallow = { ...req, zones: [{ type: 'FLOOD' as const, severity: 2 }] };
    const boat = scoreVolunteer(shallow, vol('boat', { vehicleType: 'BOAT' }));
    const car = scoreVolunteer(shallow, vol('car', { vehicleType: 'CAR' }));
    expect(boat.score).toBe(car.score);
  });

  it('rewards speaking the person’s language', () => {
    const teluguReq = { ...req, primaryLanguage: 'te' as const };
    const ranked = rankVolunteers(teluguReq, [vol('en'), vol('te', { skills: ['TELUGU'] })]);
    expect(ranked[0].volunteer.id).toBe('te');
    expect(ranked[0].reasons).toContain('Speaks Telugu');
  });

  it('penalises volunteers who are already busy', () => {
    const ranked = rankVolunteers(req, [vol('busy', { activeAssignmentCount: 1 }), vol('free')]);
    expect(ranked[0].volunteer.id).toBe('free');
    expect(ranked[1].score).toBe(ranked[0].score - 10);
  });

  it('returns at most three matches with ETA at 20 km/h and readable reasons', () => {
    const many = Array.from({ length: 6 }, (_, i) => vol(`v${i}`, { lat: 17.3786 + i * 0.01, vehicleType: 'CAR' }));
    const ranked = rankVolunteers(req, many);
    expect(ranked).toHaveLength(3);
    // v1 is ~1.1 km away: 1.1 km / 20 km/h ≈ 3.3 min → 3 min
    expect(ranked[1].etaMinutes).toBe(3);
    expect(ranked[1].summary).toMatch(/^Has car · 1\.1 km away$/);
  });

  it('returns an empty list when nobody can help', () => {
    expect(rankVolunteers({ ...req, mobility: 'BEDRIDDEN' }, [vol('bike')])).toEqual([]);
  });
});
