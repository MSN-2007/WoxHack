/**
 * Alert check-in logic: counting responses and deciding who is overdue.
 *
 * After an alert is broadcast every person inside the zone must answer
 * "I'm safe" or "I need help". Anyone still silent when the deadline passes is
 * treated as UNRESPONSIVE and escalated automatically — silence during a flood
 * is itself a warning sign, especially for people who live alone.
 */
import type { AlertResponse, CheckInCounts } from '@shared/types';

export interface ReceiptLike {
  citizenProfileId: string;
  response: AlertResponse;
}

export function deadlineFor(sentAt: Date, deadlineMinutes: number): Date {
  return new Date(sentAt.getTime() + deadlineMinutes * 60_000);
}

export function isPastDeadline(sentAt: Date, deadlineMinutes: number, now: Date): boolean {
  return now.getTime() >= deadlineFor(sentAt, deadlineMinutes).getTime();
}

/** Receipts that have not been answered (the people to escalate). */
export function overdueReceipts<R extends ReceiptLike>(receipts: R[]): R[] {
  return receipts.filter((r) => r.response === 'NONE');
}

/**
 * Live counter for the control room: "38 in zone · 21 safe · 9 need help · 8 unresponsive".
 * Before escalation, silent people are "awaiting"; after it they are "unresponsive".
 */
export function countCheckIns(receipts: ReceiptLike[], escalated: boolean): CheckInCounts {
  const counts: CheckInCounts = { total: receipts.length, safe: 0, needHelp: 0, unresponsive: 0, awaiting: 0 };
  for (const r of receipts) {
    if (r.response === 'SAFE') counts.safe += 1;
    else if (r.response === 'NEED_HELP') counts.needHelp += 1;
    else if (escalated) counts.unresponsive += 1;
    else counts.awaiting += 1;
  }
  return counts;
}
