import type { CaseStatus, Code95Status } from '@prisma/client';

/**
 * "Cod 95 müraciəti" (pure rules). After the visa (case APPROVED) a truck driver asks for the Code 95 training /
 * exam in Lithuania:
 *
 *   REQUEST       client "Müraciət et" (or staff for them)      — / CANCELLED → REQUESTED
 *   BOOK_VISIT    client books the office visit to pay            REQUESTED / PAYMENT_DUE → PAYMENT_DUE
 *   PAY           staff "Ödəniş alındı" (amount, currency)       REQUESTED / PAYMENT_DUE → PAID
 *   SCHEDULE      staff "Litvada görüş" (date, time, place)      PAID / SCHEDULED → SCHEDULED (change = schedule again)
 *   UNSCHEDULE    staff cancel the appointment only              SCHEDULED → PAID
 *   COMPLETE      staff "Tamamlandı" after the appointment time   SCHEDULED → COMPLETED
 *   CANCEL        client (before paying) or staff (any time before COMPLETED) → CANCELLED
 */

export const CODE95_STATUSES = ['REQUESTED', 'PAYMENT_DUE', 'PAID', 'SCHEDULED', 'COMPLETED', 'CANCELLED'] as const satisfies readonly Code95Status[];
export type Code95Action = 'REQUEST' | 'BOOK_VISIT' | 'PAY' | 'SCHEDULE' | 'UNSCHEDULE' | 'COMPLETE' | 'CANCEL';
export type Code95Actor = 'CLIENT' | 'STAFF';

/** Office-visit reason (lib/clientProcess/texts VISIT_REASONS) of the Cod 95 payment visit. */
export const CODE95_VISIT_REASON = 'code95';
export const CODE95_CURRENCIES = ['AZN', 'EUR'] as const;

/** Case statuses in which Cod 95 can be asked for (after the visa). */
export const CODE95_CASE_STATUSES: CaseStatus[] = ['APPROVED'];

const FROM: Record<Code95Action, (Code95Status | null)[]> = {
  REQUEST: [null, 'CANCELLED'],
  BOOK_VISIT: ['REQUESTED', 'PAYMENT_DUE'],
  PAY: ['REQUESTED', 'PAYMENT_DUE'],
  SCHEDULE: ['PAID', 'SCHEDULED'],
  UNSCHEDULE: ['SCHEDULED'],
  COMPLETE: ['SCHEDULED'],
  CANCEL: ['REQUESTED', 'PAYMENT_DUE', 'PAID', 'SCHEDULED'],
};

const TO: Record<Code95Action, Code95Status> = {
  REQUEST: 'REQUESTED',
  BOOK_VISIT: 'PAYMENT_DUE',
  PAY: 'PAID',
  SCHEDULE: 'SCHEDULED',
  UNSCHEDULE: 'PAID',
  COMPLETE: 'COMPLETED',
  CANCEL: 'CANCELLED',
};

export interface TransitionCtx {
  actor: Code95Actor;
  caseStatus?: CaseStatus;
  /** Opened by the system when the visa was approved (lib/afterVisa): the client cannot withdraw it, staff can. */
  mandatory?: boolean;
  /** Truck driver case (lib/code95/truck.ts isTruckCase). */
  truck?: boolean;
  now?: Date;
  /** Recorded appointment (COMPLETE: only after it). */
  appointmentAt?: Date | null;
  /** New appointment time (SCHEDULE: must lie ahead). */
  at?: Date | null;
}

export type TransitionResult = { ok: true; to: Code95Status } | { ok: false; code: string };

/** Pure: the next status of an action, or the error code (409 unless noted). */
export const code95Transition = (from: Code95Status | null, action: Code95Action, ctx: TransitionCtx): TransitionResult => {
  const now = ctx.now ?? new Date();
  const staffOnly: Code95Action[] = ['PAY', 'SCHEDULE', 'UNSCHEDULE', 'COMPLETE'];
  if (ctx.actor === 'CLIENT' && staffOnly.includes(action)) return { ok: false, code: 'FORBIDDEN' };
  if (action === 'REQUEST') {
    if (!ctx.caseStatus || !CODE95_CASE_STATUSES.includes(ctx.caseStatus)) return { ok: false, code: 'CODE95_NOT_AVAILABLE' };
    if (ctx.truck === false) return { ok: false, code: 'CODE95_NOT_AVAILABLE' };
  }
  if (action === 'BOOK_VISIT' && ctx.actor !== 'CLIENT') return { ok: false, code: 'FORBIDDEN' };
  // The client cancels only before paying; afterwards staff do it (money is involved).
  if (action === 'CANCEL' && ctx.actor === 'CLIENT' && ctx.mandatory) return { ok: false, code: 'CODE95_MANDATORY' };
  if (action === 'CANCEL' && ctx.actor === 'CLIENT' && from !== 'REQUESTED' && from !== 'PAYMENT_DUE') return { ok: false, code: 'CODE95_CANCEL_NOT_ALLOWED' };
  if (!FROM[action].includes(from)) return { ok: false, code: from === null ? 'CODE95_NOT_FOUND' : 'CODE95_INVALID_TRANSITION' };
  if (action === 'SCHEDULE' && (!ctx.at || Number.isNaN(ctx.at.getTime()) || ctx.at.getTime() <= now.getTime())) return { ok: false, code: 'APPOINTMENT_IN_PAST' };
  if (action === 'COMPLETE' && ctx.appointmentAt && ctx.appointmentAt.getTime() > now.getTime()) return { ok: false, code: 'APPOINTMENT_NOT_PASSED' };
  return { ok: true, to: TO[action] };
};

/** Pure: the appointment time is over (staff confirm "Tamamlandı"). */
export const appointmentPassed = (a: { status: Code95Status; appointmentAt: Date | null }, now = new Date()) =>
  a.status === 'SCHEDULED' && !!a.appointmentAt && a.appointmentAt.getTime() <= now.getTime();

/** Pure: whole days until the appointment (0 = today / passed), for the client countdown. */
export const daysUntil = (at: Date | null, now = new Date()) => (at ? Math.max(0, Math.ceil((at.getTime() - now.getTime()) / 86_400_000)) : null);
