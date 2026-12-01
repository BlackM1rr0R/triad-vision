import { describe, expect, it } from 'vitest';
import { asAdmin, asClient, asStaff } from '../helpers/api';
import { prisma, waitFor } from '../helpers/db';
import { createCaseVia, expectStatus } from '../helpers/workflow';

const DAY = 86400000;

const setOffices = () =>
  prisma.setting.upsert({
    where: { key: 'contact' },
    create: { key: 'contact', value: { offices: [{ city: { az: 'Bakı' }, address: 'Nizami küç. 96' }] } },
    update: { value: { offices: [{ city: { az: 'Bakı' }, address: 'Nizami küç. 96' }] } },
  });

describe('office visit availability', () => {
  it('staff edit only their own hours, admins anyone, clients are refused', async () => {
    const a = await asStaff();
    const b = await asStaff();
    const admin = await asAdmin();
    const client = await asClient();
    const weekly = { '1': [{ from: 600, to: 900 }] };

    expectStatus(await a.agent.put('/api/admin/availability/me').send({ weekly, slotMinutes: 30 }), 200);
    expect(expectStatus(await a.agent.get(`/api/admin/availability/${a.user.id}`), 200).body.weekly).toEqual(weekly);
    expect((await a.agent.put(`/api/admin/availability/${b.user.id}`).send({ weekly, slotMinutes: 30 })).status).toBe(403);
    expect((await a.agent.get(`/api/admin/availability/${b.user.id}`)).status).toBe(403);
    expectStatus(await admin.agent.put(`/api/admin/availability/${b.user.id}`).send({ weekly, slotMinutes: 45 }), 200);
    expect(expectStatus(await admin.agent.get(`/api/admin/availability/${b.user.id}`), 200).body.slotMinutes).toBe(45);
    expect((await client.agent.get('/api/admin/availability/me')).status).toBe(403);
    expect((await client.agent.put('/api/admin/availability/me').send({ weekly, slotMinutes: 30 })).status).toBe(403);

    // Blocks: own only, whole day or hours.
    const day = new Date(Date.now() + 2 * DAY).toISOString().slice(0, 10);
    const created = expectStatus(await a.agent.post('/api/admin/availability/me/time-off').send({ day }), 201).body.timeOff;
    expect(created).toHaveLength(1);
    expect((await a.agent.post(`/api/admin/availability/${b.user.id}/time-off`).send({ day })).status).toBe(403);
    expect((await a.agent.post('/api/admin/availability/me/time-off').send({ day, fromMin: 600 })).status).toBe(400);
    expect((await b.agent.delete(`/api/admin/availability/${a.user.id}/time-off/${created[0].id}`)).status).toBe(403);
    expectStatus(await a.agent.delete(`/api/admin/availability/me/time-off/${created[0].id}`), 200);

    // Who receives office visits: admin only.
    expect((await a.agent.get('/api/admin/availability/office-staff')).status).toBe(403);
    expectStatus(await admin.agent.put('/api/admin/availability/office-staff').send({ userIds: [b.user.id] }), 200);
    expect(expectStatus(await admin.agent.get('/api/admin/availability/office-staff'), 200).body.effective).toEqual([b.user.id]);
  });

  it('lists generated slots for the next 3 weeks, books one for the responsible staff member and hides it afterwards', async () => {
    await setOffices();
    const staff = await asStaff();
    const everyDay = Object.fromEntries(['1', '2', '3', '4', '5', '6', '7'].map((d) => [d, [{ from: 0, to: 1440 }]]));
    expectStatus(await staff.agent.put('/api/admin/availability/me').send({ weekly: everyDay, slotMinutes: 60 }), 200);
    const a = await asClient();
    const b = await asClient();
    const ca = await createCaseVia(a.agent);
    const cb = await createCaseVia(b.agent);

    const slots = expectStatus(await a.agent.get('/api/client-process/office/slots'), 200).body.slots;
    expect(slots.length).toBeGreaterThan(400); // 21 days x 24 hourly slots minus notice
    expect(slots[0].location).toBe('Bakı · Nizami küç. 96');
    expect(new Date(slots[slots.length - 1].startsAt).getTime()).toBeLessThan(Date.now() + 22 * DAY);

    const first = slots[0];
    const visit = expectStatus(await a.agent.post('/api/client-process/office/visits').send({ caseId: ca.id, slotId: first.id, reason: 'payment' }), 201).body.visit;
    expect(visit).toMatchObject({ reason: 'payment', status: 'BOOKED', location: 'Bakı · Nizami küç. 96' });
    const row = await prisma.booking.findUniqueOrThrow({ where: { id: visit.id }, include: { slot: true } });
    expect(row.slot.staffId).toBe(staff.user.id);
    expect(row.slot.kind).toBe('OFFICE');
    await waitFor(() => prisma.notification.findFirst({ where: { userId: staff.user.id, type: 'OFFICE_VISIT_NEW' } }));

    // The booked time is gone, a second client cannot book it any more.
    const after = expectStatus(await b.agent.get('/api/client-process/office/slots'), 200).body.slots;
    expect(after.some((s: { startsAt: string }) => s.startsAt === first.startsAt)).toBe(false);
    expect((await b.agent.post('/api/client-process/office/visits').send({ caseId: cb.id, slotId: first.id, reason: 'payment' })).status).toBe(409);

    // A blocked day removes its slots.
    const day = new Date(Date.now() + 3 * DAY).toISOString().slice(0, 10);
    expectStatus(await staff.agent.post('/api/admin/availability/me/time-off').send({ day }), 201);
    const blocked = expectStatus(await b.agent.get('/api/client-process/office/slots'), 200).body.slots as { startsAt: string }[];
    expect(blocked.some((s) => new Date(new Date(s.startsAt).getTime() + 4 * 3600000).toISOString().slice(0, 10) === day)).toBe(false);
  });

  it('falls back to a default schedule for the oldest admin so the list is never empty', async () => {
    await setOffices();
    await asAdmin();
    const client = await asClient();
    const slots = expectStatus(await client.agent.get('/api/client-process/office/slots'), 200).body.slots;
    expect(slots.length).toBeGreaterThan(50);
  });
});
