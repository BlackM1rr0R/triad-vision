import { prisma } from '../../db.js';

/**
 * Payment summary of one case for the client register: invoices (not DRAFT / CANCELLED), payments
 * recorded without an invoice and not yet invoiced instalments of active payment plans, per currency.
 * The register shows the main currency (the one with the largest total).
 */

export type PaymentState = 'none' | 'paid' | 'partly' | 'open';

export interface PaymentSummary {
  currency: string;
  totalCents: number;
  paidCents: number;
  outstandingCents: number;
  state: PaymentState;
  /** An invoice or instalment is past its due date and still unpaid. */
  overdue: boolean;
  /** More than one currency on the case (only the main one is summed up here). */
  mixed: boolean;
}

export interface PaymentInputs {
  invoices: { grossCents: number; paidCents: number; currency: string; status: string; dueDate: Date | null }[];
  /** ClientPayment rows without invoiceId. */
  payments: { amountCents: number; currency: string }[];
  /** PaymentInstallment rows of ACTIVE plans that have no invoice yet. */
  installments: { amountCents: number; currency: string; status: string; dueDate: Date | null }[];
}

export const emptyPaymentInputs = (): PaymentInputs => ({ invoices: [], payments: [], installments: [] });

interface Bucket {
  total: number;
  paid: number;
  overdue: boolean;
}

export const summarizePayments = (input: PaymentInputs, now: Date = new Date()): PaymentSummary => {
  const buckets = new Map<string, Bucket>();
  const bucket = (cur: string) => {
    const c = (cur || 'EUR').toUpperCase();
    let b = buckets.get(c);
    if (!b) buckets.set(c, (b = { total: 0, paid: 0, overdue: false }));
    return b;
  };
  for (const i of input.invoices) {
    if (i.status === 'DRAFT' || i.status === 'CANCELLED') continue;
    const b = bucket(i.currency);
    b.total += i.grossCents;
    b.paid += Math.min(i.paidCents, i.grossCents);
    if (i.grossCents > i.paidCents && (i.status === 'OVERDUE' || (i.dueDate && i.dueDate.getTime() < now.getTime()))) b.overdue = true;
  }
  for (const p of input.payments) {
    const b = bucket(p.currency);
    b.total += p.amountCents;
    b.paid += p.amountCents;
  }
  for (const n of input.installments) {
    if (n.status === 'PAID' || n.status === 'CANCELLED') continue;
    const b = bucket(n.currency);
    b.total += n.amountCents;
    if (n.status === 'OVERDUE' || (n.dueDate && n.dueDate.getTime() < now.getTime())) b.overdue = true;
  }
  if (!buckets.size) return { currency: 'EUR', totalCents: 0, paidCents: 0, outstandingCents: 0, state: 'none', overdue: false, mixed: false };
  const [currency, b] = [...buckets].sort((a, c) => c[1].total - a[1].total || a[0].localeCompare(c[0]))[0];
  const outstanding = Math.max(0, b.total - b.paid);
  const state: PaymentState = b.total <= 0 ? 'none' : outstanding === 0 ? 'paid' : b.paid > 0 ? 'partly' : 'open';
  return { currency, totalCents: b.total, paidCents: b.paid, outstandingCents: outstanding, state, overdue: outstanding > 0 && b.overdue, mixed: buckets.size > 1 };
};

/** Summaries for many cases with four batched queries (no per-case queries). */
export const loadPaymentSummaries = async (caseIds: string[], now: Date = new Date()): Promise<Map<string, PaymentSummary>> => {
  const out = new Map<string, PaymentSummary>();
  if (!caseIds.length) return out;
  const inputs = new Map<string, PaymentInputs>();
  const of = (id: string) => inputs.get(id) ?? inputs.set(id, emptyPaymentInputs()).get(id)!;
  const CHUNK = 1000;
  for (let i = 0; i < caseIds.length; i += CHUNK) {
    const ids = caseIds.slice(i, i + CHUNK);
    const [invoices, payments, plans] = await Promise.all([
      prisma.clientInvoice.findMany({
        where: { caseId: { in: ids }, status: { notIn: ['DRAFT', 'CANCELLED'] } },
        select: { caseId: true, grossCents: true, paidCents: true, currency: true, status: true, dueDate: true },
      }),
      prisma.clientPayment.findMany({ where: { caseId: { in: ids }, invoiceId: null, voidedAt: null }, select: { caseId: true, amountCents: true, currency: true } }),
      prisma.paymentPlan.findMany({
        where: { caseId: { in: ids }, status: 'ACTIVE' },
        select: { id: true, caseId: true, currency: true },
      }),
    ]);
    const planById = new Map(plans.map((p) => [p.id, p]));
    const installments = plans.length
      ? await prisma.paymentInstallment.findMany({
          where: { planId: { in: plans.map((p) => p.id) }, invoiceId: null, status: { in: ['PENDING', 'OVERDUE'] } },
          select: { planId: true, amountCents: true, status: true, dueDate: true },
        })
      : [];
    for (const x of invoices) if (x.caseId) of(x.caseId).invoices.push(x);
    for (const x of payments) if (x.caseId) of(x.caseId).payments.push(x);
    for (const n of installments) {
      const plan = planById.get(n.planId);
      if (plan?.caseId) of(plan.caseId).installments.push({ ...n, currency: plan.currency });
    }
  }
  for (const [id, input] of inputs) out.set(id, summarizePayments(input, now));
  return out;
};
