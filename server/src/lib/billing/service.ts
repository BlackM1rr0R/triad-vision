import crypto from 'node:crypto';
import { z } from 'zod';
import type { ClientInvoice, ClientPayment, Prisma } from '@prisma/client';
import { prisma } from '../../db.js';
import { badRequest, conflict, notFound, parse } from '../http.js';
import { renderEmail, sendMail } from '../mailer.js';
import { notifyStaff, notifyUser } from '../notifications.js';
import { config } from '../../config.js';
import { formatInvoiceDate } from '../invoiceTexts.js';
import { currencySchema, formatMoney, groupByCurrency } from './currency.js';
import { NUMBER_PREFIX, entityForCurrency, entityOfInvoice, getBillingEntities } from './entities.js';
import {
  LINE_CATEGORIES,
  OPEN_STATUSES,
  PAYMENT_METHODS,
  clientLines,
  computeClientTotals,
  daysPastDue,
  deriveStatus,
  isPastDue,
  nextNumberFrom,
  openCents,
  type ClientInvoiceStatus,
  type ClientLine,
} from './math.js';
import { effectiveVatRate, loadBillingContext, type BillingContext, type ClientBillingSettings } from './settings.js';
import { asBillingLocale, billingTexts, staffBillingTexts, type BillingLocale } from './texts.js';
import { buildClientInvoicePdf, buildReceiptPdf } from './pdf.js';
import { createAutomationTask } from '../automation/tasks.js';
import { csvSafe } from '../csvSafe.js';

/**
 * Client invoices and payments (private clients). Mirrors the company invoices (routes/admin/invoices.ts):
 * drafts get a placeholder number, sending issues the next TV-KR-YYYY-NNNN number and e-mails the PDF; the
 * status follows the payments (PARTIALLY_PAID / PAID) and the due date (OVERDUE, hourly job). Cancelling keeps
 * the number and turns the invoice into a Stornorechnung (only while nothing was paid). Instalment invoices of
 * a payment plan (plans.ts) go through the same functions.
 */

const DAY = 24 * 60 * 60 * 1000;
export const PORTAL_LINK = '/account/payments';

// ─── Shapes ──────────────────────────────────────────────────────────

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(`${s}T12:00:00Z`)), 'INVALID_DATE');
/** Calendar days are stored at noon UTC so they never shift a day in any time zone. */
export const atNoon = (s: string) => new Date(`${s}T12:00:00Z`);
export const todayIso = (now = new Date()) => now.toISOString().slice(0, 10);
const emptyToNull = z.literal('').transform(() => null);

export const lineSchema = z.object({
  description: z.string().trim().min(1).max(500),
  quantity: z.coerce.number().positive().max(100000).refine((n) => Math.round(n * 100) === n * 100, 'MAX_2_DECIMALS'),
  unitPriceCents: z.coerce.number().int().min(-100_000_000).max(100_000_000),
  category: z.enum(LINE_CATEGORIES).default('SERVICE_FEE'),
});

export const invoiceInput = z.object({
  clientId: z.string().trim().min(1).max(40),
  caseId: z.string().trim().max(40).optional().nullable().or(emptyToNull),
  issueDate: day.optional(),
  dueDate: day.optional(),
  serviceFrom: day.optional().nullable().or(emptyToNull),
  serviceTo: day.optional().nullable().or(emptyToNull),
  items: z.array(lineSchema).min(1).max(60),
  note: z.string().trim().max(2000).optional().nullable(),
  /** Document currency (EUR / AZN / TRY); default: the billing default currency (billing/entities.ts). */
  currency: currencySchema.optional(),
});
export type InvoiceInput = z.input<typeof invoiceInput>;

export const paymentInput = z.object({
  amountCents: z.coerce.number().int().min(1).max(100_000_000),
  method: z.enum(PAYMENT_METHODS),
  paidAt: day.optional(),
  reference: z.string().trim().max(120).optional().nullable(),
  note: z.string().trim().max(500).optional().nullable(),
});

type ClientUser = { id: string; firstName: string; lastName: string; email: string; address: string | null; city: string | null; locale: string; role: string; isActive: boolean };
const CLIENT_SELECT = { id: true, firstName: true, lastName: true, email: true, address: true, city: true, locale: true, role: true, isActive: true } as const;

export const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`.trim();

const loadClient = async (id: string): Promise<ClientUser> => {
  const u = await prisma.user.findUnique({ where: { id }, select: CLIENT_SELECT });
  if (!u || u.role !== 'CLIENT') throw notFound('CLIENT_NOT_FOUND');
  return u;
};

export const findInvoice = async (id: string) => {
  const inv = await prisma.clientInvoice.findUnique({ where: { id } });
  if (!inv) throw notFound('INVOICE_NOT_FOUND');
  return inv;
};

export const invoiceView = (inv: ClientInvoice, extra: { clientName?: string; clientEmail?: string; caseNumber?: string | null } = {}) => {
  const items = clientLines(inv.items);
  const t = computeClientTotals(items, inv.vatRate);
  return {
    ...inv,
    number: inv.status === 'DRAFT' ? null : inv.number,
    items,
    taxableCents: t.taxableCents,
    passThroughCents: t.passThroughCents,
    openCents: openCents(inv),
    ...extra,
  };
};
export type ClientInvoiceView = ReturnType<typeof invoiceView>;

export const pdfFileName = (inv: Pick<ClientInvoice, 'number' | 'status'>) =>
  `${inv.status === 'DRAFT' ? 'Rechnung-Entwurf' : inv.status === 'CANCELLED' ? `Storno-${inv.number}` : `Rechnung-${inv.number}`}.pdf`;

// ─── Data building ───────────────────────────────────────────────────

const buildData = (body: z.infer<typeof invoiceInput>, settings: ClientBillingSettings) => {
  const issue = body.issueDate ?? todayIso();
  const issueDate = atNoon(issue);
  const dueDate = body.dueDate ? atNoon(body.dueDate) : new Date(issueDate.getTime() + settings.paymentTermsDays * DAY);
  if (dueDate.getTime() < issueDate.getTime()) throw badRequest('DUE_BEFORE_ISSUE');
  if (body.serviceFrom && body.serviceTo && body.serviceTo < body.serviceFrom) throw badRequest('INVALID_PERIOD');
  const vatRate = effectiveVatRate(settings);
  const servicePeriod = body.serviceFrom || body.serviceTo ? { from: body.serviceFrom ?? body.serviceTo ?? null, to: body.serviceTo ?? body.serviceFrom ?? null } : null;
  const items: ClientLine[] = body.items.map((l) => ({ ...l, ...(servicePeriod ? { servicePeriod } : {}) }));
  const totals = computeClientTotals(items, vatRate);
  if (totals.grossCents <= 0) throw badRequest('NEGATIVE_TOTAL');
  return {
    issueDate,
    dueDate,
    vatRate,
    items: items as unknown as Prisma.InputJsonValue,
    netCents: totals.netCents,
    vatCents: totals.vatCents,
    grossCents: totals.grossCents,
    note: body.note || null,
  };
};

const draftNumber = () => `DRAFT-${crypto.randomUUID().slice(0, 24)}`;

/** The case must belong to the client (or be left out). */
const checkCase = async (clientId: string, caseId: string | null | undefined) => {
  if (!caseId) return null;
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { id: true, clientId: true } });
  if (!c || c.clientId !== clientId) throw badRequest('CASE_NOT_OF_CLIENT');
  return c.id;
};

export const createDraft = async (input: InvoiceInput, actorId: string | null, link: { planId?: string; installmentId?: string; orderId?: string } = {}) => {
  const body = parse(invoiceInput, input);
  await loadClient(body.clientId);
  const caseId = await checkCase(body.clientId, body.caseId);
  const currency = body.currency ?? (await getBillingEntities()).defaultCurrency;
  const { billing } = await loadBillingContext({ currency });
  return prisma.clientInvoice.create({
    data: {
      number: draftNumber(),
      clientId: body.clientId,
      caseId,
      currency,
      status: 'DRAFT',
      createdById: actorId,
      planId: link.planId ?? null,
      installmentId: link.installmentId ?? null,
      orderId: link.orderId ?? null,
      ...buildData(body, billing),
    },
  });
};

export const updateDraft = async (id: string, input: InvoiceInput) => {
  const body = parse(invoiceInput, input);
  const current = await findInvoice(id);
  if (current.status !== 'DRAFT') throw conflict('INVOICE_NOT_DRAFT');
  await loadClient(body.clientId);
  const caseId = await checkCase(body.clientId, body.caseId);
  const currency = body.currency ?? current.currency;
  const { billing } = await loadBillingContext({ currency });
  const r = await prisma.clientInvoice.updateMany({ where: { id, status: 'DRAFT' }, data: { clientId: body.clientId, caseId, currency, ...buildData(body, billing) } });
  if (!r.count) throw conflict('INVOICE_NOT_DRAFT');
  return findInvoice(id);
};

/** Fields of an issued (numbered) invoice that may still change: the due date and the note — amounts are fixed (cancel + new invoice). */
export const issuedEditInput = z
  .object({ dueDate: day.optional(), note: z.string().trim().max(2000).optional().nullable() })
  .refine((b) => b.dueDate !== undefined || b.note !== undefined, { message: 'NOTHING_TO_UPDATE' });

/**
 * Edits an issued open invoice (SENT / PARTIALLY_PAID / OVERDUE): due date and note only (the route audits before / after).
 * The status follows the new due date (OVERDUE ↔ SENT / PARTIALLY_PAID).
 */
export const updateIssued = async (id: string, input: z.input<typeof issuedEditInput>, now = new Date()) => {
  const body = parse(issuedEditInput, input);
  const current = await findInvoice(id);
  if (current.status === 'DRAFT') throw conflict('INVOICE_IS_DRAFT');
  if (!OPEN_STATUSES.includes(current.status as ClientInvoiceStatus)) throw conflict('INVOICE_NOT_OPEN');
  const dueDate = body.dueDate ? atNoon(body.dueDate) : current.dueDate;
  if (dueDate.getTime() < current.issueDate.getTime()) throw badRequest('DUE_BEFORE_ISSUE');
  const status = deriveStatus({ ...current, status: 'SENT', dueDate }, now);
  const r = await prisma.clientInvoice.updateMany({
    where: { id, status: current.status, paidCents: current.paidCents },
    data: { dueDate, status, ...(body.note !== undefined ? { note: body.note || null } : {}) },
  });
  if (!r.count) throw conflict('INVOICE_CHANGED');
  const inv = await findInvoice(id);
  await syncInstallment(inv);
  return { before: current, invoice: inv };
};

export const deleteDraft = async (id: string) => {
  const current = await findInvoice(id);
  if (current.status !== 'DRAFT') throw conflict('INVOICE_NOT_DRAFT');
  await prisma.clientInvoice.deleteMany({ where: { id, status: 'DRAFT' } });
  if (current.installmentId) await prisma.paymentInstallment.updateMany({ where: { id: current.installmentId, invoiceId: id }, data: { invoiceId: null, status: 'PENDING' } });
};

/** Gives a draft the next number of its issue year (retries when two issues race for the same number). */
const issue = async (id: string, now = new Date()) => {
  const inv = await findInvoice(id);
  if (inv.status !== 'DRAFT') return inv;
  if (!clientLines(inv.items).length) throw badRequest('INVOICE_EMPTY');
  const year = inv.issueDate.getUTCFullYear();
  // The issuing entity (by currency) picks the number range: TV-KR (German company) or TV-AZ (Baku entity).
  const base = NUMBER_PREFIX[entityForCurrency(inv.currency, await getBillingEntities())];
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      await prisma.$transaction(async (tx) => {
        const rows = await tx.clientInvoice.findMany({ where: { number: { startsWith: `${base}-${year}-` } }, select: { number: true } });
        const number = nextNumberFrom(rows.map((r) => r.number), year, base);
        const r = await tx.clientInvoice.updateMany({ where: { id, status: 'DRAFT' }, data: { number, status: 'SENT', sentAt: now } });
        if (!r.count) throw conflict('INVOICE_NOT_DRAFT');
      });
      // A back-dated invoice may already be past due.
      const issued = await findInvoice(id);
      const status = deriveStatus(issued, now);
      if (status !== issued.status) await prisma.clientInvoice.update({ where: { id }, data: { status } });
      return findInvoice(id);
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code !== 'P2002' && code !== 'P2034') throw err;
    }
  }
  throw conflict('NUMBER_CONFLICT');
};

// ─── Mail / notifications ────────────────────────────────────────────

const REF_LABEL: Record<BillingLocale, string> = { az: 'Təyinat', de: 'Verwendungszweck', en: 'Reference', ru: 'Назначение платежа' };

const bankText = (ctx: BillingContext) =>
  ctx.bank.iban ? [ctx.bank.accountHolder, `IBAN: ${ctx.bank.iban}`, ctx.bank.bic ? `BIC: ${ctx.bank.bic}` : '', ctx.bank.bank].filter(Boolean).join('\n') : '';

/** Billing context of the invoice's issuing entity (a passed context is reused when it is of the same entity). */
export const contextFor = async (inv: Pick<ClientInvoice, 'number' | 'status' | 'currency'>, ctx?: BillingContext) => {
  const entity = entityOfInvoice(inv, ctx?.entities ?? (await getBillingEntities()));
  return ctx && ctx.entity === entity ? ctx : loadBillingContext({ entity });
};

export const renderInvoicePdf = async (inv: ClientInvoice, ctx?: BillingContext, client?: ClientUser) => {
  const c = await contextFor(inv, ctx);
  const u = client ?? (await prisma.user.findUniqueOrThrow({ where: { id: inv.clientId }, select: CLIENT_SELECT }));
  return buildClientInvoicePdf({
    invoice: { ...inv, items: clientLines(inv.items) },
    client: { name: fullName(u), address: u.address, city: u.city, email: u.email, locale: asBillingLocale(u.locale) },
    seller: c.seller,
    bank: c.bank,
    billing: c.billing,
    entity: c.entity,
  });
};

export type ClientMailKind = 'sent' | 'reminder1' | 'reminder2' | 'cancelled';

/** E-mails the client (PDF attached except for cancellations get the Storno PDF too) + in-app notification. */
export const mailClient = async (inv: ClientInvoice, kind: ClientMailKind, opts: { note?: string | null; ctx?: BillingContext } = {}) => {
  const ctx = await contextFor(inv, opts.ctx);
  const u = await prisma.user.findUnique({ where: { id: inv.clientId }, select: CLIENT_SELECT });
  if (!u || !u.isActive) return { emailed: false };
  const locale = asBillingLocale(u.locale);
  const t = billingTexts[locale];
  const msg = t[kind]({
    name: u.firstName || fullName(u),
    number: inv.number,
    amount: formatMoney(inv.grossCents, inv.currency),
    open: formatMoney(Math.max(0, inv.grossCents - inv.paidCents), inv.currency),
    due: formatInvoiceDate(inv.dueDate, locale),
    days: daysPastDue(inv.dueDate),
    bank: kind === 'cancelled' ? '' : bankText(ctx),
    reference: `${REF_LABEL[locale]}: ${inv.number} ${fullName(u)}`,
    note: opts.note ?? null,
  });
  const pdf = await renderInvoicePdf(inv, ctx, u);
  void sendMail(u.email, `Triad Vision · ${msg.title}`, renderEmail(msg.title, msg.body, { label: t.cta, url: `${config.clientUrl}${PORTAL_LINK}` }), [
    { filename: pdfFileName(inv), content: pdf, contentType: 'application/pdf' },
  ]);
  await notifyUser(u.id, { type: `CLIENT_INVOICE_${kind.toUpperCase()}`, title: msg.title, body: msg.body, link: PORTAL_LINK, caseId: inv.caseId ?? undefined, email: false }).catch(() => undefined);
  return { emailed: true };
};

/** DRAFT → SENT (numbered) and the e-mail; an issued open invoice is simply re-sent. */
export const sendInvoice = async (id: string, now = new Date()) => {
  const current = await findInvoice(id);
  if (current.status === 'PAID' || current.status === 'CANCELLED') throw conflict('INVOICE_CLOSED');
  const inv = current.status === 'DRAFT' ? await issue(id, now) : current;
  if (inv.installmentId) await syncInstallment(inv);
  const { emailed } = await mailClient(inv, 'sent');
  if (current.status === 'DRAFT') await afterBillingChange(inv);
  return { invoice: inv, emailed, resent: current.status !== 'DRAFT' };
};

/** Creates, numbers and sends an invoice in one go (instalments, package orders). */
export const createAndSendInvoice = async (input: InvoiceInput, actorId: string | null, link: { planId?: string; installmentId?: string; orderId?: string } = {}) => {
  const draft = await createDraft(input, actorId, link);
  return (await sendInvoice(draft.id)).invoice;
};

// ─── Settlement ledger follows billing ───────────────────────────────

/**
 * After every change of a client invoice / payment / plan: the case's row in "Hesablaşmalar" (lib/settlement/casePayment)
 * gets fresh amounts. Records without a case count for the client's main case. Never throws.
 */
export const afterBillingChange = async (ref: { caseId?: string | null; clientId?: string | null }) => {
  try {
    const m = await import('../settlement/casePayment.js');
    const caseId = ref.caseId ?? (ref.clientId ? await m.mainCaseOf(ref.clientId) : null);
    if (caseId) await m.syncCasePaymentSettlement(caseId);
  } catch (err) {
    console.error('[billing] settlement sync failed', ref, err);
  }
};

// ─── Payments ────────────────────────────────────────────────────────

/** Receipt number: invoice number + "-Z" + the payment's position among the invoice's payments. */
export const receiptNumber = async (p: ClientPayment) => {
  if (!p.invoiceId) return `Z-${p.id.slice(-8).toUpperCase()}`;
  const inv = await prisma.clientInvoice.findUnique({ where: { id: p.invoiceId }, select: { number: true } });
  const earlier = await prisma.clientPayment.count({ where: { invoiceId: p.invoiceId, OR: [{ createdAt: { lt: p.createdAt } }, { createdAt: p.createdAt, id: { lt: p.id } }] } });
  return `${inv?.number ?? 'TV-KR'}-Z${earlier + 1}`;
};

export const renderReceiptPdf = async (p: ClientPayment, ctx?: BillingContext) => {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: p.clientId }, select: CLIENT_SELECT });
  const inv = p.invoiceId ? await prisma.clientInvoice.findUnique({ where: { id: p.invoiceId } }) : null;
  const c = inv ? await contextFor(inv, ctx) : (ctx ?? (await loadBillingContext({ currency: p.currency })));
  // Paid amount as of this payment (later payments are not on this receipt).
  const paidUpTo = p.invoiceId
    ? ((await prisma.clientPayment.aggregate({ where: { invoiceId: p.invoiceId, voidedAt: null, OR: [{ createdAt: { lt: p.createdAt } }, { id: p.id }] }, _sum: { amountCents: true } }))._sum.amountCents ?? 0)
    : p.amountCents;
  return buildReceiptPdf({
    receiptNo: await receiptNumber(p),
    payment: p,
    invoice: { number: inv?.number ?? '—', grossCents: inv?.grossCents ?? p.amountCents, paidCents: paidUpTo, issueDate: inv?.issueDate ?? p.paidAt },
    client: { name: fullName(u), address: u.address, city: u.city, email: u.email, locale: asBillingLocale(u.locale) },
    seller: c.seller,
    bank: c.bank,
    footer: c.billing.footer,
    entity: c.entity,
  });
};

/**
 * Records a (partial) payment. Optimistic update on paidCents so two payments recorded at the same moment can
 * never both pass the "not more than open" check; the status follows deriveStatus.
 */
export const recordPayment = async (invoiceId: string, input: z.input<typeof paymentInput>, actorId: string | null, now = new Date()) => {
  const body = parse(paymentInput, input);
  const paidAt = body.paidAt ? atNoon(body.paidAt) : now;
  if (paidAt.getTime() > now.getTime() + DAY) throw badRequest('PAID_IN_FUTURE');
  let payment: ClientPayment | null = null;
  let inv: ClientInvoice | null = null;
  for (let attempt = 0; attempt < 5 && !payment; attempt++) {
    const current = await findInvoice(invoiceId);
    if (!OPEN_STATUSES.includes(current.status as ClientInvoiceStatus)) throw conflict('INVOICE_NOT_OPEN');
    const open = current.grossCents - current.paidCents;
    if (body.amountCents > open) throw badRequest('AMOUNT_EXCEEDS_OPEN');
    const paidCents = current.paidCents + body.amountCents;
    const status = deriveStatus({ ...current, paidCents }, now);
    payment = await prisma.$transaction(async (tx) => {
      const r = await tx.clientInvoice.updateMany({
        where: { id: current.id, paidCents: current.paidCents, status: current.status },
        data: { paidCents, status, paidAt: status === 'PAID' ? paidAt : null },
      });
      if (!r.count) return null;
      return tx.clientPayment.create({
        data: { clientId: current.clientId, invoiceId: current.id, caseId: current.caseId, amountCents: body.amountCents, currency: current.currency, method: body.method, paidAt, reference: body.reference || null, note: body.note || null, recordedById: actorId },
      });
    });
    if (payment) inv = await findInvoice(current.id);
  }
  if (!payment || !inv) throw conflict('PAYMENT_CONFLICT');
  await syncInstallment(inv);
  await mailReceipt(payment, inv);
  await afterBillingChange(inv);
  return { payment, invoice: inv };
};

const mailReceipt = async (p: ClientPayment, inv: ClientInvoice) => {
  try {
    const u = await prisma.user.findUnique({ where: { id: p.clientId }, select: CLIENT_SELECT });
    if (!u?.isActive) return;
    const locale = asBillingLocale(u.locale);
    const t = billingTexts[locale];
    const msg = (inv.status === 'PAID' ? t.paid : t.partial)({
      name: u.firstName || fullName(u),
      number: inv.number,
      amount: formatMoney(p.amountCents, p.currency),
      open: formatMoney(Math.max(0, inv.grossCents - inv.paidCents), inv.currency),
      due: formatInvoiceDate(inv.dueDate, locale),
    });
    const pdf = await renderReceiptPdf(p);
    void sendMail(u.email, `Triad Vision · ${msg.title}`, renderEmail(msg.title, msg.body, { label: t.cta, url: `${config.clientUrl}${PORTAL_LINK}` }), [
      { filename: `Quittung-${await receiptNumber(p)}.pdf`, content: pdf, contentType: 'application/pdf' },
    ]);
    await notifyUser(u.id, { type: 'CLIENT_PAYMENT_RECEIVED', title: msg.title, body: msg.body, link: PORTAL_LINK, caseId: inv.caseId ?? undefined, email: false }).catch(() => undefined);
  } catch (err) {
    console.error('[billing] receipt mail failed', p.id, err);
  }
};

/**
 * "Ləğv et": voids a wrongly recorded payment (GoBD — the row is kept, marked voided with who / when / why; it counts
 * nowhere afterwards). The invoice and its instalment go back to open.
 */
export const voidPayment = async (paymentId: string, opts: { actorId?: string | null; reason?: string | null } = {}, now = new Date()) => {
  const p = await prisma.clientPayment.findUnique({ where: { id: paymentId } });
  if (!p) throw notFound('PAYMENT_NOT_FOUND');
  if (p.voidedAt) throw conflict('PAYMENT_VOIDED');
  const mark = { voidedAt: now, voidedById: opts.actorId ?? null, voidReason: opts.reason ?? null };
  if (!p.invoiceId) {
    const r = await prisma.clientPayment.updateMany({ where: { id: p.id, voidedAt: null }, data: mark });
    if (!r.count) throw conflict('PAYMENT_VOIDED');
    await unlinkCode95(p.id);
    await afterBillingChange(p);
    return null;
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    const inv = await findInvoice(p.invoiceId);
    if (inv.status === 'CANCELLED') throw conflict('INVOICE_CANCELLED');
    const paidCents = Math.max(0, inv.paidCents - p.amountCents);
    const status = deriveStatus({ ...inv, status: 'SENT', paidCents }, now);
    const ok = await prisma.$transaction(async (tx) => {
      const r = await tx.clientInvoice.updateMany({ where: { id: inv.id, paidCents: inv.paidCents }, data: { paidCents, status, paidAt: status === 'PAID' ? inv.paidAt : null } });
      if (!r.count) return false;
      const v = await tx.clientPayment.updateMany({ where: { id: p.id, voidedAt: null }, data: mark });
      if (!v.count) throw conflict('PAYMENT_VOIDED');
      return true;
    });
    if (ok) {
      const updated = await findInvoice(inv.id);
      await syncInstallment(updated);
      await unlinkCode95(p.id);
      await afterBillingChange(updated);
      return updated;
    }
  }
  throw conflict('PAYMENT_CONFLICT');
};

/** A voided Cod 95 payment no longer counts as its application's payment (the Cod 95 status itself is not moved). */
const unlinkCode95 = (paymentId: string) => prisma.code95Application.updateMany({ where: { paymentId }, data: { paymentId: null } }).catch(() => undefined);

export const paymentEditInput = z
  .object({
    amountCents: z.coerce.number().int().min(1).max(100_000_000).optional(),
    method: z.enum(PAYMENT_METHODS).optional(),
    paidAt: day.optional(),
    reference: z.string().trim().max(120).optional().nullable(),
    note: z.string().trim().max(500).optional().nullable(),
  })
  .refine((b) => Object.values(b).some((v) => v !== undefined), { message: 'NOTHING_TO_UPDATE' });

/**
 * "Düzəlt": corrects a recorded payment (amount, date, method, note). An invoice payment moves the invoice's paid amount
 * by the difference (never above the invoice total) — status, instalment and plan follow; a Cod 95 payment keeps its
 * application's amount in line. Returns the payment before and after (for the audit log).
 */
export const updatePayment = async (paymentId: string, input: z.input<typeof paymentEditInput>, now = new Date()) => {
  const body = parse(paymentEditInput, input);
  const p = await prisma.clientPayment.findUnique({ where: { id: paymentId } });
  if (!p) throw notFound('PAYMENT_NOT_FOUND');
  if (p.voidedAt) throw conflict('PAYMENT_VOIDED');
  const paidAt = body.paidAt ? atNoon(body.paidAt) : p.paidAt;
  if (paidAt.getTime() > now.getTime() + DAY) throw badRequest('PAID_IN_FUTURE');
  const amountCents = body.amountCents ?? p.amountCents;
  const data = {
    amountCents,
    paidAt,
    ...(body.method ? { method: body.method } : {}),
    ...(body.reference !== undefined ? { reference: body.reference || null } : {}),
    ...(body.note !== undefined ? { note: body.note || null } : {}),
  };
  let invoice: ClientInvoice | null = null;
  if (p.invoiceId && amountCents !== p.amountCents) {
    let done = false;
    for (let attempt = 0; attempt < 5 && !done; attempt++) {
      const inv = await findInvoice(p.invoiceId);
      if (inv.status === 'CANCELLED') throw conflict('INVOICE_CANCELLED');
      const paidCents = inv.paidCents - p.amountCents + amountCents;
      if (paidCents > inv.grossCents) throw badRequest('AMOUNT_EXCEEDS_OPEN');
      const status = deriveStatus({ ...inv, status: 'SENT', paidCents: Math.max(0, paidCents) }, now);
      done = await prisma.$transaction(async (tx) => {
        const r = await tx.clientInvoice.updateMany({ where: { id: inv.id, paidCents: inv.paidCents }, data: { paidCents: Math.max(0, paidCents), status, paidAt: status === 'PAID' ? (inv.paidAt ?? paidAt) : null } });
        if (!r.count) return false;
        await tx.clientPayment.update({ where: { id: p.id }, data });
        return true;
      });
    }
    if (!done) throw conflict('PAYMENT_CONFLICT');
    invoice = await findInvoice(p.invoiceId);
    await syncInstallment(invoice);
  } else {
    await prisma.clientPayment.update({ where: { id: p.id }, data });
    if (p.invoiceId) {
      invoice = await findInvoice(p.invoiceId);
      // The invoice's paid date follows the corrected date of its (last) payment.
      if (invoice.status === 'PAID' && body.paidAt) invoice = await prisma.clientInvoice.update({ where: { id: invoice.id }, data: { paidAt } });
    }
  }
  if (amountCents !== p.amountCents) await prisma.code95Application.updateMany({ where: { paymentId: p.id }, data: { amountCents } }).catch(() => undefined);
  const after = await prisma.clientPayment.findUniqueOrThrow({ where: { id: p.id } });
  await afterBillingChange(p);
  return { before: p, payment: after, invoice };
};

// ─── Cancellation ────────────────────────────────────────────────────

export const cancelInvoice = async (id: string, reason: string | null) => {
  const current = await findInvoice(id);
  if (current.status === 'DRAFT') throw conflict('INVOICE_IS_DRAFT');
  if (current.status === 'CANCELLED') throw conflict('INVOICE_CANCELLED');
  if (current.paidCents > 0) throw conflict('INVOICE_HAS_PAYMENTS');
  const storno = `Stornorechnung: Rechnung ${current.number} wurde am ${formatInvoiceDate(new Date())} storniert.${reason ? ` Grund: ${reason}` : ''}`;
  const note = [current.note, storno].filter(Boolean).join('\n\n').slice(0, 4000);
  const r = await prisma.clientInvoice.updateMany({ where: { id, status: { in: OPEN_STATUSES }, paidCents: 0 }, data: { status: 'CANCELLED', note } });
  if (!r.count) throw conflict('INVOICE_NOT_OPEN');
  const inv = await findInvoice(id);
  // The instalment can be invoiced again (staff: "invoice now").
  if (inv.installmentId) await prisma.paymentInstallment.updateMany({ where: { id: inv.installmentId, invoiceId: inv.id }, data: { invoiceId: null, status: 'PENDING' } });
  await mailClient(inv, 'cancelled', { note: reason });
  await afterBillingChange(inv);
  return inv;
};

// ─── Instalment status follows its invoice ───────────────────────────

const INSTALLMENT_OF: Partial<Record<ClientInvoiceStatus, string>> = { SENT: 'INVOICED', PARTIALLY_PAID: 'INVOICED', OVERDUE: 'OVERDUE', PAID: 'PAID' };

export const syncInstallment = async (inv: Pick<ClientInvoice, 'id' | 'status' | 'installmentId' | 'planId'>) => {
  if (!inv.installmentId) return;
  const status = INSTALLMENT_OF[inv.status as ClientInvoiceStatus];
  if (status) await prisma.paymentInstallment.updateMany({ where: { id: inv.installmentId, invoiceId: inv.id }, data: { status } });
  if (inv.planId) await refreshPlanStatus(inv.planId);
};

/** A plan is COMPLETED once every (not cancelled) instalment is paid; back to ACTIVE when a payment is voided. */
export const refreshPlanStatus = async (planId: string) => {
  const plan = await prisma.paymentPlan.findUnique({ where: { id: planId } });
  if (!plan || plan.status === 'CANCELLED') return plan;
  const items = await prisma.paymentInstallment.findMany({ where: { planId, status: { not: 'CANCELLED' } }, select: { status: true } });
  const done = items.length > 0 && items.every((i) => i.status === 'PAID');
  const status = done ? 'COMPLETED' : 'ACTIVE';
  if (status !== plan.status) await prisma.paymentPlan.update({ where: { id: planId }, data: { status } });
  return { ...plan, status };
};

// ─── Overviews ───────────────────────────────────────────────────────

/**
 * Totals per currency — amounts of different currencies are never added up. `byCurrency` lists every currency;
 * the flat fields are those of the main currency (most issued invoices; EUR when there are none) together with
 * `currency`, so a single-currency client keeps the simple view.
 */
export const totalsOf = (invoices: Pick<ClientInvoice, 'status' | 'grossCents' | 'paidCents' | 'currency'>[]) => {
  const live = invoices.filter((i) => i.status !== 'DRAFT' && i.status !== 'CANCELLED');
  const groups = groupByCurrency(live, (i) => i.currency, (i) => ({
    invoicedCents: i.grossCents,
    paidCents: i.paidCents,
    openCents: openCents(i),
    overdueCents: i.status === 'OVERDUE' ? openCents(i) : 0,
    overdueCount: i.status === 'OVERDUE' ? 1 : 0,
  }));
  const main = [...groups].sort((a, b) => b.count - a.count)[0];
  return {
    currency: main?.currency ?? 'EUR',
    invoicedCents: main?.invoicedCents ?? 0,
    paidCents: main?.paidCents ?? 0,
    openCents: main?.openCents ?? 0,
    overdueCents: main?.overdueCents ?? 0,
    overdueCount: live.filter((i) => i.status === 'OVERDUE').length,
    draftCount: invoices.filter((i) => i.status === 'DRAFT').length,
    byCurrency: groups.map(({ count: _c, ...t }) => t),
  };
};

const plansWithItems = async (where: Prisma.PaymentPlanWhereInput) => {
  const plans = await prisma.paymentPlan.findMany({ where, orderBy: { createdAt: 'desc' } });
  const items = plans.length ? await prisma.paymentInstallment.findMany({ where: { planId: { in: plans.map((p) => p.id) } }, orderBy: [{ planId: 'asc' }, { seq: 'asc' }] }) : [];
  return plans.map((p) => ({ ...p, installments: items.filter((i) => i.planId === p.id) }));
};

/** Staff lists: a voided payment carries the name of who voided it ("Ləğv edilib · səbəb · kim · tarix"). */
export const withVoidedBy = async <T extends { voidedById: string | null }>(payments: T[]) => {
  const ids = [...new Set(payments.map((p) => p.voidedById).filter((x): x is string => !!x))];
  const users = ids.length ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, firstName: true, lastName: true, email: true } }) : [];
  const names = new Map(users.map((u) => [u.id, fullName(u) || u.email]));
  return payments.map((p) => ({ ...p, voidedByName: p.voidedById ? (names.get(p.voidedById) ?? null) : null }));
};

/** Staff: everything billing of one case (and the client's invoices without a case). */
export const caseBilling = async (caseId: string) => {
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { id: true, number: true, clientId: true } });
  if (!c) throw notFound('CASE_NOT_FOUND');
  const where: Prisma.ClientInvoiceWhereInput = { clientId: c.clientId, OR: [{ caseId: c.id }, { caseId: null }] };
  const [invoices, payments, plans, client] = await Promise.all([
    prisma.clientInvoice.findMany({ where, orderBy: [{ issueDate: 'desc' }, { createdAt: 'desc' }] }),
    prisma.clientPayment.findMany({ where: { clientId: c.clientId, OR: [{ caseId: c.id }, { caseId: null }] }, orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }] }),
    plansWithItems({ clientId: c.clientId, OR: [{ caseId: c.id }, { caseId: null }] }),
    loadClient(c.clientId),
  ]);
  const numbers = new Map(invoices.map((i) => [i.id, i.number]));
  return {
    case: { id: c.id, number: c.number },
    client: { id: client.id, name: fullName(client), email: client.email, locale: client.locale },
    invoices: invoices.map((i) => invoiceView(i)),
    payments: (await withVoidedBy(payments)).map((p) => ({ ...p, invoiceNumber: p.invoiceId ? (numbers.get(p.invoiceId) ?? null) : null })),
    plans,
    totals: totalsOf(invoices),
  };
};

/**
 * Client portal: issued invoices, payments, plans, balance and how to pay. With `caseId` (one of the client's own
 * cases — the family switcher's person) only that case's billing: its invoices / payments / plans, plus the ones
 * without a case when it is the main application (they belong to the account holder). Totals follow the filter.
 */
export const clientBilling = async (clientId: string, opts: { caseId?: string | null } = {}) => {
  // Same shape for invoices, payments and plans (all have a nullable caseId).
  let scope: { caseId?: string; OR?: { caseId: string | null }[] } = {};
  let scopedCase: { id: string; parentCaseId: string | null } | null = null;
  if (opts.caseId) {
    scopedCase = await prisma.case.findFirst({ where: { id: opts.caseId, clientId }, select: { id: true, parentCaseId: true } });
    if (!scopedCase) throw notFound('CASE_NOT_FOUND');
    scope = scopedCase.parentCaseId ? { caseId: scopedCase.id } : { OR: [{ caseId: scopedCase.id }, { caseId: null }] };
  }
  const [invoices, payments, plans, ctx] = await Promise.all([
    prisma.clientInvoice.findMany({ where: { clientId, status: { not: 'DRAFT' }, ...scope }, orderBy: [{ issueDate: 'desc' }, { createdAt: 'desc' }] }),
    prisma.clientPayment.findMany({ where: { clientId, voidedAt: null, ...scope }, orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }] }),
    plansWithItems({ clientId, status: { not: 'CANCELLED' }, ...scope }),
    loadBillingContext(),
  ]);
  const numbers = new Map(invoices.map((i) => [i.id, i.number]));
  return {
    invoices: invoices.map((i) => invoiceView(i)),
    payments: payments.map(({ recordedById: _r, note: _n, voidedAt: _va, voidedById: _vb, voidReason: _vr, ...p }) => ({ ...p, invoiceNumber: p.invoiceId ? (numbers.get(p.invoiceId) ?? null) : null })),
    plans: plans.map((p) => ({ id: p.id, title: p.title, totalCents: p.totalCents, currency: p.currency, status: p.status, caseId: p.caseId, installments: p.installments })),
    totals: totalsOf(invoices),
    bank: ctx.bank.iban ? ctx.bank : null,
    seller: { name: ctx.seller.name },
    caseId: scopedCase?.id ?? null,
  };
};

/** Open invoices of a client for the portal's next-step card (oldest due first). */
export const openInvoicesOf = (clientId: string) =>
  prisma.clientInvoice.findMany({ where: { clientId, status: { in: OPEN_STATUSES } }, orderBy: { dueDate: 'asc' }, select: { id: true, number: true, grossCents: true, paidCents: true, dueDate: true, status: true }, take: 20 });

// ─── Admin list / CSV ────────────────────────────────────────────────

export const listQuery = z.object({
  status: z.enum(['DRAFT', 'SENT', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED']).optional(),
  overdue: z.enum(['1', 'true']).optional(),
  clientId: z.string().max(40).optional(),
  caseId: z.string().max(40).optional(),
  from: day.optional(),
  to: day.optional(),
  q: z.string().trim().max(80).optional(),
  currency: currencySchema.optional(),
});

const listWhere = async (q: z.infer<typeof listQuery>): Promise<Prisma.ClientInvoiceWhereInput> => {
  const and: Prisma.ClientInvoiceWhereInput[] = [];
  if (q.status) and.push({ status: q.status });
  if (q.currency) and.push({ currency: q.currency });
  if (q.overdue) and.push({ status: 'OVERDUE' });
  if (q.clientId) and.push({ clientId: q.clientId });
  if (q.caseId) and.push({ caseId: q.caseId });
  if (q.from || q.to) and.push({ issueDate: { ...(q.from ? { gte: new Date(`${q.from}T00:00:00Z`) } : {}), ...(q.to ? { lte: new Date(`${q.to}T23:59:59Z`) } : {}) } });
  if (q.q) {
    const words = q.q.split(/\s+/).filter(Boolean).slice(0, 3);
    const users = await prisma.user.findMany({
      where: { role: 'CLIENT', AND: words.map((w) => ({ OR: [{ firstName: { contains: w } }, { lastName: { contains: w } }, { email: { contains: w } }] })) },
      select: { id: true },
      take: 500,
    });
    and.push({ OR: [{ number: { contains: q.q } }, ...(users.length ? [{ clientId: { in: users.map((u) => u.id) } }] : [])] });
  }
  return { AND: and };
};

const LIST_ORDER: Prisma.ClientInvoiceOrderByWithRelationInput[] = [{ issueDate: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }];

/** Rows of the admin list with client name / e-mail and case number. */
const listRows = async (invoices: ClientInvoice[]) => {
  const [clients, cases] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: [...new Set(invoices.map((i) => i.clientId))] } }, select: { id: true, firstName: true, lastName: true, email: true } }),
    prisma.case.findMany({ where: { id: { in: [...new Set(invoices.map((i) => i.caseId).filter((x): x is string => !!x))] } }, select: { id: true, number: true } }),
  ]);
  const cMap = new Map(clients.map((c) => [c.id, c]));
  const caseMap = new Map(cases.map((c) => [c.id, c.number]));
  const rows = invoices.map((i) => {
    const c = cMap.get(i.clientId);
    return invoiceView(i, { clientName: c ? fullName(c) : '—', clientEmail: c?.email ?? '', caseNumber: i.caseId ? (caseMap.get(i.caseId) ?? null) : null });
  });
  return rows;
};

/** Every matching invoice, newest first (CSV export; `take` caps it). */
export const listInvoices = async (q: z.infer<typeof listQuery>, take = 500) => {
  const invoices = await prisma.clientInvoice.findMany({ where: await listWhere(q), orderBy: LIST_ORDER, take });
  return { invoices: await listRows(invoices), totals: { ...totalsOf(invoices), count: invoices.length } };
};

/**
 * One page of the admin list. The tiles (totals) cover every matching invoice, not just the page:
 * they are computed from the four amount / status columns of all matches.
 */
export const listInvoicesPage = async (q: z.infer<typeof listQuery>, page: number, pageSize: number) => {
  const where = await listWhere(q);
  const [invoices, total, amounts] = await Promise.all([
    prisma.clientInvoice.findMany({ where, orderBy: LIST_ORDER, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.clientInvoice.count({ where }),
    prisma.clientInvoice.findMany({ where, select: { status: true, grossCents: true, paidCents: true, currency: true } }),
  ]);
  return {
    invoices: await listRows(invoices),
    totals: { ...totalsOf(amounts), count: total },
    total,
    page,
    pageSize,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
};

const csvCell = (v: string | number) => {
  const s = csvSafe(String(v)); // client names / e-mails are user input: no spreadsheet formulas
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const euro = (c: number) => (c / 100).toFixed(2).replace('.', ',');

/** Semicolon CSV with BOM and German decimals (opens directly in Excel / DATEV-style tools). */
export const invoicesCsv = (rows: Awaited<ReturnType<typeof listInvoices>>['invoices']) => {
  const head = ['Rechnungsnummer', 'Rechnungsdatum', 'Fällig', 'Kunde', 'E-Mail', 'Fall', 'Netto', 'USt-Satz', 'USt', 'Durchlaufende Posten', 'Brutto', 'Bezahlt', 'Offen', 'Status', 'Währung'];
  const lines = rows.map((r) =>
    [r.number ?? 'ENTWURF', todayIso(r.issueDate), todayIso(r.dueDate), r.clientName ?? '', r.clientEmail ?? '', r.caseNumber ?? '', euro(r.taxableCents), r.vatRate, euro(r.vatCents), euro(r.passThroughCents), euro(r.grossCents), euro(r.paidCents), euro(r.openCents), r.status, r.currency]
      .map(csvCell)
      .join(';'),
  );
  return `﻿${[head.join(';'), ...lines].join('\r\n')}\r\n`;
};

// ─── Job: overdue + reminders + escalation ───────────────────────────

const claim = async (key: string) => {
  try {
    await prisma.reminderLog.create({ data: { key } });
    return true;
  } catch (err) {
    if ((err as { code?: string }).code === 'P2002') return false;
    throw err;
  }
};

/**
 * Hourly: open invoices past their due day become OVERDUE; the client gets the first reminder `reminder1Days`
 * after the due day (default 3), the second after `reminder2Days` (default 10); after that the assigned case
 * manager (or the admins) get a team task once. Idempotent (ReminderLog keys + reminderCount).
 */
export const runClientInvoiceReminders = async (now = new Date()) => {
  const result = { markedOverdue: 0, reminders: 0, escalated: 0 };
  const due = await prisma.clientInvoice.findMany({ where: { status: { in: ['SENT', 'PARTIALLY_PAID'] }, dueDate: { lt: now } }, select: { id: true, dueDate: true, status: true } });
  for (const inv of due) {
    if (!isPastDue(inv.dueDate, now)) continue;
    const r = await prisma.clientInvoice.updateMany({ where: { id: inv.id, status: inv.status }, data: { status: 'OVERDUE' } });
    if (r.count) {
      result.markedOverdue++;
      await syncInstallment(await findInvoice(inv.id));
    }
  }
  const overdue = await prisma.clientInvoice.findMany({ where: { status: 'OVERDUE', reminderCount: { lt: 3 } } });
  if (!overdue.length) return result;
  const ctx = await loadBillingContext();
  const s = ctx.billing;
  for (const inv of overdue) {
    const days = daysPastDue(inv.dueDate, now);
    if (inv.reminderCount === 0 && days >= s.reminder1Days && (await claim(`client-invoice-reminder-1:${inv.id}`))) {
      await prisma.clientInvoice.update({ where: { id: inv.id }, data: { reminderCount: 1, remindedAt: now } });
      await mailClient(inv, 'reminder1', { ctx });
      result.reminders++;
    } else if (inv.reminderCount === 1 && days >= s.reminder2Days && (await claim(`client-invoice-reminder-2:${inv.id}`))) {
      await prisma.clientInvoice.update({ where: { id: inv.id }, data: { reminderCount: 2, remindedAt: now } });
      await mailClient(inv, 'reminder2', { ctx });
      result.reminders++;
    } else if (inv.reminderCount === 2 && days >= s.reminder2Days + 1 && (await claim(`client-invoice-escalate:${inv.id}`))) {
      await prisma.clientInvoice.update({ where: { id: inv.id }, data: { reminderCount: 3 } });
      await escalate(inv, days);
      result.escalated++;
    }
  }
  return result;
};

const escalate = async (inv: ClientInvoice, days: number) => {
  const u = await prisma.user.findUnique({ where: { id: inv.clientId }, select: { firstName: true, lastName: true } });
  const kase = inv.caseId ? await prisma.case.findUnique({ where: { id: inv.caseId }, select: { assignedStaffId: true } }) : null;
  const admins = await prisma.user.findMany({ where: { role: { in: ['ADMIN', 'SUPER_ADMIN'] }, isActive: true }, select: { id: true }, take: 3, orderBy: { createdAt: 'asc' } });
  const assignees = kase?.assignedStaffId ? [kase.assignedStaffId] : admins.map((a) => a.id);
  const msg = staffBillingTexts.escalation({ number: inv.number, name: u ? fullName(u) : '—', open: formatMoney(inv.grossCents - inv.paidCents, inv.currency), days });
  try {
    await createAutomationTask({ title: msg.title, description: msg.body, assigneeIds: assignees, dueAt: new Date(Date.now() + 2 * DAY), priority: 'HIGH', caseId: inv.caseId });
  } catch (err) {
    console.error('[billing] escalation task failed', inv.id, err);
  }
  await notifyStaff(msg.title, msg.body, { caseId: inv.caseId ?? undefined, link: inv.caseId ? `/admin/cases/${inv.caseId}?tab=finance` : '/admin/client-invoices', type: 'CLIENT_INVOICE_ESCALATION' });
};

