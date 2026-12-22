import type { CaseStatus, Prisma } from '@prisma/client';
import { FINAL_STATUSES } from './caseFlow.js';

/**
 * The one "delayed case" rule (cases list chip "3+ gün eyni statusda", the `stuck` summary tile, the workload
 * board and the Monday report): an open case that entered its current status at least OVERDUE_DAYS days ago.
 */
export const OVERDUE_DAYS = 3;

const ALL_STATUSES: CaseStatus[] = [
  'DOCUMENTS_PENDING', 'DOCUMENTS_REVIEW', 'CONTRACT_SENT', 'CONTRACT_SIGNED', 'EMBASSY_DOCUMENTS',
  'EMBASSY_REVIEW', 'APPOINTMENT_SCHEDULED', 'DECISION_PENDING', 'APPROVED', 'REJECTED', 'CANCELLED',
];

/**
 * Overdue = entered the current status at least OVERDUE_DAYS ago. "Entered" is the newest status event into
 * the current status, else the creation time (as `daysInStatus` in the list). Since every event is newer than
 * the case itself: created before the cutoff and no event into the current status after it.
 */
export const overdueWhere = (now = new Date()): Prisma.CaseWhereInput => {
  const cutoff = new Date(now.getTime() - OVERDUE_DAYS * 24 * 60 * 60 * 1000);
  return {
    createdAt: { lte: cutoff },
    OR: ALL_STATUSES.map((s) => ({ status: s, events: { none: { toStatus: s, createdAt: { gt: cutoff } } } })),
  };
};

/** Open (not final) and overdue: the "stuck" tile of the cases list (`scope=open&overdue=1`). */
export const delayedCaseWhere = (now = new Date()): Prisma.CaseWhereInput => ({ AND: [{ status: { notIn: FINAL_STATUSES } }, overdueWhere(now)] });
