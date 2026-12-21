import type { CaseStatus } from '@/lib/types';
import type { NextStep } from './usePortalNav';

/** Statuses from which the client may see the employer (server lib/caseContracts/employerVisibility.ts). */
const REVEALED: CaseStatus[] = ['APPOINTMENT_SCHEDULED', 'DECISION_PENDING', 'APPROVED'];
const CLOSED: CaseStatus[] = ['APPROVED', 'REJECTED', 'CANCELLED'];

/** Whole calendar days between two moments (local time), never negative. */
export const daysBetween = (from: Date, to: Date) => {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.max(0, Math.round((day(to) - day(from)) / 86_400_000));
};

/**
 * Pure: what the greeting may say. Days only for an open case. The destination city follows the same rule as the
 * employer's name (from the appointment stage on, or once the main contract was sent): a city could hint at the
 * employer before. Unknown = null, the line leaves it out.
 */
export const greetingFacts = (
  c: { id: string; status: CaseStatus; createdAt: string } | null | undefined,
  next: Pick<NextStep, 'case' | 'journey' | 'statusLine'> | null | undefined,
  now = new Date(),
): { days: number | null; city: string | null } => {
  const started = c && !CLOSED.includes(c.status) ? new Date(c.createdAt) : null;
  const days = started && !Number.isNaN(started.getTime()) ? daysBetween(started, now) : null;
  const same = !!c && next?.case?.id === c.id;
  const allowed = same && (REVEALED.includes(next!.case!.status) || next!.statusLine?.note === 'MAIN_SENT');
  return { days, city: (allowed && next!.journey?.destination.city) || null };
};
