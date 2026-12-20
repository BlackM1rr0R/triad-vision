import { describe, expect, it } from 'vitest';
import { anon, asAdmin, asClient, sessionAgent } from '../helpers/api';
import { prisma } from '../helpers/db';
import { createUser } from '../helpers/factories';
import { createCaseVia, expectStatus } from '../helpers/workflow';

/** A German partner firm (ReferralPartner.isReferrer = false) with a portal login. */
const asFirm = async (name: string) => {
  const u = await createUser({ role: 'AGENT', firstName: 'Jens', lastName: 'Becker', locale: 'de' });
  const partner = await prisma.referralPartner.create({ data: { name, userId: u.user.id, isReferrer: false } });
  return { ...u, partner, agent: sessionAgent(u.token) };
};

/** Next week, 10:00 German time, as the form sends it. */
const slot = (daysAhead: number, time = '10:00') => ({ day: new Date(Date.now() + daysAhead * 86400000).toISOString().slice(0, 10), time });

const proposedCase = async (admin: Awaited<ReturnType<typeof asAdmin>>, firmId: string, firstName = 'Aysel') => {
  const client = await asClient({ firstName, lastName: 'Məmmədova' });
  await prisma.user.update({ where: { id: client.user.id }, data: { passportNumber: 'C01234567', phone: '+994501234567' } });
  const c = await createCaseVia(client.agent);
  expectStatus(await admin.agent.post(`/api/admin/partner-candidates/cases/${c.id}/propose`).send({ partnerId: firmId }), 201);
  return { client, case: c };
};

describe('partner-firm portal: candidates', () => {
  it('a firm sees only its own candidates, anonymised; another firm gets 404', async () => {
    const admin = await asAdmin();
    const firm = await asFirm('Pflege GmbH');
    const other = await asFirm('Bau AG');
    const mine = await proposedCase(admin, firm.partner.id);
    const theirs = await proposedCase(admin, other.partner.id, 'Kamran');

    expect((await anon().get('/api/partner/candidates')).status).toBe(401);
    const list = expectStatus(await firm.agent.get('/api/partner/candidates'), 200).body.items;
    expect(list.map((x: { caseId: string }) => x.caseId)).toEqual([mine.case.id]);
    expect(list[0].name).toBe('Aysel M.');

    const detail = expectStatus(await firm.agent.get(`/api/partner/candidates/${mine.case.id}`), 200).body.candidate;
    const raw = JSON.stringify(detail);
    expect(raw).not.toContain('C01234567');
    expect(raw).not.toContain('+994501234567');
    expect(raw).not.toContain(mine.client.user.email);
    expect(detail.visa).toBeNull();

    for (const path of ['', '/cv.pdf', '/video']) expect((await firm.agent.get(`/api/partner/candidates/${theirs.case.id}${path}`)).status).toBe(404);
    expect((await firm.agent.post(`/api/partner/candidates/${theirs.case.id}/decision`).send({ decision: 'ACCEPTED' })).status).toBe(404);
    expect((await firm.agent.post(`/api/partner/candidates/${theirs.case.id}/interviews`).send({ mode: 'VIDEO', meetingUrl: 'https://meet.example.com/x', slots: [slot(7)] })).status).toBe(404);

    // Withdrawn proposals disappear for the firm.
    expectStatus(await admin.agent.post(`/api/admin/partner-candidates/cases/${mine.case.id}/status`).send({ partnerId: firm.partner.id, status: 'WITHDRAWN', reason: 'Vakansiya bağlandı' }), 200);
    expect((await firm.agent.get(`/api/partner/candidates/${mine.case.id}`)).status).toBe(404);
  });

  it('referrers cannot use the firm area', async () => {
    const u = await createUser({ role: 'AGENT' });
    await prisma.referralPartner.create({ data: { name: 'Ref Bakı', userId: u.user.id, isReferrer: true } });
    const res = await sessionAgent(u.token).get('/api/partner/candidates');
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('PARTNER_FIRMS_ONLY');
  });

  it('decisions need a reason to reject, are final for the firm and audited; staff may override', async () => {
    const admin = await asAdmin();
    const firm = await asFirm('Logistik KG');
    const { case: c } = await proposedCase(admin, firm.partner.id);

    expect((await firm.agent.post(`/api/partner/candidates/${c.id}/decision`).send({ decision: 'REJECTED' })).body.error).toBe('REASON_REQUIRED');
    expectStatus(await firm.agent.post(`/api/partner/candidates/${c.id}/decision`).send({ decision: 'SHORTLISTED' }), 200);
    expectStatus(await firm.agent.post(`/api/partner/candidates/${c.id}/decision`).send({ decision: 'ACCEPTED' }), 200);
    expect((await firm.agent.post(`/api/partner/candidates/${c.id}/decision`).send({ decision: 'REJECTED', reason: 'Zu spät' })).body.error).toBe('DECISION_FINAL');

    const logs = await prisma.auditLog.findMany({ where: { action: 'PARTNER_FIRM_DECISION', target: `case:${c.id}` } });
    expect(logs).toHaveLength(2);

    // Accepted: full name and the visa timeline.
    const detail = expectStatus(await firm.agent.get(`/api/partner/candidates/${c.id}`), 200).body.candidate;
    expect(detail.name).toBe('Aysel Məmmədova');
    expect(detail.visa).not.toBeNull();

    // Staff see the decision on the case and may override it (audited).
    const onCase = expectStatus(await admin.agent.get(`/api/admin/partner-candidates/cases/${c.id}`), 200).body;
    expect(onCase.links[0]).toMatchObject({ partnerId: firm.partner.id, status: 'ACCEPTED', decidedByKind: 'PARTNER' });
    expectStatus(await admin.agent.post(`/api/admin/partner-candidates/cases/${c.id}/status`).send({ partnerId: firm.partner.id, status: 'REJECTED', reason: 'Namizəd imtina etdi' }), 200);
    expect(await prisma.auditLog.count({ where: { action: 'PARTNER_FIRM_DECISION_OVERRIDDEN', target: `case:${c.id}` } })).toBe(1);
  });
});

describe('partner-firm portal: interview slots', () => {
  it('the firm proposes slots, the candidate picks one (only an offered one, once)', async () => {
    const admin = await asAdmin();
    const firm = await asFirm('Hotel Sonne');
    const { client, case: c } = await proposedCase(admin, firm.partner.id);

    const bad = await firm.agent.post(`/api/partner/candidates/${c.id}/interviews`).send({ mode: 'VIDEO', meetingUrl: 'javascript:alert(1)', slots: [slot(7)] });
    expect(bad.body.error).toBe('MEETING_URL_INVALID');
    const created = expectStatus(
      await firm.agent.post(`/api/partner/candidates/${c.id}/interviews`).send({ mode: 'VIDEO', meetingUrl: 'https://meet.example.com/abc', minutes: 45, slots: [slot(7), slot(8, '14:30')] }),
      201,
    ).body.interview;
    expect(created.slots).toHaveLength(2);
    expect((await firm.agent.post(`/api/partner/candidates/${c.id}/interviews`).send({ mode: 'VIDEO', meetingUrl: 'https://meet.example.com/abc', slots: [slot(9)] })).status).toBe(409);

    // The candidate sees the proposal without the firm's name and without the link before booking.
    const mine = expectStatus(await client.agent.get('/api/account/partner-interviews'), 200).body.items;
    expect(mine).toHaveLength(1);
    expect(JSON.stringify(mine)).not.toContain('Hotel Sonne');
    expect(mine[0].meetingUrl).toBeNull();

    // Another client cannot pick it; a time that was not offered is refused.
    const stranger = await asClient();
    expect((await stranger.agent.post(`/api/account/partner-interviews/${created.id}/pick`).send({ startsAt: created.slots[0] })).status).toBe(404);
    expect((await client.agent.post(`/api/account/partner-interviews/${created.id}/pick`).send({ startsAt: new Date(Date.now() + 86400000 * 3).toISOString() })).body.error).toBe('SLOT_NOT_OFFERED');

    const picked = expectStatus(await client.agent.post(`/api/account/partner-interviews/${created.id}/pick`).send({ startsAt: created.slots[1] }), 200).body.interview;
    expect(picked).toMatchObject({ status: 'BOOKED', startsAt: created.slots[1] });
    expect((await client.agent.post(`/api/account/partner-interviews/${created.id}/pick`).send({ startsAt: created.slots[0] })).body.error).toBe('INTERVIEW_NOT_OPEN');
    expect(await prisma.auditLog.count({ where: { action: 'PARTNER_INTERVIEW_PICKED', target: `case:${c.id}` } })).toBe(1);

    // Staff "Müsahibələr" list shows it.
    const all = expectStatus(await admin.agent.get('/api/admin/partner-candidates/interviews?status=BOOKED'), 200).body.items;
    expect(all.some((i: { id: string }) => i.id === created.id)).toBe(true);
  });
});
