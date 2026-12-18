import { describe, expect, it } from 'vitest';
import { canTransition, isResolved, nextVolunteerStep, responseMinutes } from '../lifecycle';
import { countCheckIns, isPastDeadline, overdueReceipts } from '../checkin';

describe('request lifecycle', () => {
  it('allows the happy path and forbids skipping back from resolved states', () => {
    expect(canTransition('PENDING', 'ASSIGNED')).toBe(true);
    expect(canTransition('ASSIGNED', 'EN_ROUTE')).toBe(true);
    expect(canTransition('EN_ROUTE', 'REACHED')).toBe(true);
    expect(canTransition('REACHED', 'EVACUATED')).toBe(true);
    expect(canTransition('REACHED', 'SAFE')).toBe(true);
    expect(canTransition('EVACUATED', 'PENDING')).toBe(false);
    expect(canTransition('PENDING', 'EVACUATED')).toBe(false);
  });

  it('gives the volunteer exactly one next step, two at the end', () => {
    expect(nextVolunteerStep('ASSIGNED')).toEqual(['EN_ROUTE']);
    expect(nextVolunteerStep('REACHED')).toEqual(['EVACUATED', 'SAFE']);
    expect(nextVolunteerStep('SAFE')).toEqual([]);
    expect(isResolved('CANCELLED')).toBe(true);
    expect(isResolved('REACHED')).toBe(false);
  });

  it('computes response time from creation to arrival', () => {
    const created = new Date('2026-01-01T10:00:00Z');
    expect(responseMinutes(created, new Date('2026-01-01T10:18:30Z'))).toBe(18.5);
    expect(responseMinutes(created, null)).toBeNull();
  });
});

describe('alert check-in', () => {
  const receipts = [
    { citizenProfileId: '1', response: 'SAFE' as const },
    { citizenProfileId: '2', response: 'NEED_HELP' as const },
    { citizenProfileId: '3', response: 'NONE' as const },
    { citizenProfileId: '4', response: 'NONE' as const },
  ];

  it('counts silent people as awaiting before the deadline and unresponsive after', () => {
    expect(countCheckIns(receipts, false)).toEqual({ total: 4, safe: 1, needHelp: 1, unresponsive: 0, awaiting: 2 });
    expect(countCheckIns(receipts, true)).toEqual({ total: 4, safe: 1, needHelp: 1, unresponsive: 2, awaiting: 0 });
  });

  it('finds overdue receipts and detects the deadline', () => {
    expect(overdueReceipts(receipts).map((r) => r.citizenProfileId)).toEqual(['3', '4']);
    const sent = new Date('2026-01-01T10:00:00Z');
    expect(isPastDeadline(sent, 2, new Date('2026-01-01T10:01:59Z'))).toBe(false);
    expect(isPastDeadline(sent, 2, new Date('2026-01-01T10:02:00Z'))).toBe(true);
  });
});
