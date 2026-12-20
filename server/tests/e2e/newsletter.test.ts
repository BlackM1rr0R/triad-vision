import { beforeEach, describe, expect, it, vi } from 'vitest';
import { anon, asAdmin, asClient, asStaff } from '../helpers/api';
import { prisma } from '../helpers/db';
import { l10n } from '../helpers/factories';
import { subscriberToken } from '../../src/lib/newsletter/logic.js';
import { newsletterTick, purgeSubscribers } from '../../src/lib/newsletter/service.js';

/**
 * Monthly newsletter (routes/newsletter.ts, routes/admin/newsletter.ts, lib/newsletter): double opt-in with honeypot,
 * consent log, cabinet checkbox, draft → approve → batched sending with List-Unsubscribe one-click, unsubscribe, purge.
 */

const mail = vi.hoisted(() => ({ sent: [] as { to: string; subject: string; html: string; headers?: Record<string, string>; category?: string }[] }));
vi.mock('../../src/lib/mailer.js', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../src/lib/mailer.js')>();
  return {
    ...orig,
    sendMailDetailed: async (msg: { to: string; subject: string; html: string; headers?: Record<string, string>; category?: string }) => {
      mail.sent.push(msg);
      return orig.sendMailDetailed(msg);
    },
  };
});

beforeEach(() => {
  mail.sent = [];
});

const DAY = 24 * 60 * 60 * 1000;

describe('newsletter subscription', () => {
  it('double opt-in: consent required, honeypot, confirmation link, consent log, one-click unsubscribe', async () => {
    await anon().post('/api/newsletter/subscribe').send({ email: 'a@test.local' }).expect(400); // no consent
    await anon().post('/api/newsletter/subscribe').send({ email: 'bot@test.local', consent: true, website: 'x' }).expect(201);
    expect(await prisma.newsletterSubscriber.count()).toBe(0);

    await anon().post('/api/newsletter/subscribe').send({ email: 'Reader@Test.local', consent: true, lng: 'de' }).expect(201);
    const s = await prisma.newsletterSubscriber.findUniqueOrThrow({ where: { email: 'reader@test.local' } });
    expect(s).toMatchObject({ locale: 'de', source: 'PUBLIC', confirmedAt: null });
    const confirm = mail.sent.find((m) => m.to === 'reader@test.local')!;
    expect(confirm.subject).toBe('Bitte bestätigen Sie Ihr Newsletter-Abonnement');
    expect(confirm.headers?.['List-Unsubscribe']).toBeUndefined(); // transactional
    const token = subscriberToken(s.id);
    expect(confirm.html).toContain(encodeURIComponent(token));
    // asking again right away sends no second mail, and never says "already subscribed"
    await anon().post('/api/newsletter/subscribe').send({ email: 'reader@test.local', consent: true }).expect(201);
    expect(mail.sent.filter((m) => m.to === 'reader@test.local')).toHaveLength(1);

    await anon().post('/api/newsletter/confirm').send({ token: `${token}x` }).expect(404);
    const ok = await anon().post('/api/newsletter/confirm').send({ token }).expect(200);
    expect(ok.body.subscriber).toMatchObject({ subscribed: true, email: 're••••@test.local' });
    const consent = await prisma.consentRecord.findFirstOrThrow({ where: { email: 'reader@test.local', type: 'NEWSLETTER' } });
    expect(consent).toMatchObject({ granted: true, source: 'NEWSLETTER_FORM' });

    // RFC 8058 one-click (form body from the mail client)
    await anon().post(`/api/newsletter/unsubscribe/${encodeURIComponent(token)}`).type('form').send('List-Unsubscribe=One-Click').expect(200);
    expect((await prisma.newsletterSubscriber.findUniqueOrThrow({ where: { id: s.id } })).unsubscribedAt).not.toBeNull();
    expect(await prisma.consentRecord.count({ where: { email: 'reader@test.local', type: 'NEWSLETTER', granted: false } })).toBe(1);
    // the old confirmation link does not subscribe again silently
    expect((await anon().post('/api/newsletter/confirm').send({ token }).expect(200)).body.subscriber.subscribed).toBe(false);

    // purge: unsubscribed rows after 30 days
    await prisma.newsletterSubscriber.update({ where: { id: s.id }, data: { unsubscribedAt: new Date(Date.now() - 31 * DAY) } });
    expect(await purgeSubscribers()).toBe(1);
  });

  it('cabinet checkbox: clients only, account address, no opt-in mail', async () => {
    const staff = await asStaff();
    await staff.agent.get('/api/newsletter/mine').expect(403);
    const c = await asClient({ locale: 'ru' });
    expect((await c.agent.get('/api/newsletter/mine').expect(200)).body.subscribed).toBe(false);
    expect((await c.agent.put('/api/newsletter/mine').send({ subscribed: true }).expect(200)).body).toMatchObject({ subscribed: true, locale: 'ru' });
    expect(mail.sent).toHaveLength(0);
    expect(await prisma.consentRecord.count({ where: { userId: c.user.id, type: 'NEWSLETTER', granted: true, source: 'PORTAL' } })).toBe(1);
    expect((await c.agent.put('/api/newsletter/mine').send({ subscribed: false }).expect(200)).body.subscribed).toBe(false);
  });
});

describe('newsletter issues', () => {
  it('admin drafts, edits, previews, approves; the job sends in batches with unsubscribe headers', async () => {
    const staff = await asStaff();
    await staff.agent.get('/api/admin/newsletter').expect(403); // ADMIN+
    const admin = await asAdmin();
    await prisma.vacancy.create({ data: { slug: 'driver-berlin', title: l10n('Sürücü'), description: l10n('desc'), city: 'Berlin', status: 'OPEN', publishedAt: new Date() } });
    for (const [i, lng] of (['az', 'de', 'en'] as const).entries()) {
      await prisma.newsletterSubscriber.create({ data: { email: `s${i}@test.local`, locale: lng, source: 'PUBLIC', confirmedAt: new Date() } });
    }
    await prisma.newsletterSubscriber.create({ data: { email: 'pending@test.local', source: 'PUBLIC' } });

    const created = await admin.agent.post('/api/admin/newsletter/issues').send({ month: '2026-12' }).expect(201);
    const id = created.body.issue.id;
    expect(created.body.issue.items.vacancies).toEqual([expect.objectContaining({ slug: 'driver-berlin', city: 'Berlin' })]);
    const subject = { az: 'Dekabr bülleteni', de: 'Dezember-Newsletter', en: 'December newsletter', ru: 'Рассылка за декабрь' };
    await admin.agent.put(`/api/admin/newsletter/issues/${id}`).send({ subject, intro: { az: 'Salam!', de: 'Hallo!', en: 'Hello!', ru: 'Привет!' } }).expect(200);
    const preview = await admin.agent.get(`/api/admin/newsletter/issues/${id}/preview?lng=de`).expect(200);
    expect(preview.body.subject).toBe('Dezember-Newsletter');
    expect(preview.body.html).toContain('/de/jobs/driver-berlin');

    // nothing goes out before approval
    await newsletterTick({ budget: 10 });
    expect(mail.sent).toHaveLength(0);
    await admin.agent.post(`/api/admin/newsletter/issues/${id}/approve`).send({}).expect(200);
    await admin.agent.put(`/api/admin/newsletter/issues/${id}`).send({ subject, intro: subject }).expect(409); // no edits after approval

    await newsletterTick({ budget: 2 });
    expect(mail.sent).toHaveLength(2);
    await newsletterTick({ budget: 2 });
    expect(mail.sent).toHaveLength(3);
    expect(mail.sent.map((m) => m.to).sort()).toEqual(['s0@test.local', 's1@test.local', 's2@test.local']); // never the pending address
    for (const m of mail.sent) {
      expect(m.headers?.['List-Unsubscribe']).toMatch(/^<.*\/api\/newsletter\/unsubscribe\/.+>$/);
      expect(m.headers?.['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
      expect(m.html).toContain('/newsletter?token=');
      expect(m.html).not.toContain('__TOKEN__');
    }
    expect(mail.sent.find((m) => m.to === 's1@test.local')!.subject).toBe('Dezember-Newsletter');
    const issue = await prisma.newsletterIssue.findUniqueOrThrow({ where: { id } });
    expect(issue).toMatchObject({ status: 'SENT', recipientCount: 3, sentCount: 3 });
    expect(await prisma.auditLog.count({ where: { action: 'NEWSLETTER_APPROVED' } })).toBe(1);
  });
});
