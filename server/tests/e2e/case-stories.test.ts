import { describe, expect, it } from 'vitest';
import { anon, asAdmin, asClient } from '../helpers/api';
import { prisma } from '../helpers/db';
import { createCaseVia, expectStatus } from '../helpers/workflow';

/**
 * Success story from a case (lib/caseStories, routes/admin/caseStories.ts): nothing is public without the client's
 * recorded consent; publishing mirrors it into the public testimonials (first name + initial unless full-name
 * consent); withdrawal removes it from the site at once and keeps the consent dates.
 */

const QUOTE = 'Sənədlərimi vaxtında hazırladılar, indi Hamburqda sürücü işləyirəm. Çox sağ olun!';

const approvedCase = async () => {
  const client = await asClient({ firstName: 'Elvin', lastName: 'Məmmədov' });
  const c = await createCaseVia(client.agent, 'Sürücü');
  await prisma.case.update({ where: { id: c.id }, data: { status: 'APPROVED', decisionAt: new Date() } });
  return { client, c };
};

const body = (over: Record<string, unknown> = {}, consent: Record<string, unknown> = {}) => ({
  quote: QUOTE,
  locale: 'az',
  firstName: 'Elvin',
  lastName: 'Məmmədov',
  profession: 'Sürücü',
  city: 'Hamburg',
  monthsToVisa: 4,
  consent: { confirmed: false, quote: false, photo: false, video: false, fullName: false, ...consent },
  ...over,
});

const publicStories = async () => {
  const res = expectStatus(await anon().get('/api/public/content'), 200);
  return (res.body.testimonials as { author: Record<string, string>; quote: Record<string, string>; monthsToVisa?: number | null }[]).filter((t) => t.quote.az === QUOTE);
};

describe('case success stories', () => {
  it('needs a confirmed consent before it can be published; clients cannot use the staff API', async () => {
    const admin = await asAdmin();
    const { client, c } = await approvedCase();
    expect((await client.agent.get(`/api/admin/cases/${c.id}/story`)).status).toBe(403);

    const prefill = expectStatus(await admin.agent.get(`/api/admin/cases/${c.id}/story`), 200).body;
    expect(prefill.story).toBeNull();
    expect(prefill.suggestion).toMatchObject({ firstName: 'Elvin', lastName: 'Məmmədov' });

    // A consent scope without the staff confirmation is refused.
    expect(expectStatus(await admin.agent.put(`/api/admin/cases/${c.id}/story`).send(body({}, { quote: true })), 409).body.error).toBe('CONSENT_CONFIRMATION_REQUIRED');
    // Confirmation needs the method.
    expect(expectStatus(await admin.agent.put(`/api/admin/cases/${c.id}/story`).send(body({}, { quote: true, confirmed: true })), 409).body.error).toBe('CONSENT_METHOD_REQUIRED');

    // Draft without consent: saved, but not publishable and not public.
    const draft = expectStatus(await admin.agent.put(`/api/admin/cases/${c.id}/story`).send(body()), 200).body.story;
    expect(draft.blockers).toContain('CONSENT_MISSING');
    expect(expectStatus(await admin.agent.post(`/api/admin/cases/${c.id}/story/publish`), 409).body.blockers).toContain('CONSENT_MISSING');
    expect(await publicStories()).toHaveLength(0);
  });

  it('publish with consent → public as "Elvin M."; photo needs its own consent; withdrawal removes it', async () => {
    const admin = await asAdmin();
    const { c } = await approvedCase();

    const saved = expectStatus(await admin.agent.put(`/api/admin/cases/${c.id}/story`).send(body({}, { quote: true, confirmed: true, method: 'WRITTEN' })), 200).body;
    expect(saved.consentStamped).toBe(true);
    expect(saved.story).toMatchObject({ publicName: 'Elvin M.', blockers: [], consentMethod: 'WRITTEN' });
    const rec = await prisma.caseStory.findUniqueOrThrow({ where: { caseId: c.id } });
    expect(rec.consentById).toBe(admin.user.id);
    expect(rec.consentAt).not.toBeNull();

    expect(expectStatus(await admin.agent.post(`/api/admin/cases/${c.id}/story/publish`), 200).body.story.status).toBe('PUBLISHED');
    const live = await publicStories();
    expect(live).toHaveLength(1);
    expect(live[0].author.az).toBe('Elvin M.');
    expect(live[0].monthsToVisa).toBe(4);
    expect(JSON.stringify(live[0])).not.toContain('Məmmədov');

    // Adding a photo without photo consent takes the live story offline.
    const photo = expectStatus(await admin.agent.put(`/api/admin/cases/${c.id}/story`).send(body({ photoUrl: '/uploads/1700000000000-0123456789abcdef01234567.webp' }, { quote: true })), 200).body;
    expect(photo.story.status).toBe('DRAFT');
    expect(photo.story.blockers).toContain('PHOTO_WITHOUT_CONSENT');
    expect(await publicStories()).toHaveLength(0);

    // Back without the photo, live again; then the client withdraws.
    expectStatus(await admin.agent.put(`/api/admin/cases/${c.id}/story`).send(body({}, { quote: true })), 200);
    expectStatus(await admin.agent.post(`/api/admin/cases/${c.id}/story/publish`), 200);
    expect(await publicStories()).toHaveLength(1);
    const withdrawn = expectStatus(await admin.agent.post(`/api/admin/cases/${c.id}/story/withdraw`), 200).body.story;
    expect(withdrawn).toMatchObject({ status: 'WITHDRAWN', consentQuote: false });
    expect(withdrawn.withdrawnAt).not.toBeNull();
    expect(await publicStories()).toHaveLength(0);
    expect(expectStatus(await admin.agent.post(`/api/admin/cases/${c.id}/story/publish`), 409).body.blockers).toContain('CONSENT_WITHDRAWN');
    expect(await prisma.auditLog.count({ where: { target: c.id, action: { startsWith: 'CASE_STORY_' } } })).toBeGreaterThanOrEqual(4);
  });
});
