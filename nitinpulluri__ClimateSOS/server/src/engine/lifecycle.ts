/**
 * Help-request lifecycle state machine.
 *
 *   PENDING → ASSIGNED → EN_ROUTE → REACHED → EVACUATED | SAFE
 *
 * A request can be cancelled at any time before it is resolved, and a request
 * can drop back to PENDING if the volunteer declines or is unassigned.
 */
import type { RequestStatus } from '@shared/types';

const TRANSITIONS: Record<RequestStatus, RequestStatus[]> = {
  PENDING: ['ASSIGNED', 'CANCELLED', 'SAFE'],
  ASSIGNED: ['EN_ROUTE', 'PENDING', 'CANCELLED', 'REACHED'],
  EN_ROUTE: ['REACHED', 'PENDING', 'CANCELLED'],
  REACHED: ['EVACUATED', 'SAFE'],
  EVACUATED: [],
  SAFE: [],
  CANCELLED: [],
};

export function canTransition(from: RequestStatus, to: RequestStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function allowedNext(from: RequestStatus): RequestStatus[] {
  return [...TRANSITIONS[from]];
}

export function isResolved(status: RequestStatus): boolean {
  return status === 'EVACUATED' || status === 'SAFE' || status === 'CANCELLED';
}

/** The single "next step" a volunteer sees on the mission screen. */
export function nextVolunteerStep(status: RequestStatus): RequestStatus[] {
  switch (status) {
    case 'ASSIGNED':
      return ['EN_ROUTE'];
    case 'EN_ROUTE':
      return ['REACHED'];
    case 'REACHED':
      return ['EVACUATED', 'SAFE'];
    default:
      return [];
  }
}

/** Response time in minutes from request creation until a volunteer reached the person. */
export function responseMinutes(createdAt: Date, reachedAt: Date | null): number | null {
  if (!reachedAt) return null;
  return Math.max(0, Math.round(((reachedAt.getTime() - createdAt.getTime()) / 60000) * 10) / 10);
}
