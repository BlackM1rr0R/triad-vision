import { describe, expect, it } from 'vitest';
import { anon, asAdmin, asClient, asStaff } from '../helpers/api';
import { prisma, waitFor } from '../helpers/db';
import { createCaseVia, expectStatus } from '../helpers/workflow';

/**
 * Payment step after the Əmək müqaviləsi (lib/casePayment): staff record "Ödəniş alındı" (POST /api/admin/cases/:id/payment),
 * the client reads the state (GET /api/client-process/payment) and can book the office visit with the reason "payment".
 * (The CONTRACT_SIGNED next-step / ball rules are exercised in case-contracts-v2.test.ts and unit/casePayment.test.ts.)
 */

const HOUR = 3600 * 1000;

describe('case payment (office)', () => {
  it('only staff record it; the client sees the state of own case only; a second record is refused', async () => {
    const staff = await asStaff();
    const a = await asClient({ locale: 'az' });
    const b = await asClient();
    const ca = await createCaseVia(a.agent);

    expect((await anon().post(`/api/admin/cases/${ca.id}/payment`).send({})).status).toBe(401);
    expect((await a.agent.post(`/api/admin/cases/${ca.id}/payment`).send({})).status).toBe(403);
    expect((await staff.agent.post('/api/admin/cases/does-not-exist/payment').send({})).status).toBe(404);

    // Own case: not paid yet, nothing due (the case is not in the payment step); another client gets 404.
    expect(expectStatus(await a.agent.get('/api/client-process/payment').query({ caseId: ca.id }), 200).body.payment).toMatchObject({ caseId: ca.id, paid: false, due: false, amountCents: null });
    expect((await b.agent.get('/api/client-process/payment').query({ caseId: ca.id })).status).toBe(404);
    expect((await anon().get('/api/client-process/payment').query({ caseId: ca.id })).status).toBe(401);

    expectStatus(await staff.agent.post(`/api/admin/cases/${ca.id}/payment`).send({ amountCents: 50000, note: 'Ofisdə nağd' }), 201);
    expect(expectStatus(await a.agent.get('/api/client-process/payment').query({ caseId: ca.id }), 200).body.payment).toMatchObject({ paid: true, due: false });
    expect(await prisma.caseEvent.count({ where: { caseId: ca.id, type: 'PAYMENT_RECEIVED' } })).toBe(1);
    expect(await prisma.clientPayment.findFirst({ where: { caseId: ca.id } })).toMatchObject({ amountCents: 50000, method: 'CASH', clientId: a.user.id });
    await waitFor(() => prisma.notification.findFirst({ where: { userId: a.user.id, type: 'CASE_PAYMENT_RECEIVED' } }));
    expect((await staff.agent.post(`/api/admin/cases/${ca.id}/payment`).send({})).status).toBe(409);
    expect(await prisma.auditLog.count({ where: { action: 'CASE_PAYMENT_RECEIVED', target: ca.id } })).toBe(1);
  });

  it('an open invoice of the case gives the amount and is paid in cash by the record', async () => {
    const staff = await asStaff();
    const client = await asClient();
    const c = await createCaseVia(client.agent);
    const now = new Date();
    const inv = await prisma.clientInvoice.create({
      data: {
        number: `TV-KR-TEST-${Math.floor(Math.random() * 1e6)}`,
        clientId: client.user.id,
        caseId: c.id,
        issueDate: now,
        dueDate: new Date(now.getTime() + 7 * 24 * HOUR),
        items: [{ description: 'Servicegebühr', quantity: 1, unitPriceCents: 100000 }],
        netCents: 100000,
        vatRate: 0,
        vatCents: 0,
        grossCents: 100000,
        status: 'SENT',
        sentAt: now,
      },
    });
    expect(expectStatus(await client.agent.get('/api/client-process/payment').query({ caseId: c.id }), 200).body.payment).toMatchObject({ paid: false, amountCents: 100000, currency: 'EUR', invoiceNumber: inv.number });

    expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/payment`).send({}), 201);
    expect(await prisma.clientInvoice.findUniqueOrThrow({ where: { id: inv.id } })).toMatchObject({ status: 'PAID', paidCents: 100000 });
    expect(await prisma.clientPayment.findFirst({ where: { invoiceId: inv.id } })).toMatchObject({ method: 'CASH', amountCents: 100000 });
    expect(expectStatus(await client.agent.get('/api/client-process/payment').query({ caseId: c.id }), 200).body.payment).toMatchObject({ paid: true, amountCents: null });
  });

  it('the payment visit: booked with the reason "payment" (shown to the client), closed when the payment is recorded', async () => {
    await prisma.setting.upsert({
      where: { key: 'contact' },
      create: { key: 'contact', value: { phone: '+994', offices: [{ city: { az: 'Bakı' }, address: 'Nizami küç. 96' }] } },
      update: { value: { phone: '+994', offices: [{ city: { az: 'Bakı' }, address: 'Nizami küç. 96' }] } },
    });
    const staff = await asStaff();
    const client = await asClient();
    const c = await createCaseVia(client.agent);
    const startsAt = new Date(Math.floor((Date.now() + 30 * HOUR) / 60000) * 60000);
    expectStatus(await staff.agent.post('/api/admin/client-process/office/slots').send({ startsAt, minutes: 30, capacity: 1, officeIndex: 0 }), 201);
    const slotId = expectStatus(await client.agent.get('/api/client-process/office/slots'), 200).body.slots[0].id;
    expectStatus(await client.agent.post('/api/client-process/office/visits').send({ caseId: c.id, slotId, reason: 'payment' }), 201);

    const view = expectStatus(await client.agent.get('/api/client-process/payment').query({ caseId: c.id }), 200).body;
    expect(view.payment.visit).toMatchObject({ location: 'Bakı · Nizami küç. 96' });
    expect(new Date(view.payment.visit.startsAt).getTime()).toBe(startsAt.getTime());
    expect(view.offices[0]).toMatchObject({ address: 'Nizami küç. 96' });

    expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/payment`).send({}), 201);
    expect(await prisma.booking.count({ where: { caseId: c.id, topic: 'payment', status: 'DONE' } })).toBe(1);
    expect(expectStatus(await client.agent.get('/api/client-process/payment').query({ caseId: c.id }), 200).body.payment.visit).toBeNull();
  });

  it('the payment visit waits for staff: "Təsdiqlə" tells the client; "Başqa vaxt təklif et" releases the time', async () => {
    await prisma.setting.upsert({
      where: { key: 'contact' },
      create: { key: 'contact', value: { phone: '+994', offices: [{ city: { az: 'Bakı' }, address: 'Nizami küç. 96' }] } },
      update: { value: { phone: '+994', offices: [{ city: { az: 'Bakı' }, address: 'Nizami küç. 96' }] } },
    });
    const staff = await asStaff();
    const client = await asClient({ locale: 'az' });
    const c = await createCaseVia(client.agent);
    const startsAt = new Date(Math.floor((Date.now() + 40 * HOUR) / 60000) * 60000);
    expectStatus(await staff.agent.post('/api/admin/client-process/office/slots').send({ startsAt, minutes: 30, capacity: 1, officeIndex: 0 }), 201);
    const book = async () => {
      const slotId = expectStatus(await client.agent.get('/api/client-process/office/slots'), 200).body.slots[0].id;
      expectStatus(await client.agent.post('/api/client-process/office/visits').send({ caseId: c.id, slotId, reason: 'payment' }), 201);
    };
    const view = async () => expectStatus(await client.agent.get('/api/client-process/payment').query({ caseId: c.id }), 200).body.payment;
    await book();
    expect((await view()).visit).toMatchObject({ confirmed: false });

    expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/payment-visit/confirm`).send({}), 200);
    expect((await view()).visit).toMatchObject({ confirmed: true });
    const n = await waitFor(() => prisma.notification.findFirst({ where: { userId: client.user.id, type: 'OFFICE_VISIT_APPROVED' } }));
    expect(n.title).toContain('Görüşünüz təsdiqləndi');

    expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/payment-visit/propose`).send({ message: 'Saat 10:00 uyğundur' }), 200);
    expect((await view()).visit).toBeNull();
    await waitFor(() => prisma.notification.findFirst({ where: { userId: client.user.id, type: 'OFFICE_VISIT_OTHER_TIME' } }));
    // Nothing booked any more: confirming is refused; the client can pick again.
    expect((await staff.agent.post(`/api/admin/cases/${c.id}/payment-visit/confirm`).send({})).status).toBe(404);
    await book();
    expect((await view()).visit).toMatchObject({ confirmed: false });
  });
});

describe('case payment: amount + plan → billing (Finance), no status change; explicit unlock', () => {
  const signedCase = async () => {
    const client = await asClient({ locale: 'az' });
    const c = await createCaseVia(client.agent);
    await prisma.case.update({ where: { id: c.id }, data: { status: 'CONTRACT_SIGNED' } });
    return { client, c };
  };
  const invoicesOf = (caseId: string) => prisma.clientInvoice.findMany({ where: { caseId }, orderBy: { createdAt: 'asc' } });

  it('"Hamısı indi": an invoice for the total, paid in cash (AZN), listed in Finance; the case stays CONTRACT_SIGNED', async () => {
    const staff = await asStaff();
    const admin = await asAdmin();
    const { c } = await signedCase();
    expect((await staff.agent.post(`/api/admin/cases/${c.id}/payment`).send({ plan: 'NOW' })).status).toBe(400); // amount required with a plan
    const out = expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/payment`).send({ amountCents: 200000, currency: 'AZN', plan: 'NOW' }), 201).body;
    expect(out).toMatchObject({ paid: true, plan: 'NOW', movedOn: false });
    expect((await prisma.case.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('CONTRACT_SIGNED');
    const plan = await prisma.paymentPlan.findFirstOrThrow({ where: { caseId: c.id } });
    expect(plan).toMatchObject({ currency: 'AZN', totalCents: 200000 });
    const inv = await invoicesOf(c.id);
    expect(inv).toHaveLength(1);
    expect(inv[0]).toMatchObject({ status: 'PAID', currency: 'AZN', grossCents: 200000, paidCents: 200000, planId: plan.id });
    expect(await prisma.clientPayment.findFirst({ where: { invoiceId: inv[0].id } })).toMatchObject({ method: 'CASH', amountCents: 200000 });
    const listed = expectStatus(await admin.agent.get('/api/admin/client-billing/invoices'), 200).body;
    expect(JSON.stringify(listed)).toContain(inv[0].number);
    expect(await prisma.auditLog.findFirst({ where: { action: 'CASE_PAYMENT_RECEIVED', target: c.id } })).toMatchObject({ details: expect.objectContaining({ plan: 'NOW', planId: plan.id }) });
  });

  it('"Yarısı indi, yarısı vizadan sonra": half invoiced + paid now, the rest an instalment due on APPROVED', async () => {
    const staff = await asStaff();
    const { c } = await signedCase();
    expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/payment`).send({ amountCents: 200000, currency: 'EUR', plan: 'HALF' }), 201);
    const plan = await prisma.paymentPlan.findFirstOrThrow({ where: { caseId: c.id } });
    const items = await prisma.paymentInstallment.findMany({ where: { planId: plan.id }, orderBy: { seq: 'asc' } });
    expect(items.map((i) => [i.trigger, i.amountCents, i.status])).toEqual([
      ['DATE', 100000, 'PAID'],
      ['CASE_STATUS:APPROVED', 100000, 'PENDING'],
    ]);
    const inv = await invoicesOf(c.id);
    expect(inv.map((i) => [i.status, i.grossCents, i.currency])).toEqual([['PAID', 100000, 'EUR']]);
    // Half paid counts as paid: "Davam et" opens the embassy documents without a force (the UNLOCK_EMBASSY_DOCS next step
    // needs a V2 Əmək müqaviləsi — covered in case-contracts-v2.test.ts; this case has none).
    expect(expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/embassy-unlock`).send({}), 201).body).toMatchObject({ movedOn: true, forced: false });
  });

  it('"Hamısı vizadan sonra": only the agreement (no invoice yet) — still counts as the payment step', async () => {
    const staff = await asStaff();
    const { client, c } = await signedCase();
    expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/payment`).send({ amountCents: 150000, plan: 'AFTER_VISA' }), 201);
    expect(await invoicesOf(c.id)).toHaveLength(0);
    const plan = await prisma.paymentPlan.findFirstOrThrow({ where: { caseId: c.id } });
    expect(plan).toMatchObject({ currency: 'AZN', totalCents: 150000 });
    expect(await prisma.paymentInstallment.findMany({ where: { planId: plan.id } })).toMatchObject([{ trigger: 'CASE_STATUS:APPROVED', status: 'PENDING', amountCents: 150000 }]);
    expect(expectStatus(await client.agent.get('/api/client-process/payment').query({ caseId: c.id }), 200).body.payment).toMatchObject({ paid: true, due: false });
    const n = await waitFor(() => prisma.notification.findFirst({ where: { userId: client.user.id, type: 'CASE_PAYMENT_RECEIVED' } }));
    expect(n.title).toBe('Ödəniş razılaşmanız qeydə alındı');
  });

  it('unlock: refused before the payment; ADMIN may force with a reason (audited); after unlocking EMBASSY_DOCUMENTS', async () => {
    const staff = await asStaff();
    const admin = await asAdmin();
    const { client, c } = await signedCase();
    expect(expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/embassy-unlock`).send({}), 409).body.error).toBe('PAYMENT_NOT_RECORDED');
    expect(expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/embassy-unlock`).send({ force: true, reason: 'Sabah ödəyəcək' }), 403).body.error).toBe('OVERRIDE_NOT_ALLOWED');
    expect(expectStatus(await admin.agent.post(`/api/admin/cases/${c.id}/embassy-unlock`).send({ force: true }), 400).body.error).toBe('REASON_REQUIRED');
    expect(expectStatus(await admin.agent.post(`/api/admin/cases/${c.id}/embassy-unlock`).send({ force: true, reason: 'Sabah ödəyəcək' }), 201).body).toMatchObject({ movedOn: true, forced: true });
    expect((await prisma.case.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('EMBASSY_DOCUMENTS');
    expect(await prisma.auditLog.findFirst({ where: { action: 'CASE_EMBASSY_UNLOCK_FORCED', target: c.id } })).toMatchObject({ details: expect.objectContaining({ forced: true, reason: 'Sabah ödəyəcək' }) });
    const n = await waitFor(() => prisma.notification.findFirst({ where: { userId: client.user.id, type: 'EMBASSY_DOCS_REQUESTED' } }));
    expect(n.title).toBe('Səfirlik sənədlərinizi yükləyin');
    // A second unlock: the case is no longer in CONTRACT_SIGNED.
    expect((await admin.agent.post(`/api/admin/cases/${c.id}/embassy-unlock`).send({})).status).toBe(409);
  });

  it('"Ödənişsiz qəbul et": ADMIN only, with a reason (audited); counts as the payment step; unlock without force', async () => {
    const staff = await asStaff();
    const admin = await asAdmin();
    const { client, c } = await signedCase();
    expect(expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/payment/waive`).send({ reason: 'Ailə endirimi' }), 403).body.error).toBe('OVERRIDE_NOT_ALLOWED');
    expect((await admin.agent.post(`/api/admin/cases/${c.id}/payment/waive`).send({})).status).toBe(400);
    expect(expectStatus(await admin.agent.post(`/api/admin/cases/${c.id}/payment/waive`).send({ reason: 'Ailə endirimi' }), 201).body).toMatchObject({ paid: true, waived: true });
    expect(await prisma.auditLog.findFirst({ where: { action: 'CASE_PAYMENT_WAIVED', target: c.id } })).toMatchObject({ details: expect.objectContaining({ reason: 'Ailə endirimi' }) });
    expect(await invoicesOf(c.id)).toHaveLength(0);
    const view = expectStatus(await client.agent.get('/api/client-process/payment').query({ caseId: c.id }), 200).body.payment;
    expect(view).toMatchObject({ paid: true, waived: true });
    await waitFor(() => prisma.notification.findFirst({ where: { userId: client.user.id, type: 'CASE_PAYMENT_WAIVED' } }));
    expect((await admin.agent.post(`/api/admin/cases/${c.id}/payment/waive`).send({ reason: 'yenə' })).status).toBe(409);
    expect(expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/embassy-unlock`).send({}), 201).body).toMatchObject({ movedOn: true, forced: false });
  });
});
