import type { Prisma, Role } from '@prisma/client';
import { prisma } from '../../db.js';
import { FINAL_STATUSES } from '../caseFlow.js';
import { caseScopeWhere } from '../access/api.js';
import { withCaseScope } from '../access/resolve.js';
import { computeSteps, loadFacts, type NextStep, type RuleCode } from './nextStep.js';

/**
 * "Sizdən gözlənilir": who has to act on a case next. Derived from the same rules as the "Növbəti addım" column
 * (lib/caseNext/nextStep.ts), so the badge, the "Mənim etməli olduqlarım" filter, the daily digest and the
 * "a case needs you" notification can never disagree with the chip.
 *
 *  - staff   a team member has to do something (review, sign, record, plan arrival …)
 *  - client  the client has to do something (upload, sign, pay): shown muted
 *  - none    nothing to do (waiting for the embassy, finished …)
 */
export type Waiting = 'staff' | 'client' | 'none';

const STAFF_CODES: ReadonlySet<RuleCode> = new Set<RuleCode>([
  'PASSPORT_EXPIRED',
  'PASSPORT_BEFORE_ENTRY',
  'APPOINTMENT_PASSED',
  'DOCS_TO_REVIEW',
  'APPOINTMENT_PACKAGE',
  'APPOINTMENT_REMIND',
  'UNANSWERED_MESSAGE',
  'CONFIRM_CONTRACT',
  'SEND_CONTRACT',
  'RETURN_FOR_CHANGES',
  'BOOK_APPOINTMENT',
  'CLIENT_IDLE',
  'OVERDUE_TASKS',
  'TRIAD_SIGN_CONTRACT',
  'TRIAD_SIGN_AFTER_CLIENT',
  'RESEND_CONTRACT',
  'SEND_WORK_CONTRACT',
  'RESEND_WORK_CONTRACT',
  'APPROVE_WORK_CONTRACT',
  'MISSING_DOCS',
  'DECISION_OVERDUE',
  'CHECKLIST_GAP',
  'TRANSLATION_MISSING',
  'STATUS_OVERDUE',
  'SEND_MAIN_CONTRACT',
  'UNLOCK_EMBASSY_DOCS',
  'CONFIRM_PAYMENT_VISIT',
]);

const CLIENT_CODES: ReadonlySet<RuleCode> = new Set<RuleCode>(['CONTRACT_NOT_SIGNED', 'AWAIT_PAYMENT', 'AWAIT_WORK_SIGNATURE', 'AWAIT_CLIENT_SIGN', 'AWAIT_CLIENT', 'AWAIT_CLIENT_SUBMIT', 'AWAIT_CLIENT_FIX']);

/** VISA_APPROVED is a staff step only while the arrival / Cod 95 work is open: decided in the database (approvedStaffWhere). */
export const waitingOfCode = (code: RuleCode): Waiting => (STAFF_CODES.has(code) ? 'staff' : CLIENT_CODES.has(code) ? 'client' : 'none');

export interface WaitingResult {
  waiting: Waiting;
  /** The step the team has to do (the first staff step by priority), also when the top step waits for the client. */
  staffCode: RuleCode | null;
  staffParams: NextStep['params'];
  staffTone: NextStep['tone'] | null;
}

/** Pure (unit-tested): steps are sorted by priority, highest first (computeSteps). Any staff step wins; else the top step decides. */
export const classifySteps = (steps: Pick<NextStep, 'code' | 'tone' | 'params'>[]): WaitingResult => {
  const staff = steps.find((s) => waitingOfCode(s.code) === 'staff');
  if (staff) return { waiting: 'staff', staffCode: staff.code, staffParams: staff.params, staffTone: staff.tone };
  const top = steps[0];
  return { waiting: top ? waitingOfCode(top.code) : 'none', staffCode: null, staffParams: {}, staffTone: null };
};

/** Case page tab (?tab=) where the step is done. */
export type CaseTabKey = 'overview' | 'documents' | 'communication' | 'finance' | 'postArrival';
const TAB: Partial<Record<RuleCode, CaseTabKey>> = {
  DOCS_TO_REVIEW: 'documents',
  MISSING_DOCS: 'documents',
  CHECKLIST_GAP: 'documents',
  TRANSLATION_MISSING: 'documents',
  APPOINTMENT_PACKAGE: 'documents',
  CONFIRM_CONTRACT: 'documents',
  SEND_CONTRACT: 'documents',
  RESEND_CONTRACT: 'documents',
  SEND_WORK_CONTRACT: 'documents',
  RESEND_WORK_CONTRACT: 'documents',
  TRIAD_SIGN_CONTRACT: 'documents',
  TRIAD_SIGN_AFTER_CLIENT: 'documents',
  APPROVE_WORK_CONTRACT: 'documents',
  SEND_MAIN_CONTRACT: 'documents',
  UNLOCK_EMBASSY_DOCS: 'finance',
  CONFIRM_PAYMENT_VISIT: 'finance',
  AWAIT_PAYMENT: 'finance',
  UNANSWERED_MESSAGE: 'communication',
  CLIENT_IDLE: 'communication',
  OVERDUE_TASKS: 'communication',
  VISA_APPROVED: 'postArrival',
};
export const tabOfCode = (code: RuleCode): CaseTabKey => TAB[code] ?? 'overview';

const DAY = 86_400_000;
/** An approved visa stays "yours" this long if nobody planned the arrival. */
export const APPROVED_WINDOW_DAYS = 120;

/**
 * APPROVED cases the team still has to work on: the arrival plan was not made / submitted by the client and is not
 * confirmed yet, or the Cod 95 payment is to record / its appointment has passed.
 */
export const approvedStaffWhere = (now = new Date()): Prisma.CaseWhereInput => ({
  status: 'APPROVED',
  OR: [
    { closedAt: null },
    { closedAt: { gte: new Date(now.getTime() - APPROVED_WINDOW_DAYS * DAY) } },
  ],
  AND: [
    {
      OR: [
        { arrivalPlan: { is: null } },
        { arrivalPlan: { is: { status: 'SUBMITTED' } } },
        { code95Application: { is: { status: { in: ['REQUESTED', 'PAYMENT_DUE'] } } } },
        { code95Application: { is: { status: 'SCHEDULED', appointmentAt: { lte: now } } } },
      ],
    },
  ],
});

export interface StaffActionCase {
  caseId: string;
  number: string;
  clientName: string;
  assignedStaffId: string | null;
  code: RuleCode;
  params: NextStep['params'];
  tone: NextStep['tone'];
}

const CAP = 600;

/**
 * Cases waiting for the team inside `viewer`'s case scope (lib/access caseScopeWhere): the ones assigned to the
 * viewer, plus the unassigned ones for ADMIN and above. Open cases are classified with the next-step rules, approved
 * ones with approvedStaffWhere. At most CAP cases are looked at (newest changes first).
 */
export const staffActionCases = async (viewer: { id: string; role: Role }, opts: { now?: Date; onlyAssignedTo?: string | null; scopeOverride?: Prisma.CaseWhereInput; everyone?: boolean } = {}): Promise<StaffActionCase[]> => {
  const now = opts.now ?? new Date();
  const scope = opts.scopeOverride ?? (await caseScopeWhere(viewer));
  const assignedTo = opts.onlyAssignedTo ?? viewer.id;
  const isAdmin = viewer.role === 'ADMIN' || viewer.role === 'SUPER_ADMIN';
  const owner: Prisma.CaseWhereInput = opts.everyone ? {} : isAdmin && !opts.onlyAssignedTo ? { OR: [{ assignedStaffId: assignedTo }, { assignedStaffId: null }] } : { assignedStaffId: assignedTo };
  const where = withCaseScope({ AND: [owner, { OR: [{ status: { notIn: FINAL_STATUSES } }, approvedStaffWhere(now)] }] }, scope);
  const rows = await prisma.case.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    take: CAP,
    select: { id: true, number: true, status: true, assignedStaffId: true, client: { select: { firstName: true, lastName: true } } },
  });
  const open = rows.filter((r) => r.status !== 'APPROVED');
  const facts = await loadFacts(open.map((r) => r.id), { now });
  const factOf = new Map(facts.map((f) => [f.id, f]));
  const out: StaffActionCase[] = [];
  for (const r of rows) {
    const base = { caseId: r.id, number: r.number, clientName: `${r.client.firstName} ${r.client.lastName}`.trim(), assignedStaffId: r.assignedStaffId };
    if (r.status === 'APPROVED') {
      out.push({ ...base, code: 'VISA_APPROVED', params: {}, tone: 'info' });
      continue;
    }
    const f = factOf.get(r.id);
    if (!f) continue;
    const c = classifySteps(computeSteps(f, { now }));
    if (c.waiting === 'staff' && c.staffCode) out.push({ ...base, code: c.staffCode, params: c.staffParams, tone: c.staffTone ?? 'action' });
  }
  return out;
};

/** Ids of the cases of `staffActionCases` (the "Mənim etməli olduqlarım" filter). Cached for a few seconds per viewer. */
const cache = new Map<string, { at: number; ids: string[] }>();
const CACHE_MS = 10_000;
export const staffActionCaseIds = async (viewer: { id: string; role: Role }, scope: Prisma.CaseWhereInput): Promise<string[]> => {
  const key = `${viewer.id}|${JSON.stringify(scope)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.ids;
  const ids = (await staffActionCases(viewer, { scopeOverride: scope })).map((c) => c.caseId);
  if (cache.size > 200) cache.clear();
  cache.set(key, { at: Date.now(), ids });
  return ids;
};

/** Tests: forget the cached ids. */
export const resetStaffActionCache = () => cache.clear();

/** Of these case ids, the APPROVED ones the team still has to work on (list rows). */
export const approvedWaitingIds = async (caseIds: string[], now = new Date()): Promise<Set<string>> => {
  if (!caseIds.length) return new Set();
  const rows = await prisma.case.findMany({ where: { id: { in: caseIds }, AND: [approvedStaffWhere(now)] }, select: { id: true } });
  return new Set(rows.map((r) => r.id));
};
