import type { Prisma } from '@prisma/client';
import { prisma } from '../../db.js';
import { conflict, notFound } from '../http.js';
import { mailClient } from './service.js';
import { daysPastDue } from './math.js';

/**
 * Debt list of the finance section: open client invoices (SENT / PARTIALLY_PAID / OVERDUE), among them the
 * after-visa instalments (payment plan part that fires on CASE_STATUS:APPROVED), plus the manual
 * «Xatırlat» button. The reminder is the same text the hourly job sends (billingTexts reminder1 / reminder2).
 */

export const OPEN_STATUSES = ['SENT', 'PARTIALLY_PAID', 'OVERDUE'] as const;
export const REMIND_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const AFTER_VISA_TRIGGER = 'CASE_STATUS:APPROVED';

export const listClientDebts = async (scope: Prisma.CaseWhereInput = {}, now = new Date()) => {
  const restricted = Object.keys(scope).length > 0;
  const scopedCaseIds = restricted ? (await prisma.case.findMany({ where: scope, select: { id: true } })).map((c) => c.id) : null;
  const invoices = await prisma.clientInvoice.findMany({
    where: { status: { in: [...OPEN_STATUSES] }, ...(scopedCaseIds ? { caseId: { in: scopedCaseIds } } : {}) },
    orderBy: [{ dueDate: 'asc' }],
    take: 500,
  });
  const instIds = invoices.map((i) => i.installmentId).filter((x): x is string => !!x);
  const insts = instIds.length ? await prisma.paymentInstallment.findMany({ where: { id: { in: instIds } }, select: { id: true, trigger: true } }) : [];
  const afterVisa = new Set(insts.filter((i) => i.trigger === AFTER_VISA_TRIGGER).map((i) => i.id));
  const clients = await prisma.user.findMany({ where: { id: { in: [...new Set(invoices.map((i) => i.clientId))] } }, select: { id: true, firstName: true, lastName: true } });
  const name = new Map(clients.map((c) => [c.id, `${c.firstName ?? ''} ${c.lastName ?? ''}`.trim()]));
  const rows = invoices.map((i) => ({
    id: i.id,
    number: i.number,
    clientId: i.clientId,
    clientName: name.get(i.clientId) ?? '',
    caseId: i.caseId,
    dueDate: i.dueDate,
    status: i.status,
    currency: i.currency,
    grossCents: i.grossCents,
    openCents: Math.max(0, i.grossCents - i.paidCents),
    daysOverdue: i.status === 'OVERDUE' ? daysPastDue(i.dueDate, now) : 0,
    afterVisa: !!i.installmentId && afterVisa.has(i.installmentId),
    remindedAt: i.remindedAt,
    reminderCount: i.reminderCount,
  }));
  return { rows, count: rows.length };
};

/** Manual reminder: at most once per invoice per 24 h (also counts the automatic reminders). */
export const remindClientInvoice = async (invoiceId: string, now = new Date()) => {
  const inv = await prisma.clientInvoice.findUnique({ where: { id: invoiceId } });
  if (!inv || !(OPEN_STATUSES as readonly string[]).includes(inv.status)) throw notFound('INVOICE_NOT_OPEN');
  // The reminder text says the due date has passed: no manual reminder before that.
  if (inv.dueDate.getTime() > now.getTime()) throw conflict('NOT_DUE_YET', 'Bu hesabın ödəniş müddəti hələ bitməyib.');
  // Atomic claim: only one caller wins within the cooldown.
  const claimed = await prisma.clientInvoice.updateMany({
    where: { id: inv.id, status: { in: [...OPEN_STATUSES] }, OR: [{ remindedAt: null }, { remindedAt: { lt: new Date(now.getTime() - REMIND_COOLDOWN_MS) } }] },
    data: { remindedAt: now },
  });
  if (!claimed.count) throw conflict('REMINDER_TOO_SOON', 'Bu hesab üçün son 24 saatda artıq xatırlatma göndərilib.');
  const fresh = await prisma.clientInvoice.findUniqueOrThrow({ where: { id: inv.id } });
  const kind = fresh.reminderCount >= 1 ? 'reminder2' : 'reminder1';
  const { emailed } = await mailClient(fresh, kind);
  return { invoice: fresh, kind, emailed, remindedAt: now };
};
