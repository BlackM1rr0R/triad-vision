import { describe, expect, it } from 'vitest';
import { asAdmin, asClient } from '../helpers/api';
import { prisma } from '../helpers/db';
import { act, clientCase, driveCaseTo, expectStatus, markMainContractSent, reviewAll } from '../helpers/workflow';

/**
 * Embassy appointment in the embassy's own time zone (lib/caseAppointment/tz) and "Görüşü ləğv et" without a new
 * upload request (owner QA).
 */

const toEmbassyReview = async (client: Awaited<ReturnType<typeof asClient>>, admin: Awaited<ReturnType<typeof asAdmin>>) => {
  const c = await driveCaseTo('EMBASSY_REVIEW', { client: client.agent, admin: admin.agent });
  await reviewAll(admin.agent, c.id, 'EMBASSY');
  await markMainContractSent(c.id);
  return c;
};

const nextYear = new Date().getUTCFullYear() + 1;

describe('embassy appointment time zone', () => {
  it('16:00 entered for the embassy in Baku is 16:00 Baku time for everyone (stored with Asia/Baku)', async () => {
    const client = await asClient();
    const admin = await asAdmin();
    const c = await toEmbassyReview(client, admin);
    expectStatus(await act(admin.agent, c.id, { action: 'SCHEDULE_APPOINTMENT', at: `${nextYear}-03-10T16:00`, tz: 'Asia/Baku', place: 'Almaniya səfirliyi, Bakı' }), 200);
    const row = await prisma.case.findUniqueOrThrow({ where: { id: c.id } });
    expect(row.appointmentAt?.toISOString()).toBe(`${nextYear}-03-10T12:00:00.000Z`);
    expect(row.appointmentTz).toBe('Asia/Baku');
    const n = await prisma.notification.findFirstOrThrow({ where: { userId: client.user.id, type: 'APPOINTMENT_SCHEDULED' }, orderBy: { createdAt: 'desc' } });
    expect(n.body).toContain('16:00');
    expect(n.body).toContain('Bakı vaxtı');
    expect((await clientCase(client.agent, c.id)).appointmentTz).toBe('Asia/Baku');
  });

  it('without a zone the place decides (Tbilisi); free text falls back to Baku', async () => {
    const client = await asClient();
    const admin = await asAdmin();
    const c = await toEmbassyReview(client, admin);
    expectStatus(await act(admin.agent, c.id, { action: 'SCHEDULE_APPOINTMENT', at: `${nextYear}-03-10T10:00`, place: 'Deutsche Botschaft Tiflis' }), 200);
    expect((await prisma.case.findUniqueOrThrow({ where: { id: c.id } })).appointmentTz).toBe('Asia/Tbilisi');
    expectStatus(await act(admin.agent, c.id, { action: 'SCHEDULE_APPOINTMENT', at: `${nextYear}-03-11T10:00`, place: 'Ofis binası' }), 200);
    expect((await prisma.case.findUniqueOrThrow({ where: { id: c.id } })).appointmentTz).toBe('Asia/Baku');
  });
});

describe('"Görüşü ləğv et": no new upload request', () => {
  it('documents stay accepted; the client is told a new appointment will be set; staff record a new one', async () => {
    const client = await asClient();
    const admin = await asAdmin();
    const c = await toEmbassyReview(client, admin);
    expectStatus(await act(admin.agent, c.id, { action: 'SCHEDULE_APPOINTMENT', at: `${nextYear}-03-10T16:00`, tz: 'Asia/Baku', place: 'Almaniya səfirliyi, Bakı' }), 200);
    const accepted = await prisma.document.count({ where: { caseId: c.id, stage: 'EMBASSY', status: 'ACCEPTED' } });

    expectStatus(await act(admin.agent, c.id, { action: 'CANCEL_APPOINTMENT', note: 'Səfirlik vaxtı dəyişdi' }), 200);
    const row = await prisma.case.findUniqueOrThrow({ where: { id: c.id } });
    expect(row).toMatchObject({ status: 'EMBASSY_REVIEW', appointmentAt: null, appointmentTz: null });
    expect(await prisma.document.count({ where: { caseId: c.id, stage: 'EMBASSY', status: 'ACCEPTED' } })).toBe(accepted);

    const next = expectStatus(await client.agent.get('/api/account/next-step'), 200).body;
    expect(next.statusLine).toMatchObject({ stage: 'NEW_APPOINTMENT', required: false });
    const kinds = [next.primary, ...next.secondary, ...(next.more ?? [])].filter(Boolean).map((a: { kind: string }) => a.kind);
    expect(kinds).not.toContain('UPLOAD_DOCS');
    expect(kinds).not.toContain('SUBMIT_DOCS');
    expect(next.waiting?.reason).not.toBe('UPLOAD_DOCS');

    const n = await prisma.notification.findFirstOrThrow({ where: { userId: client.user.id, type: 'APPOINTMENT_CANCELLED' }, orderBy: { createdAt: 'desc' } });
    expect(n.body).toContain('yeni görüş');

    // Staff simply record the new appointment.
    expectStatus(await act(admin.agent, c.id, { action: 'SCHEDULE_APPOINTMENT', at: `${nextYear}-04-02T11:00`, tz: 'Asia/Baku', place: 'Almaniya səfirliyi, Bakı' }), 200);
    expect((await prisma.case.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('APPOINTMENT_SCHEDULED');
  });
});
