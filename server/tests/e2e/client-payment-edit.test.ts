import { describe, expect, it } from 'vitest';
import { asClient, asStaff, asSuperAdmin, type Agent } from '../helpers/api';
import { prisma } from '../helpers/db';
import { expectStatus } from '../helpers/workflow';
import { createCase } from '../../src/lib/caseFlow.js';
import { syncAllCaseSettlements } from '../../src/lib/settlement/casePayment.js';

/**
 * Finance (owner QA): recorded payments can be corrected ("Düzəlt") and voided with a reason (finance:edit, audited);
 * the invoice, instalment and "Hesablaşmalar" follow. "Yeni hesab-faktura" knows the payment plans of the case dialog.
 * Client money (invoices, payments, plans) is mirrored into the settlement ledger automatically.
 */

const today = () => new Date().toISOString().slice(0, 10);

const setup = async () => {
  const sup = await asSuperAdmin();
  const staff = await asStaff();
  const client = await asClient({ firstName: 'Kamran', lastName: 'Həsənov', locale: 'az' });
  const kase = await createCase(client.user.id, { profession: 'LKW sürücüsü', visaType: 'WORK', quiet: true });
  return { sup, staff, client, kase };
};

const body = (clientId: string, caseId: string | null, cents = 200000, over: Record<string, unknown> = {}) => ({
  clientId,
  caseId,
  issueDate: today(),
  currency: 'AZN',
  items: [{ description: 'Xidmət haqqı', quantity: 1, unitPriceCents: cents, category: 'SERVICE_FEE' }],
  ...over,
});

/** Issued + paid invoice (one payment of `paid` cents). */
const paidInvoice = async (agent: Agent, clientId: string, caseId: string | null, paid?: number) => {
  const draft = expectStatus(await agent.post('/api/admin/client-billing/invoices').send(body(clientId, caseId)), 201).body.invoice;
  const inv = expectStatus(await agent.post(`/api/admin/client-billing/invoices/${draft.id}/send`), 200).body.invoice;
  const r = expectStatus(await agent.post(`/api/admin/client-billing/invoices/${inv.id}/payments`).send({ amountCents: paid ?? inv.grossCents, method: 'CASH' }), 201).body;
  return { invoice: r.invoice as { id: string; grossCents: number; status: string; number: string }, payment: r.payment as { id: string; amountCents: number } };
};

describe('payment correction and void', () => {
  it('"Düzəlt" moves the invoice paid amount / status, is audited and updates Hesablaşmalar', async () => {
    const { staff, client, kase } = await setup();
    const { invoice, payment } = await paidInvoice(staff.agent, client.user.id, kase.id);
    expect(invoice.status).toBe('PAID');

    const r = expectStatus(await staff.agent.patch(`/api/admin/client-billing/payments/${payment.id}`).send({ amountCents: invoice.grossCents - 50000, method: 'CARD', note: 'səhv məbləğ' }), 200).body;
    expect(r.payment).toMatchObject({ amountCents: invoice.grossCents - 50000, method: 'CARD', note: 'səhv məbləğ' });
    expect(r.invoice).toMatchObject({ paidCents: invoice.grossCents - 50000, status: 'PARTIALLY_PAID' });
    const log = await prisma.auditLog.findFirst({ where: { action: 'CLIENT_PAYMENT_EDIT', target: payment.id } });
    expect(log).toBeTruthy();

    // never more than the invoice total
    expectStatus(await staff.agent.patch(`/api/admin/client-billing/payments/${payment.id}`).send({ amountCents: invoice.grossCents + 1 }), 400);
    // the ledger row follows the corrected amount
    const row = await prisma.settlementEntry.findFirstOrThrow({ where: { caseId: kase.id } });
    expect(row).toMatchObject({ amountCents: invoice.grossCents, paidCents: invoice.grossCents - 50000 });
  });

  it('void needs a reason, reopens the invoice, keeps the row marked voided (GoBD) and in the audit log', async () => {
    const { staff, client, kase } = await setup();
    const { invoice, payment } = await paidInvoice(staff.agent, client.user.id, kase.id);
    expectStatus(await staff.agent.post(`/api/admin/client-billing/payments/${payment.id}/void`).send({}), 400);
    const r = expectStatus(await staff.agent.post(`/api/admin/client-billing/payments/${payment.id}/void`).send({ reason: 'İkinci dəfə qeyd olunub' }), 200).body;
    expect(r.invoice).toMatchObject({ id: invoice.id, paidCents: 0, status: 'SENT' });
    // GoBD: the row is kept, marked voided (who / when / why) — never hard-deleted
    const kept = await prisma.clientPayment.findUniqueOrThrow({ where: { id: payment.id } });
    expect(kept).toMatchObject({ voidedById: staff.user.id, voidReason: 'İkinci dəfə qeyd olunub', amountCents: payment.amountCents });
    expect(kept.voidedAt).toBeTruthy();
    // shown in the staff case billing (struck through), hidden from the client portal; no receipt for the client
    const staffView = expectStatus(await staff.agent.get(`/api/admin/client-billing/cases/${kase.id}`), 200).body;
    expect(staffView.payments.find((p: { id: string }) => p.id === payment.id)).toMatchObject({ voidReason: 'İkinci dəfə qeyd olunub', voidedByName: expect.any(String) });
    // voiding twice and editing a voided payment are refused
    expectStatus(await staff.agent.post(`/api/admin/client-billing/payments/${payment.id}/void`).send({ reason: 'yenə' }), 409);
    expectStatus(await staff.agent.patch(`/api/admin/client-billing/payments/${payment.id}`).send({ note: 'x' }), 409);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'CLIENT_PAYMENT_VOID', target: payment.id } });
    expect(log.details).toMatchObject({ reason: 'İkinci dəfə qeyd olunub', payment: { amountCents: payment.amountCents } });
    expect(await prisma.settlementEntry.findFirstOrThrow({ where: { caseId: kase.id } })).toMatchObject({ paidCents: 0 });
  });

  it('only staff with finance:edit may correct or void (403 NO_PERMISSION otherwise)', async () => {
    const { sup, staff, client, kase } = await setup();
    const { payment } = await paidInvoice(sup.agent, client.user.id, kase.id);
    expectStatus(await sup.agent.put(`/api/admin/access/staff/users/${staff.user.id}`).send({ overrides: [{ area: 'finance', action: 'edit', effect: 'deny' }] }), 200);
    const edit = await staff.agent.patch(`/api/admin/client-billing/payments/${payment.id}`).send({ note: 'x' });
    expect(edit.status).toBe(403);
    expect(edit.body).toMatchObject({ error: 'NO_PERMISSION', area: 'finance', action: 'edit' });
    const del = await staff.agent.post(`/api/admin/client-billing/payments/${payment.id}/void`).send({ reason: 'səhv' });
    expect(del.status).toBe(403);
    expect(await prisma.clientPayment.findUnique({ where: { id: payment.id } })).toBeTruthy();
    // clients never
    expect((await client.agent.patch(`/api/admin/client-billing/payments/${payment.id}`).send({ note: 'x' })).status).toBe(403);
  });
});

describe('"Yeni hesab-faktura" with a payment plan', () => {
  it('HALF + paid: plan with a paid "now" invoice and a pending after-visa instalment; Hesablaşmalar shows it', async () => {
    const { staff, client, kase } = await setup();
    // the after-visa part follows the case status: a case is required
    expectStatus(await staff.agent.post('/api/admin/client-billing/invoices').send({ ...body(client.user.id, null), plan: 'HALF' }), 400);
    const r = expectStatus(await staff.agent.post('/api/admin/client-billing/invoices').send({ ...body(client.user.id, kase.id), plan: 'HALF', method: 'BANK', markPaid: true }), 201).body;
    expect(r.planId).toBeTruthy();
    expect(r.invoice).toMatchObject({ status: 'PAID' });
    const items = await prisma.paymentInstallment.findMany({ where: { planId: r.planId }, orderBy: { seq: 'asc' } });
    expect(items.map((i) => [i.trigger, i.status])).toEqual([
      ['DATE', 'PAID'],
      ['CASE_STATUS:APPROVED', 'PENDING'],
    ]);
    const pay = await prisma.clientPayment.findFirstOrThrow({ where: { invoiceId: r.invoice.id } });
    expect(pay.method).toBe('BANK');
    const row = await prisma.settlementEntry.findFirstOrThrow({ where: { caseId: kase.id } });
    expect(row).toMatchObject({ paidCents: pay.amountCents, payAfterVisa: true, currency: 'AZN' });
    expect(row.amountCents).toBe(items.reduce((n, i) => n + i.amountCents, 0));
  });

  it('NOW + paid issues and pays the invoice; without plan the old draft behaviour stays', async () => {
    const { staff, client, kase } = await setup();
    const draft = expectStatus(await staff.agent.post('/api/admin/client-billing/invoices').send(body(client.user.id, kase.id)), 201).body;
    expect(draft.invoice.status).toBe('DRAFT');
    const paid = expectStatus(await staff.agent.post('/api/admin/client-billing/invoices').send({ ...body(client.user.id, kase.id), plan: 'NOW', method: 'CARD', markPaid: true }), 201).body;
    expect(paid.invoice).toMatchObject({ status: 'PAID', paidCents: paid.invoice.grossCents });
    expect(paid.planId).toBeNull();
  });

  it('an issued invoice: due date + note editable (audited), amounts not; drafts stay on PUT', async () => {
    const { staff, client, kase } = await setup();
    const draft = expectStatus(await staff.agent.post('/api/admin/client-billing/invoices').send(body(client.user.id, kase.id)), 201).body.invoice;
    expectStatus(await staff.agent.patch(`/api/admin/client-billing/invoices/${draft.id}`).send({ note: 'x' }), 409);
    const inv = expectStatus(await staff.agent.post(`/api/admin/client-billing/invoices/${draft.id}/send`), 200).body.invoice;
    const due = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const r = expectStatus(await staff.agent.patch(`/api/admin/client-billing/invoices/${inv.id}`).send({ dueDate: due, note: 'Yeni qeyd', grossCents: 1 }), 200).body.invoice;
    expect(r).toMatchObject({ note: 'Yeni qeyd', grossCents: inv.grossCents, status: 'SENT' });
    expect(r.dueDate.slice(0, 10)).toBe(due);
    expect(await prisma.auditLog.findFirst({ where: { action: 'CLIENT_INVOICE_EDIT', target: inv.id } })).toBeTruthy();
  });
});

describe('Hesablaşmalar follow client billing (one source of truth)', () => {
  it('a row appears after "Ödəniş alındı" on the case', async () => {
    const { staff, client, kase } = await setup();
    await prisma.case.update({ where: { id: kase.id }, data: { status: 'CONTRACT_SIGNED' } });
    expect(await prisma.settlementEntry.count({ where: { caseId: kase.id } })).toBe(0);
    expectStatus(await staff.agent.post(`/api/admin/cases/${kase.id}/payment`).send({ amountCents: 200000, currency: 'AZN', plan: 'NOW' }), 201);
    expect(await prisma.settlementEntry.findFirstOrThrow({ where: { caseId: kase.id } })).toMatchObject({ amountCents: 200000, paidCents: 200000, currency: 'AZN' });
    expect(client.user.id).toBeTruthy();
  });

  it('a row appears after paying an invoice (also one without a case: it counts for the main case)', async () => {
    const { staff, client, kase } = await setup();
    const { invoice } = await paidInvoice(staff.agent, client.user.id, null);
    const row = await prisma.settlementEntry.findFirstOrThrow({ where: { caseId: kase.id } });
    // The ledger records what the client pays: the invoice gross (net + VAT).
    expect(row).toMatchObject({ amountCents: invoice.grossCents, paidCents: invoice.grossCents, clientName: 'Kamran Həsənov' });
  });

  it('"Sinxronlaşdır" (POST) backfills existing billing data idempotently; GET never writes', async () => {
    const { staff, client, kase } = await setup();
    await paidInvoice(staff.agent, client.user.id, kase.id);
    await prisma.settlementEntry.deleteMany({ where: { caseId: kase.id } }); // data from before the sync existed
    expectStatus(await staff.agent.get('/api/admin/settlements'), 200);
    expect(await prisma.settlementEntry.count({ where: { caseId: kase.id } })).toBe(0);
    const out = expectStatus(await staff.agent.post('/api/admin/settlements/sync-billing'), 200).body;
    expect(out.created).toBeGreaterThanOrEqual(1);
    await syncAllCaseSettlements();
    expect(await prisma.settlementEntry.count({ where: { caseId: kase.id } })).toBe(1);
  });
});
