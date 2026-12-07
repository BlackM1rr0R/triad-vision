import { prisma } from '../../db.js';
import { asCurrency } from './split.js';
import { stageFromCase, syncCommission } from './service.js';

/**
 * A payment recorded on a case ("Ödəniş alındı", lib/casePayment) shows up in the settlement ledger ("Hesablaşmalar"):
 * one row per case (the oldest one when several exist), amounts computed from the billing data. Idempotent; never throws.
 */

const PAYMENT_EVENT = 'PAYMENT_RECEIVED'; // = lib/casePayment PAYMENT_EVENT (defined here to avoid an import cycle)
const AFTER_VISA_TRIGGER = 'CASE_STATUS:APPROVED';

export interface PaymentFacts {
  invoices: { grossCents: number; planId: string | null; status: string; currency: string }[];
  installments: { amountCents: number; status: string; trigger: string | null; currency: string }[];
  payments: { amountCents: number; currency: string }[];
}

/** Pure: total agreed, paid, currency and "after visa" flag of a case from its billing rows. */
export const computePaymentTotals = (f: PaymentFacts) => {
  const items = f.installments.filter((i) => i.status !== 'CANCELLED');
  const invs = f.invoices.filter((i) => i.status !== 'CANCELLED' && i.status !== 'DRAFT');
  const loose = invs.filter((i) => !i.planId); // invoices outside a plan (plan invoices are counted through the instalments)
  const paidCents = f.payments.reduce((n, p) => n + p.amountCents, 0);
  let amountCents = items.reduce((n, i) => n + i.amountCents, 0) + loose.reduce((n, i) => n + i.grossCents, 0);
  if (!items.length && !loose.length) amountCents = paidCents;
  const currency = asCurrency(items[0]?.currency ?? invs[0]?.currency ?? f.payments[0]?.currency, 'AZN');
  const payAfterVisa = items.some((i) => i.trigger === AFTER_VISA_TRIGGER && i.status !== 'PAID');
  return { amountCents, paidCents, currency, payAfterVisa };
};

export const syncCasePaymentSettlement = async (caseId: string, actorId?: string | null): Promise<{ entryId: string; created: boolean } | null> => {
  try {
    const c = await prisma.case.findUnique({
      where: { id: caseId },
      select: { id: true, status: true, partnerId: true, referrerId: true, client: { select: { firstName: true, lastName: true } } },
    });
    if (!c) return null;
    if (!(await prisma.caseEvent.findFirst({ where: { caseId, type: PAYMENT_EVENT }, select: { id: true } }))) return null;

    const [plans, invoices, payments] = await Promise.all([
      prisma.paymentPlan.findMany({ where: { caseId, status: { not: 'CANCELLED' } }, select: { id: true, currency: true } }),
      prisma.clientInvoice.findMany({ where: { caseId }, select: { grossCents: true, planId: true, status: true, currency: true } }),
      prisma.clientPayment.findMany({ where: { caseId }, select: { amountCents: true, currency: true } }),
    ]);
    const planIds = plans.map((p) => p.id);
    const items = planIds.length ? await prisma.paymentInstallment.findMany({ where: { planId: { in: planIds } }, select: { planId: true, amountCents: true, status: true, trigger: true } }) : [];
    const cur = new Map(plans.map((p) => [p.id, p.currency]));
    const totals = computePaymentTotals({ invoices, installments: items.map((i) => ({ ...i, currency: cur.get(i.planId) ?? 'AZN' })), payments });

    const clientName = `${c.client.firstName ?? ''} ${c.client.lastName ?? ''}`.trim().slice(0, 160) || '—';
    // "Zwischen Person" = the referrer when it is a ReferralPartner, else the partner firm of the case.
    const wanted = [c.referrerId, c.partnerId].filter((x): x is string => !!x);
    const found = wanted.length ? new Set((await prisma.referralPartner.findMany({ where: { id: { in: wanted } }, select: { id: true } })).map((p) => p.id)) : new Set<string>();
    const partnerId = wanted.find((id) => found.has(id)) ?? null;
    const stage = stageFromCase(c.status);

    const existing = await prisma.settlementEntry.findFirst({ where: { caseId }, orderBy: { createdAt: 'asc' } });
    let entryId: string;
    let created = false;
    let partnerChanged = false;
    if (!existing) {
      const row = await prisma.settlementEntry.create({
        data: { caseId, clientName, partnerId, ...(stage ? { stage } : {}), ...totals, createdById: actorId ?? null },
      });
      entryId = row.id;
      created = true;
      partnerChanged = !!partnerId;
    } else {
      entryId = existing.id;
      const data: Record<string, unknown> = { ...totals };
      if (!existing.partnerId && partnerId) {
        data.partnerId = partnerId;
        partnerChanged = true;
      }
      if (!existing.clientName.trim()) data.clientName = clientName;
      if (existing.stageAuto && stage && stage !== existing.stage) data.stage = stage;
      await prisma.settlementEntry.update({ where: { id: existing.id }, data });
    }
    if (partnerChanged) await syncCommission(entryId).catch(() => undefined);
    return { entryId, created };
  } catch (err) {
    console.error('[settlement] case payment sync failed', caseId, err);
    return null;
  }
};
