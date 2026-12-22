import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Prisma } from '@prisma/client';
import { anon, asAdmin, asClient, asStaff, asSuperAdmin, type Agent } from '../helpers/api';
import { prisma } from '../helpers/db';
import { createClient, uniq } from '../helpers/factories';
import { expectStatus } from '../helpers/workflow';
import { hashReviewToken } from '../../src/lib/reviewInvites.js';
import { runAnmeldungReminders } from '../../src/jobs/arrival.js';
import { runMissingDocsReminders } from '../../src/jobs/reminders.js';
import { invalidateAccess } from '../../src/lib/access/store';

/**
 * Client care extras: the cabinet "write your review" card (GET /api/reviews/mine), the staff view of the
 * "first 30 days in Germany" ticks (GET /api/admin/journey/cases/:id/first30, case scope), the one-time Anmeldung
 * reminder 14 days after the arrival, and the approved WhatsApp templates of reminders (/api/admin/messaging/wa-templates).
 */

const DAY = 24 * 60 * 60 * 1000;

const makeCase = (clientId: string, data: Partial<Prisma.CaseUncheckedCreateInput> = {}) =>
  prisma.case.create({ data: { number: uniq('TV-CC-'), clientId, profession: 'Truck driver', ...data } });

const review = (userId: string, caseId: string, data: Partial<Prisma.ReviewUncheckedCreateInput> = {}) =>
  prisma.review.create({ data: { userId, caseId, tokenHash: hashReviewToken(crypto.randomBytes(32).toString('base64url')), locale: 'en', ...data } });

describe('GET /api/reviews/mine (cabinet review card)', () => {
  it('needs a login', async () => {
    expect((await anon().get('/api/reviews/mine')).status).toBe(401);
  });

  it('open for an approved case with a REQUESTED invite; closed once submitted', async () => {
    const client = await asClient({ locale: 'en' });
    const c = await makeCase(client.user.id, { status: 'APPROVED', decisionAt: new Date(Date.now() - 4 * DAY) });
    expect(expectStatus(await client.agent.get('/api/reviews/mine'), 200).body).toEqual({ open: false });
    await review(client.user.id, c.id);
    expect(expectStatus(await client.agent.get('/api/reviews/mine'), 200).body).toEqual({ open: true });

    const sent = await client.agent
      .post('/api/reviews/submit')
      .send({ rating: 5, text: 'Everything went smoothly, the team helped with every document.', displayName: 'Ali M.', consentPublish: false });
    expectStatus(sent, 201);
    expect(expectStatus(await client.agent.get('/api/reviews/mine'), 200).body).toEqual({ open: false });
  });

  it('closed for an expired invite or a case that is not approved', async () => {
    const a = await asClient();
    const ca = await makeCase(a.user.id, { status: 'APPROVED' });
    await review(a.user.id, ca.id, { createdAt: new Date(Date.now() - 90 * DAY) });
    expect(expectStatus(await a.agent.get('/api/reviews/mine'), 200).body).toEqual({ open: false });

    const b = await asClient();
    const cb = await makeCase(b.user.id, { status: 'CANCELLED' });
    await review(b.user.id, cb.id);
    expect(expectStatus(await b.agent.get('/api/reviews/mine'), 200).body).toEqual({ open: false });
  });
});

const setScope = async (sup: Agent, userId: string, caseScope: 'ALL' | 'ASSIGNED' | 'TEAM') => {
  expectStatus(await sup.put(`/api/admin/access/scope/users/${userId}`).send({ caseScope }), 200);
  invalidateAccess(userId);
};

describe('first 30 days in Germany: staff view', () => {
  it('shows the client’s ticks with dates and the arrival date, read only', async () => {
    const client = await asClient();
    const c = await makeCase(client.user.id, { status: 'APPROVED' });
    await prisma.arrivalFollowUp.create({ data: { caseId: c.id, clientId: client.user.id, arrivedAt: new Date(Date.now() - 5 * DAY) } });
    expectStatus(await client.agent.put('/api/learning-progress/lifeguide/step:anmeldung').send({}), 200);

    const staff = await asStaff();
    const body = expectStatus(await staff.agent.get(`/api/admin/journey/cases/${c.id}/first30`), 200).body;
    expect(body.total).toBe(10);
    expect(body.done).toBe(1);
    expect(body.arrivedAt).toBeTruthy();
    const anm = body.rows.find((r: { key: string }) => r.key === 'anmeldung');
    expect(anm.done).toBe(true);
    expect(anm.doneAt).toBeTruthy();
    expect(body.rows.find((r: { key: string }) => r.key === 'bank').done).toBe(false);

    expect((await staff.agent.get('/api/admin/journey/cases/nonexistentcase1/first30')).status).toBe(404);
    expect((await client.agent.get(`/api/admin/journey/cases/${c.id}/first30`)).status).toBe(403);
  });

  it('respects the case scope (ASSIGNED: only own cases)', async () => {
    const sup = await asSuperAdmin();
    const admin = await asAdmin();
    const mineClient = await createClient();
    const otherClient = await createClient();
    const mine = await makeCase(mineClient.user.id, { status: 'APPROVED', assignedStaffId: admin.user.id });
    const other = await makeCase(otherClient.user.id, { status: 'APPROVED' });
    await setScope(sup.agent, admin.user.id, 'ASSIGNED');
    expectStatus(await admin.agent.get(`/api/admin/journey/cases/${mine.id}/first30`), 200);
    const res = await admin.agent.get(`/api/admin/journey/cases/${other.id}/first30`);
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('OUT_OF_SCOPE');
    // Older case views whose path is not /cases/<id> check the scope in the handler.
    for (const url of [`/api/admin/journey/onboarding/${other.id}`, `/api/admin/employer-checklist/case/${other.id}`, `/api/admin/handover-notes/case/${other.id}`]) {
      expect((await admin.agent.get(url)).status, url).toBe(403);
    }
    expectStatus(await admin.agent.get(`/api/admin/journey/onboarding/${mine.id}`), 200);
    await setScope(sup.agent, admin.user.id, 'ALL');
  });
});

describe('Anmeldung reminder 14 days after the arrival', () => {
  it('reminds once when not ticked; never when ticked or for old arrivals', async () => {
    const now = new Date();
    const { user: late } = await createClient({ locale: 'en' });
    const { user: ticked } = await createClient();
    const { user: old } = await createClient();
    const { user: fresh } = await createClient();
    for (const [u, days] of [
      [late, 15],
      [ticked, 15],
      [old, 80],
      [fresh, 5],
    ] as const) {
      const c = await makeCase(u.id, { status: 'APPROVED' });
      await prisma.arrivalFollowUp.create({ data: { caseId: c.id, clientId: u.id, arrivedAt: new Date(now.getTime() - days * DAY) } });
    }
    await prisma.learnerProgress.create({ data: { userId: ticked.id, area: 'lifeguide', itemId: 'step:anmeldung', completedAt: new Date() } });

    expect(await runAnmeldungReminders(now)).toBe(1);
    expect(await runAnmeldungReminders(now)).toBe(0);
    const notes = await prisma.notification.findMany({ where: { type: 'ANMELDUNG_REMINDER' } });
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ userId: late.id, link: '/account/life-guide', title: 'Have you done your Anmeldung?' });
  });
});

describe('approved WhatsApp templates of reminders', () => {
  const empty = { name: '', lang: '' };
  const all = (over: Record<string, { name: string; lang: string }> = {}) => ({
    MISSING_DOCS: empty,
    APPOINTMENT_EMBASSY: empty,
    GERMAN_EXAM: empty,
    BOOKING: empty,
    INTERVIEW: empty,
    ...over,
  });

  it('staff read, ADMIN+ save; invalid names are refused', async () => {
    const staff = await asStaff();
    const admin = await asAdmin();
    const got = expectStatus(await staff.agent.get('/api/admin/messaging/wa-templates'), 200).body;
    expect(got.settings.MISSING_DOCS).toEqual(empty);
    expect(got.suggested.MISSING_DOCS.name).toBe('missing_documents_reminder');
    expect((await staff.agent.put('/api/admin/messaging/wa-templates').send(all())).status).toBe(403);
    expect((await admin.agent.put('/api/admin/messaging/wa-templates').send(all({ BOOKING: { name: 'Bad Name', lang: '' } }))).status).toBe(400);
    const saved = expectStatus(await admin.agent.put('/api/admin/messaging/wa-templates').send(all({ MISSING_DOCS: { name: 'missing_documents_reminder', lang: '' } })), 200).body;
    expect(saved.settings.MISSING_DOCS).toEqual({ name: 'missing_documents_reminder', lang: '' });
  });

  const missingDocsCase = async (opts: { whatsappOptIn?: boolean } = {}) => {
    const { user } = await createClient({ locale: 'en', firstName: 'Ali', phone: '+994501234567' });
    if (opts.whatsappOptIn === false) await prisma.user.update({ where: { id: user.id }, data: { whatsappOptIn: false } });
    const c = await makeCase(user.id, { status: 'DOCUMENTS_PENDING' });
    await prisma.documentRequirement.createMany({
      data: [
        { caseId: c.id, stage: 'INITIAL', required: true, sortOrder: 0, title: { az: 'Pasport', de: 'Reisepass', en: 'Passport', ru: 'Паспорт' } },
        { caseId: c.id, stage: 'INITIAL', required: true, sortOrder: 1, title: { az: 'Foto', de: 'Foto', en: 'Photo', ru: 'Фото' } },
      ],
    });
    return { user, c };
  };

  it('missing documents: no WhatsApp without a template (as before)', async () => {
    const { user, c } = await missingDocsCase();
    await runMissingDocsReminders(new Date(c.createdAt.getTime() + 8 * DAY));
    expect(await prisma.notification.count({ where: { userId: user.id, type: 'MISSING_DOCUMENTS_REMINDER' } })).toBe(1);
    expect(await prisma.outboundMessage.count({ where: { userId: user.id } })).toBe(0);
  });

  it('missing documents: the approved template with first name, count and list; opt-out respected', async () => {
    await prisma.setting.upsert({
      where: { key: 'whatsappTemplates' },
      update: { value: { MISSING_DOCS: { name: 'missing_documents_reminder', lang: '' } } },
      create: { key: 'whatsappTemplates', value: { MISSING_DOCS: { name: 'missing_documents_reminder', lang: '' } } },
    });
    const { user, c } = await missingDocsCase();
    await runMissingDocsReminders(new Date(c.createdAt.getTime() + 8 * DAY));
    const rows = await prisma.outboundMessage.findMany({ where: { userId: user.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ channel: 'WHATSAPP', templateKey: 'MISSING_DOCUMENTS_REMINDER', caseId: c.id });
    expect(rows[0].body).toContain('[wa-template] {"name":"missing_documents_reminder","lang":"en","params":["Ali","2","Passport, Photo"]}');
    // Same throttle as the in-app reminder: a run 2 days later sends nothing.
    await runMissingDocsReminders(new Date(c.createdAt.getTime() + 10 * DAY));
    expect(await prisma.outboundMessage.count({ where: { userId: user.id } })).toBe(1);

    const out = await missingDocsCase({ whatsappOptIn: false });
    await runMissingDocsReminders(new Date(out.c.createdAt.getTime() + 8 * DAY));
    expect(await prisma.outboundMessage.count({ where: { userId: out.user.id } })).toBe(0);
  });
});
