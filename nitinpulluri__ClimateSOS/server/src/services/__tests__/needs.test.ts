import { describe, expect, it } from 'vitest';
import { keywordNeeds } from '../needsService';

describe('keywordNeeds (offline fallback)', () => {
  it('reads a typical family description', () => {
    const r = keywordNeeds('My mother is 78, bedridden after a stroke and uses oxygen at night. She lives alone.');
    expect(r.mobility).toBe('BEDRIDDEN');
    expect(r.medicalDependencies).toEqual(['OXYGEN']);
    expect(r.livesAlone).toBe(true);
    expect(r.source).toBe('keywords');
  });

  it('finds pregnancy trimester, children and impairments', () => {
    const r = keywordNeeds('I am 8 months pregnant with two small kids, and my husband is deaf');
    expect(r.pregnant).toBe(true);
    expect(r.pregnancyTrimester).toBe(3);
    expect(r.childrenUnder5Count).toBe(2);
    expect(r.hearingImpairment).toBe(true);
  });

  it('defaults safely when nothing matches', () => {
    const r = keywordNeeds('We are fine, just want updates');
    expect(r.mobility).toBe('INDEPENDENT');
    expect(r.medicalDependencies).toEqual([]);
    expect(r.findings).toEqual([]);
  });
});
