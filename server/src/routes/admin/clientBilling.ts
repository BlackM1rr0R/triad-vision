import { Router, type Request } from 'express';
import { z } from 'zod';
import { prisma } from '../../db.js';
import { notFound, parse } from '../../lib/http.js';
import { audit } from '../../lib/audit.js';
import { pageShape } from '../../lib/paging.js';
import { requireMinRole } from '../../middleware/auth.js';
import {
  cancelInvoice,
  caseBilling,
  createDraft,
  deleteDraft,
  findInvoice,
  invoiceView,
  invoicesCsv,
  listInvoices,
  listQuery,
  listInvoicesPage,
  pdfFileName,
  receiptNumber,
  recordPayment,
  renderInvoicePdf,
  renderReceiptPdf,
  sendInvoice,
  todayIso,
  updateDraft,
  updateIssued,
  updatePayment,
  voidPayment,
  withVoidedBy,
} from '../../lib/billing/service.js';
import { assertCaseInScope } from '../../lib/access/api.js';
import { clientBillingSchema, effectiveVatRate, loadBillingContext, saveClientBillingSettings } from '../../lib/billing/settings.js';
import { CURRENCIES } from '../../lib/billing/currency.js';
import { entityForCurrency } from '../../lib/billing/entities.js';
import {
  PLAN_TEMPLATES,
  addInstallment,
  cancelPlan,
  createInvoiceWithPlan,
  createPlan,
  deleteInstallment,
  invoiceInstallment,
  planWithItems,
  updateInstallment,
  updatePlan,
} from '../../lib/billing/plans.js';

/**
 * Client billing for staff — mounted at /api/admin/client-billing (STAFF+). Case-level work (invoices, payments,
 * plans of a case) is open to every staff member; the cross-client list, the CSV export, the settings, voiding
 * a payment (DELETE, kept as voided) and cancelling a plan are ADMIN+. Correcting ("Düzəlt", PATCH /payments/:id) and voiding with a
 * reason (POST /payments/:id/void) a recorded payment need finance:edit (route map: client-billing = finance; the guard
 * checks it) and the payment's case in the staff member's case scope; both are audited with the values before / after.
 */
export const adminClientBillingRouter = Router();

const admin = requireMinRole('ADMIN');
const id = (req: Request) => String(req.params.id);
const sendPdf = (res: import('express').Response, pdf: Buffer, name: string, inline: boolean) => {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${name}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(pdf);
};

// ─── Settings ────────────────────────────────────────────────────────

/** Settings + the document currencies (default currency, entity per currency) for the invoice / plan editors. */
const settingsView = async () => {
  const ctx = await loadBillingContext();
  return {
    settings: ctx.billing,
    seller: ctx.seller,
    legalMissing: ctx.legalMissing,
    bank: ctx.bank,
    templates: PLAN_TEMPLATES,
    currencies: CURRENCIES,
    defaultCurrency: ctx.entities.defaultCurrency,
    entityByCurrency: Object.fromEntries(CURRENCIES.map((c) => [c, entityForCurrency(c, ctx.entities)])),
    /** VAT rate a new invoice gets per currency (the issuing entity's VAT mode / rate). */
    vatRateByCurrency: Object.fromEntries(
      await Promise.all(CURRENCIES.map(async (c) => [c, effectiveVatRate((await loadBillingContext({ currency: c })).billing)] as const)),
    ),
  };
};

adminClientBillingRouter.get('/settings', async (_req, res) => {
  res.json(await settingsView());
});

adminClientBillingRouter.put('/settings', admin, async (req, res) => {
  const value = parse(clientBillingSchema, req.body?.settings ?? req.body ?? {});
  await saveClientBillingSettings(value);
  await audit(req, 'CLIENT_BILLING_SETTINGS', 'clientBilling');
  res.json(await settingsView());
});

// ─── Lists ───────────────────────────────────────────────────────────

adminClientBillingRouter.get('/invoices', admin, async (req, res) => {
  const { page, pageSize, ...filters } = parse(listQuery.extend(pageShape(50)), req.query);
  res.json(await listInvoicesPage(filters, page, pageSize));
});

adminClientBillingRouter.get('/invoices.csv', admin, async (req, res) => {
  const { invoices } = await listInvoices(parse(listQuery, req.query), 10_000);
  await audit(req, 'CLIENT_INVOICES_EXPORT', undefined, { count: invoices.length });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="Kundenrechnungen-${todayIso()}.csv"`);
  res.send(invoicesCsv(invoices));
});

/** Clients for the "new invoice" picker (name / e-mail search). */
adminClientBillingRouter.get('/clients', async (req, res) => {
  const { q } = parse(z.object({ q: z.string().trim().max(80).default('') }), req.query);
  const words = q.split(/\s+/).filter(Boolean).slice(0, 3);
  const clients = await prisma.user.findMany({
    where: { role: 'CLIENT', AND: words.map((w) => ({ OR: [{ firstName: { contains: w } }, { lastName: { contains: w } }, { email: { contains: w } }] })) },
    select: { id: true, firstName: true, lastName: true, email: true, cases: { select: { id: true, number: true, status: true }, orderBy: { createdAt: 'desc' }, take: 5 } },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });
  res.json({ clients });
});

/** Everything billing of one case: invoices, payments, plans, balance. */
adminClientBillingRouter.get('/cases/:id', async (req, res) => {
  res.json(await caseBilling(id(req)));
});

// ─── Invoices ────────────────────────────────────────────────────────

// "Yeni hesab-faktura": a draft as before; with { plan, method, markPaid } the plan / payment of the dialog (lib/billing/plans).
adminClientBillingRouter.post('/invoices', async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  if (!body.plan && !body.markPaid) {
    const inv = await createDraft(body as Parameters<typeof createDraft>[0], req.user!.id);
    await audit(req, 'CLIENT_INVOICE_CREATE', inv.id, { clientId: inv.clientId, grossCents: inv.grossCents });
    res.status(201).json({ invoice: invoiceView(inv), planId: null });
    return;
  }
  const r = await createInvoiceWithPlan(body as Parameters<typeof createInvoiceWithPlan>[0], req.user!.id);
  await audit(req, 'CLIENT_INVOICE_CREATE', r.invoice?.id ?? r.planId ?? undefined, {
    clientId: r.invoice?.clientId ?? (typeof body.clientId === 'string' ? body.clientId : null),
    grossCents: r.invoice?.grossCents ?? null,
    plan: typeof body.plan === 'string' ? body.plan : 'NOW',
    planId: r.planId,
    markPaid: !!body.markPaid,
    method: typeof body.method === 'string' ? body.method : null,
    paidCents: r.paidCents,
  });
  res.status(201).json({ invoice: r.invoice ? invoiceView(r.invoice) : null, planId: r.planId, paidCents: r.paidCents });
});

// The invoice with its payments (the admin list's "Ödənişlər": correct / delete a payment).
adminClientBillingRouter.get('/invoices/:id', async (req, res) => {
  const inv = await findInvoice(id(req));
  const payments = await prisma.clientPayment.findMany({ where: { invoiceId: inv.id }, orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }] });
  res.json({ invoice: invoiceView(inv), payments: (await withVoidedBy(payments)).map((p) => ({ ...p, invoiceNumber: inv.number })) });
});

adminClientBillingRouter.put('/invoices/:id', async (req, res) => {
  const inv = await updateDraft(id(req), req.body ?? {});
  await audit(req, 'CLIENT_INVOICE_UPDATE', inv.id);
  res.json({ invoice: invoiceView(inv) });
});

// An issued open invoice: due date and note only (amounts are fixed: cancel and issue a new one). Audited before / after.
adminClientBillingRouter.patch('/invoices/:id', async (req, res) => {
  const r = await updateIssued(id(req), req.body ?? {});
  await audit(req, 'CLIENT_INVOICE_EDIT', r.invoice.id, {
    number: r.invoice.number,
    before: { dueDate: r.before.dueDate.toISOString(), note: r.before.note },
    after: { dueDate: r.invoice.dueDate.toISOString(), note: r.invoice.note },
  });
  res.json({ invoice: invoiceView(r.invoice) });
});

adminClientBillingRouter.delete('/invoices/:id', async (req, res) => {
  await deleteDraft(id(req));
  await audit(req, 'CLIENT_INVOICE_DELETE', id(req));
  res.json({ ok: true });
});

adminClientBillingRouter.get('/invoices/:id/pdf', async (req, res) => {
  const inv = await findInvoice(id(req));
  sendPdf(res, await renderInvoicePdf(inv), pdfFileName(inv), req.query.inline === '1');
});

adminClientBillingRouter.post('/invoices/:id/send', async (req, res) => {
  const r = await sendInvoice(id(req));
  await audit(req, r.resent ? 'CLIENT_INVOICE_RESEND' : 'CLIENT_INVOICE_SEND', r.invoice.id, { number: r.invoice.number, emailed: r.emailed });
  res.json({ invoice: invoiceView(r.invoice), emailed: r.emailed });
});

adminClientBillingRouter.post('/invoices/:id/cancel', async (req, res) => {
  const { reason } = parse(z.object({ reason: z.string().trim().max(1000).optional() }), req.body ?? {});
  const inv = await cancelInvoice(id(req), reason ?? null);
  await audit(req, 'CLIENT_INVOICE_CANCEL', inv.id, { number: inv.number, reason: reason ?? null });
  res.json({ invoice: invoiceView(inv) });
});

// ─── Payments ────────────────────────────────────────────────────────

adminClientBillingRouter.post('/invoices/:id/payments', async (req, res) => {
  const r = await recordPayment(id(req), req.body ?? {}, req.user!.id);
  await audit(req, 'CLIENT_PAYMENT_RECORD', r.payment.id, { invoiceId: r.invoice.id, amountCents: r.payment.amountCents, method: r.payment.method });
  res.status(201).json({ payment: r.payment, invoice: invoiceView(r.invoice) });
});

adminClientBillingRouter.get('/payments/:id/receipt', async (req, res) => {
  const p = await prisma.clientPayment.findUnique({ where: { id: id(req) } });
  if (!p) throw notFound('PAYMENT_NOT_FOUND');
  sendPdf(res, await renderReceiptPdf(p), `Quittung-${await receiptNumber(p)}.pdf`, req.query.inline === '1');
});

const paymentSnapshot = (p: { amountCents: number; currency: string; method: string; paidAt: Date; note: string | null; reference: string | null; invoiceId: string | null; caseId: string | null }) => ({
  amountCents: p.amountCents,
  currency: p.currency,
  method: p.method,
  paidAt: p.paidAt.toISOString(),
  note: p.note,
  reference: p.reference,
  invoiceId: p.invoiceId,
  caseId: p.caseId,
});

/** The payment (404) — its case must be in the staff member's case scope. */
const scopedPayment = async (req: Request) => {
  const p = await prisma.clientPayment.findUnique({ where: { id: id(req) } });
  if (!p) throw notFound('PAYMENT_NOT_FOUND');
  if (p.caseId) await assertCaseInScope(req.user!, p.caseId);
  return p;
};

adminClientBillingRouter.delete('/payments/:id', admin, async (req, res) => {
  const p = await scopedPayment(req);
  const inv = await voidPayment(p.id, { actorId: req.user!.id });
  await audit(req, 'CLIENT_PAYMENT_VOID', p.id, { invoiceId: inv?.id ?? null, payment: paymentSnapshot(p) });
  res.json({ invoice: inv ? invoiceView(inv) : null });
});

// "Düzəlt": amount / date / method / note of a recorded payment (finance:edit); invoice, instalment, plan and Hesablaşmalar follow.
adminClientBillingRouter.patch('/payments/:id', async (req, res) => {
  await scopedPayment(req);
  const r = await updatePayment(id(req), req.body ?? {});
  await audit(req, 'CLIENT_PAYMENT_EDIT', r.payment.id, { before: paymentSnapshot(r.before), after: paymentSnapshot(r.payment) });
  res.json({ payment: r.payment, invoice: r.invoice ? invoiceView(r.invoice) : null });
});

// "Ləğv et": a wrongly recorded payment is voided with a reason (finance:edit). GoBD: the row stays, marked voided
// (who / when / why) and counted nowhere; the audit keeps the full payment.
adminClientBillingRouter.post('/payments/:id/void', async (req, res) => {
  const { reason } = parse(z.object({ reason: z.string().trim().min(3).max(500) }), req.body ?? {});
  const p = await scopedPayment(req);
  const inv = await voidPayment(p.id, { actorId: req.user!.id, reason });
  await audit(req, 'CLIENT_PAYMENT_VOID', p.id, { invoiceId: inv?.id ?? null, reason, payment: paymentSnapshot(p) });
  res.json({ invoice: inv ? invoiceView(inv) : null });
});

// ─── Plans ───────────────────────────────────────────────────────────

adminClientBillingRouter.get('/plan-templates', (_req, res) => {
  res.json({ templates: PLAN_TEMPLATES });
});

adminClientBillingRouter.post('/plans', async (req, res) => {
  const { plan, invoiced } = await createPlan(req.body ?? {}, req.user!.id);
  await audit(req, 'PAYMENT_PLAN_CREATE', plan.id, { clientId: plan.clientId, totalCents: plan.totalCents, invoiced: invoiced.length });
  res.status(201).json({ plan: await planWithItems(plan.id), invoiced });
});

adminClientBillingRouter.patch('/plans/:id', async (req, res) => {
  const body = parse(z.object({ title: z.string().trim().min(2).max(200).optional() }), req.body ?? {});
  await updatePlan(id(req), body);
  res.json({ plan: await planWithItems(id(req)) });
});

adminClientBillingRouter.post('/plans/:id/cancel', admin, async (req, res) => {
  await cancelPlan(id(req));
  await audit(req, 'PAYMENT_PLAN_CANCEL', id(req));
  res.json({ plan: await planWithItems(id(req)) });
});

adminClientBillingRouter.post('/plans/:id/installments', async (req, res) => {
  const i = await addInstallment(id(req), req.body ?? {});
  await audit(req, 'PAYMENT_INSTALLMENT_ADD', i.id, { planId: i.planId });
  res.status(201).json({ plan: await planWithItems(id(req)) });
});

adminClientBillingRouter.put('/installments/:id', async (req, res) => {
  const i = await updateInstallment(id(req), req.body ?? {});
  await audit(req, 'PAYMENT_INSTALLMENT_UPDATE', i.id);
  res.json({ plan: await planWithItems(i.planId) });
});

adminClientBillingRouter.delete('/installments/:id', async (req, res) => {
  const i = await prisma.paymentInstallment.findUnique({ where: { id: id(req) }, select: { planId: true } });
  if (!i) throw notFound('INSTALLMENT_NOT_FOUND');
  await deleteInstallment(id(req));
  await audit(req, 'PAYMENT_INSTALLMENT_DELETE', id(req));
  res.json({ plan: await planWithItems(i.planId) });
});

/** Invoice a pending instalment now (e.g. after its earlier invoice was cancelled). */
adminClientBillingRouter.post('/installments/:id/invoice', async (req, res) => {
  const i = await prisma.paymentInstallment.findUnique({ where: { id: id(req) } });
  if (!i) throw notFound('INSTALLMENT_NOT_FOUND');
  const inv = await invoiceInstallment(i.id, req.user!.id);
  if (!inv) {
    res.status(409).json({ error: 'INSTALLMENT_NOT_PENDING' });
    return;
  }
  await audit(req, 'PAYMENT_INSTALLMENT_INVOICE', i.id, { invoiceId: inv.id });
  res.status(201).json({ invoice: invoiceView(inv), plan: await planWithItems(i.planId) });
});
