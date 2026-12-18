import type { PriorityLevel, RequestStatus } from '@shared/types';

/** Hex values matching the CSS tokens, for places that need raw colours (map, charts). */
export const COLORS = {
  primary: '#0F766E',
  primaryLight: '#CCFBF1',
  accent: '#F97316',
  critical: '#DC2626',
  high: '#EA580C',
  medium: '#F59E0B',
  low: '#16A34A',
  volunteer: '#2563EB',
  shelter: '#7C3AED',
  muted: '#64748B',
} as const;

export const PRIORITY_COLOR: Record<PriorityLevel, string> = {
  CRITICAL: COLORS.critical,
  HIGH: COLORS.high,
  MEDIUM: COLORS.medium,
  LOW: COLORS.low,
};

export const STATUS_COLOR: Record<RequestStatus, string> = {
  PENDING: COLORS.high,
  ASSIGNED: COLORS.volunteer,
  EN_ROUTE: COLORS.volunteer,
  REACHED: COLORS.shelter,
  EVACUATED: COLORS.low,
  SAFE: COLORS.low,
  CANCELLED: COLORS.muted,
};

/** Green → amber → red as a shelter fills up. */
export function occupancyColor(ratio: number): string {
  if (ratio >= 0.9) return COLORS.critical;
  if (ratio >= 0.7) return COLORS.medium;
  return COLORS.low;
}
