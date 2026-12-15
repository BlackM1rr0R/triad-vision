import { describe, expect, it } from 'vitest';
import { anon, asAdmin, asClient, asStaff, sessionAgent } from '../helpers/api';
import { prisma, waitFor } from '../helpers/db';
import { createUser, uniq } from '../helpers/factories';
import { createCaseVia, expectStatus } from '../helpers/workflow';
import { PNG_BUFFER } from '../helpers/files';

/**
 * "Cod 95 müraciəti" after the visa (lib/code95, routes/code95.ts): the client asks only for an APPROVED truck driver
 * case, books the office visit to pay (reason code95), staff record the payment (ClientPayment → Finance) and the
 * appointment in Lithuania, then "Tamamlandı". Other clients get 404; the referrer of the client reads the status only.
 */

const HOUR = 3600 * 1000;

const approvedCase = async (profession = 'LKW sürücüsü') => {
  const client = await asClient({ locale: 'az' });
  const c = await createCaseVia(client.agent, profession);
  await prisma.case.update({ where: { id: c.id }, data: { status: 'APPROVED' } });
  return { client, c };
};

describe('Cod 95 after the visa', () => {
  it('only an APPROVED truck driver case may ask; only the own client; other clients 404', async () => {
    const client = await asClient();
    const open = await createCaseVia(client.agent);
    expect(expectStatus(await client.agent.get(`/api/code95/cases/${open.id}`), 200).body.code95).toMatchObject({ eligible: false, visible: false, application: null });
    expect(expectStatus(await client.agent.post(`/api/code95/cases/${open.id}/request`), 409).body.error).toBe('CODE95_NOT_AVAILABLE');

    const nurse = await approvedCase('Tibb bacısı');
    expect((await nurse.client.agent.post(`/api/code95/cases/${nurse.c.id}/request`)).status).toBe(409);

    const { client: a, c } = await approvedCase();
    const other = await asClient();
    expect((await anon().get(`/api/code95/cases/${c.id}`)).status).toBe(401);
    expect((await other.agent.get(`/api/code95/cases/${c.id}`)).status).toBe(404);
    expect((await other.agent.post(`/api/code95/cases/${c.id}/request`)).status).toBe(404);

    const view = expectStatus(await a.agent.post(`/api/code95/cases/${c.id}/request`), 201).body.code95;
    expect(view).toMatchObject({ eligible: true, visible: true, application: { status: 'REQUESTED' } });
    expect((await a.agent.post(`/api/code95/cases/${c.id}/request`)).status).toBe(409);
    await waitFor(() => prisma.notification.findFirst({ where: { userId: a.user.id, type: 'CODE95_REQUESTED' } }));
    // Staff-only steps are not open to the client.
    expect((await a.agent.post(`/api/admin/cases/${c.id}/code95/payment`).send({ amountCents: 10000 })).status).toBe(403);
    // The client may withdraw before paying.
    expect(expectStatus(await a.agent.post(`/api/code95/cases/${c.id}/cancel`), 200).body.code95.application.status).toBe('CANCELLED');
  });

  it('visit → payment (Finance) → appointment in Lithuania → completed', async () => {
    await prisma.setting.upsert({
      where: { key: 'contact' },
      create: { key: 'contact', value: { phone: '+994', offices: [{ city: { az: 'Bakı' }, address: 'Nizami küç. 96' }] } },
      update: { value: { phone: '+994', offices: [{ city: { az: 'Bakı' }, address: 'Nizami küç. 96' }] } },
    });
    const staff = await asStaff();
    const { client, c } = await approvedCase();
    expectStatus(await client.agent.post(`/api/code95/cases/${c.id}/request`), 201);

    const startsAt = new Date(Math.floor((Date.now() + 30 * HOUR) / 60000) * 60000);
    expectStatus(await staff.agent.post('/api/admin/client-process/office/slots').send({ startsAt, minutes: 30, capacity: 1, officeIndex: 0 }), 201);
    const slotId = expectStatus(await client.agent.get('/api/client-process/office/slots'), 200).body.slots[0].id;
    const booked = expectStatus(await client.agent.post(`/api/code95/cases/${c.id}/visit`).send({ slotId }), 201).body;
    expect(booked.visit).toMatchObject({ reason: 'code95' });
    expect(booked.code95).toMatchObject({ application: { status: 'PAYMENT_DUE' }, visit: { location: 'Bakı · Nizami küç. 96' } });

    // Appointment before the payment: refused.
    const at = new Date(Date.now() + 10 * 24 * HOUR).toISOString();
    expect((await staff.agent.post(`/api/admin/cases/${c.id}/code95/appointment`).send({ at, place: 'Kaunas, mokymo centras' })).status).toBe(409);

    expect((await staff.agent.post(`/api/admin/cases/${c.id}/code95/payment`).send({})).status).toBe(400);
    const paid = expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/code95/payment`).send({ amountCents: 120000, currency: 'AZN', note: 'nağd' }), 201).body.code95;
    expect(paid.application).toMatchObject({ status: 'PAID', amountCents: 120000, currency: 'AZN' });
    expect(await prisma.clientPayment.findFirst({ where: { caseId: c.id, reference: 'CODE95' } })).toMatchObject({ amountCents: 120000, currency: 'AZN', method: 'CASH', clientId: client.user.id });
    expect(await prisma.booking.count({ where: { caseId: c.id, topic: 'code95', status: 'DONE' } })).toBe(1);
    expect((await staff.agent.post(`/api/admin/cases/${c.id}/code95/payment`).send({ amountCents: 1 })).status).toBe(409);
    expect(await prisma.auditLog.count({ where: { action: 'CODE95_PAYMENT_RECEIVED', target: c.id } })).toBe(1);

    // In the past: 400; then the appointment, the client sees date / place / countdown.
    expect((await staff.agent.post(`/api/admin/cases/${c.id}/code95/appointment`).send({ at: new Date(Date.now() - HOUR).toISOString(), place: 'Kaunas' })).status).toBe(400);
    expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/code95/appointment`).send({ at, place: 'Kaunas, mokymo centras' }), 200);
    const mine = expectStatus(await client.agent.get(`/api/code95/cases/${c.id}`), 200).body.code95.application;
    expect(mine).toMatchObject({ status: 'SCHEDULED', appointmentPlace: 'Kaunas, mokymo centras', daysLeft: 10, passed: false });
    await waitFor(() => prisma.notification.findFirst({ where: { userId: client.user.id, type: 'CODE95_SCHEDULED' } }));

    // Change, then not complete before the time; afterwards "Tamamlandı".
    expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/code95/appointment`).send({ at, place: 'Vilnius' }), 200);
    await waitFor(() => prisma.notification.findFirst({ where: { userId: client.user.id, type: 'CODE95_RESCHEDULED' } }));
    expect(expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/code95/complete`), 409).body.error).toBe('APPOINTMENT_NOT_PASSED');
    await prisma.code95Application.update({ where: { caseId: c.id }, data: { appointmentAt: new Date(Date.now() - HOUR) } });
    const admin = await asAdmin();
    const queue = expectStatus(await admin.agent.get('/api/admin/my-work').query({ scope: 'all', fresh: '1' }), 200).body;
    expect(queue.items.find((i: { id: string }) => i.id.startsWith('code95:') && (i as unknown as { refs: { caseId: string } }).refs.caseId === c.id)).toMatchObject({ kind: 'code95', priority: 'URGENT', note: { key: 'code95.passed' } });
    expect(expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/code95/complete`), 200).body.code95.application.status).toBe('COMPLETED');
    await waitFor(() => prisma.notification.findFirst({ where: { userId: client.user.id, type: 'CODE95_COMPLETED' } }));
  });

  it('the referrer of the client reads the status only', async () => {
    const admin = await asAdmin();
    const created = expectStatus(await admin.agent.post('/api/admin/referrers').send({ name: uniq('Ref Kamran ') }), 201).body.referrer as { id: string };
    const login = await createUser({ role: 'AGENT', firstName: 'Kamran', lastName: 'Ref', locale: 'az' });
    await prisma.referralPartner.update({ where: { id: created.id }, data: { userId: login.user.id } });
    const ref = sessionAgent(login.token);

    const { client, c } = await approvedCase();
    await prisma.user.update({ where: { id: client.user.id }, data: { ownerPartnerId: created.id, ownerPartnerAt: new Date() } });
    await prisma.case.update({ where: { id: c.id }, data: { referrerId: created.id } });
    expectStatus(await client.agent.post(`/api/code95/cases/${c.id}/request`), 201);

    const view = expectStatus(await ref.get(`/api/partner/cases/${c.id}/code95`), 200).body.code95;
    expect(view.application).toMatchObject({ status: 'REQUESTED' });
    expect(view.application.amountCents).toBeUndefined();
    // No write access: the client and staff routes refuse the referrer.
    expect((await ref.post(`/api/code95/cases/${c.id}/request`)).status).toBe(404);
    expect((await ref.post(`/api/admin/cases/${c.id}/code95/payment`).send({ amountCents: 100 })).status).toBe(403);

    // Another client's case: 404.
    const other = await approvedCase();
    expect((await ref.get(`/api/partner/cases/${other.c.id}/code95`)).status).toBe(404);
  });

  it('after the visa the client sees Cod 95 first, then ADR / Taxo kartı, only then the arrival plan', async () => {
    const staff = await asStaff();
    const { client, c } = await approvedCase();
    const kinds = async () => {
      const n = expectStatus(await client.agent.get('/api/account/next-step'), 200).body;
      return [n.primary, ...n.secondary, ...(n.more ?? [])].filter(Boolean).map((a: { kind: string }) => a.kind);
    };
    let k = await kinds();
    expect(k).toContain('CODE95');
    expect(k).toContain('TRUCK_DOCS');
    expect(k.indexOf('CODE95')).toBeLessThan(k.indexOf('TRUCK_DOCS'));
    expect(k).not.toContain('ARRIVAL_PLAN');
    expect(expectStatus(await client.agent.get(`/api/code95/cases/${c.id}`), 200).body.code95).toMatchObject({ step: 'CODE95', truckDocsOk: false });

    // ADR upload (optional) by the client; another key is refused.
    const png = PNG_BUFFER;
    expectStatus(await client.agent.post(`/api/code95/cases/${c.id}/truck-docs`).field('key', 'PASSPORT').attach('file', png, { filename: 'a.png', contentType: 'image/png' }), 400);
    const up = expectStatus(await client.agent.post(`/api/code95/cases/${c.id}/truck-docs`).field('key', 'ADR').attach('file', png, { filename: 'adr.png', contentType: 'image/png' }), 201).body.code95;
    expect(up.truckDocs.find((d: { key: string }) => d.key === 'ADR')).toMatchObject({ status: 'PENDING' });

    // Staff skip Cod 95: ADR / Taxo kartı is next; after "OK" the arrival plan opens.
    expect((await client.agent.post(`/api/admin/cases/${c.id}/code95/skip`)).status).toBe(403);
    expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/code95/skip`).send({ reason: 'Cod 95 artıq var' }), 200);
    k = await kinds();
    expect(k).not.toContain('CODE95');
    expect(k).toContain('TRUCK_DOCS');
    expect(k).not.toContain('ARRIVAL_PLAN');
    expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/code95/truck-docs/ok`), 200);
    k = await kinds();
    expect(k).not.toContain('TRUCK_DOCS');
    expect(k).toContain('ARRIVAL_PLAN');
  });

  it('non-truck approved case: the arrival plan right away', async () => {
    const { client } = await approvedCase('Tibb bacısı');
    const n = expectStatus(await client.agent.get('/api/account/next-step'), 200).body;
    const k = [n.primary, ...n.secondary, ...(n.more ?? [])].filter(Boolean).map((a: { kind: string }) => a.kind);
    expect(k).toContain('ARRIVAL_PLAN');
    expect(k).not.toContain('CODE95');
  });

  it('payment visit: staff confirm it (client sees confirmed); the Lithuanian time is read in Europe/Vilnius', async () => {
    const staff = await asStaff();
    const { client, c } = await approvedCase();
    expectStatus(await client.agent.post(`/api/code95/cases/${c.id}/request`), 201);
    const offices = [{ city: { az: 'Bakı' }, address: 'Nizami küç. 96' }];
    await prisma.setting.upsert({ where: { key: 'contact' }, create: { key: 'contact', value: { phone: '+994', offices } }, update: { value: { phone: '+994', offices } } });
    const startsAt = new Date(Math.floor((Date.now() + 50 * HOUR) / 60000) * 60000);
    expectStatus(await staff.agent.post('/api/admin/client-process/office/slots').send({ startsAt, minutes: 30, capacity: 1, officeIndex: 0 }), 201);
    const slotId = expectStatus(await client.agent.get('/api/client-process/office/slots'), 200).body.slots[0].id;
    expectStatus(await client.agent.post(`/api/code95/cases/${c.id}/visit`).send({ slotId }), 201);
    expect(expectStatus(await client.agent.get(`/api/code95/cases/${c.id}`), 200).body.code95.visit).toMatchObject({ confirmed: false });
    expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/code95/visit/confirm`), 200);
    expect(expectStatus(await client.agent.get(`/api/code95/cases/${c.id}`), 200).body.code95.visit).toMatchObject({ confirmed: true });
    await waitFor(() => prisma.notification.findFirst({ where: { userId: client.user.id, type: 'CODE95_VISITCONFIRMED' } }));

    expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/code95/payment`).send({ amountCents: 50000, currency: 'EUR' }), 201);
    const year = new Date().getUTCFullYear() + 1;
    expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/code95/appointment`).send({ at: `${year}-01-15T10:00`, tz: 'Europe/Vilnius', place: 'Kaunas — sürücü tədris mərkəzi' }), 200);
    const a = await prisma.code95Application.findUniqueOrThrow({ where: { caseId: c.id } });
    expect(a.appointmentAt?.toISOString()).toBe(`${year}-01-15T08:00:00.000Z`);
    expect(a.appointmentTz).toBe('Europe/Vilnius');
    const n = await waitFor(() => prisma.notification.findFirst({ where: { userId: client.user.id, type: 'CODE95_SCHEDULED' } }));
    expect(n!.body).toContain('10:00');
    expect(n!.body).toContain('Litva vaxtı');
  });
});
