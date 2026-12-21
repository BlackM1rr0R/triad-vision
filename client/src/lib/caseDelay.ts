import type { CaseStatus } from './types';

/**
 * Colour of "N days in status" in the admin panel. The usual length of each status comes from the server
 * (server/src/lib/caseNext/nextStep.ts TYPICAL_DAYS, sent as `typicalDays`), so a case turns red only when it really
 * takes longer than it should:
 *
 *   - neutral  below 70 % of the usual days, or when the usual length is unknown;
 *   - near     (amber) from 70 % of the usual days up to and including the last usual day;
 *   - over     (red)   past the usual days;
 *   - always neutral: final statuses, and DECISION_PENDING (the embassy decides, nobody here can be late);
 *   - APPOINTMENT_SCHEDULED follows the appointment, not the days: neutral until it has taken place, then amber
 *     ("was it lodged?") and red from the third day after it.
 *
 * Not to be mixed up with the "Ləngiyən" tile / filter of the cases list: that one counts what its label says
 * (three or more days in one status).
 */
export type DelayTone = 'neutral' | 'near' | 'over';

export interface DelayInput {
  status: CaseStatus;
  daysInStatus: number;
  typicalDays?: number | null;
  appointmentAt?: string | null;
}

export const NEAR_SHARE = 0.7;
/** Days after the appointment until "not confirmed yet" is overdue. */
export const APPOINTMENT_GRACE_DAYS = 3;
const ALWAYS_NEUTRAL: CaseStatus[] = ['APPROVED', 'REJECTED', 'CANCELLED', 'DECISION_PENDING'];
const DAY = 86_400_000;

export const delayTone = (c: DelayInput, now = Date.now()): DelayTone => {
  if (ALWAYS_NEUTRAL.includes(c.status)) return 'neutral';
  if (c.status === 'APPOINTMENT_SCHEDULED' && c.appointmentAt) {
    const passed = now - new Date(c.appointmentAt).getTime();
    if (passed <= 0) return 'neutral';
    return passed >= APPOINTMENT_GRACE_DAYS * DAY ? 'over' : 'near';
  }
  const typical = c.typicalDays ?? 0;
  if (typical <= 0) return 'neutral';
  if (c.daysInStatus > typical) return 'over';
  return c.daysInStatus >= Math.ceil(typical * NEAR_SHARE) ? 'near' : 'neutral';
};

/** Text colour only (header, facts). */
export const DELAY_TEXT: Record<DelayTone, string> = { neutral: '', near: 'font-semibold text-warning-fg', over: 'font-semibold text-danger-fg' };
/** Tinted chip (list rows, board cards). */
export const DELAY_CHIP: Record<DelayTone, string> = { neutral: 'bg-sunken text-muted', near: 'bg-warning-bg text-warning-fg', over: 'bg-danger-bg text-danger-fg' };
