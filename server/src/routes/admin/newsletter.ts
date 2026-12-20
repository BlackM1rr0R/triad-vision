import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../db.js';
import { requireMinRole } from '../../middleware/auth.js';
import { audit } from '../../lib/audit.js';
import { conflict, notFound, parse } from '../../lib/http.js';
import { l10nText } from '../../lib/newsletter/logic.js';
import { audienceCounts, collectItems, createDraft, issueView, renderIssue, sendTest } from '../../lib/newsletter/service.js';
import { MAIL_LOCALES, mailLocale } from '../../lib/newsletter/texts.js';

/**
 * Newsletter (lib/newsletter) — mounted at /api/admin/newsletter, ADMIN+ (area: communications).
 *
 *   GET    /                    audience counts + issues (newest first)
 *   POST   /issues              new draft for a month (vacancies + news collected now)
 *   GET    /issues/:id
 *   PUT    /issues/:id          { subject, intro } per language (drafts only)
 *   POST   /issues/:id/refresh  collect the vacancies / news again (drafts only)
 *   GET    /issues/:id/preview?lng=az   rendered HTML
 *   POST   /issues/:id/test     { lng? } test e-mail to the signed-in admin
 *   POST   /issues/:id/approve  { scheduledAt? }   queued by the job at that time (now if empty)
 *   POST   /issues/:id/unapprove            back to draft while not started
 *   POST   /issues/:id/cancel               stops a draft / approved / sending issue
 *   DELETE /issues/:id                      drafts only
 */
export const adminNewsletterRouter = Router();
adminNewsletterRouter.use(requireMinRole('ADMIN'));

const loadIssue = async (id: string) => {
  const i = await prisma.newsletterIssue.findUnique({ where: { id } });
  if (!i) throw notFound('NEWSLETTER_ISSUE_NOT_FOUND');
  return i;
};
const idOf = (raw: unknown) => parse(z.string().min(1).max(64), raw);

adminNewsletterRouter.get('/', async (_req, res) => {
  const [audience, issues] = await Promise.all([audienceCounts(), prisma.newsletterIssue.findMany({ orderBy: { createdAt: 'desc' }, take: 36 })]);
  res.json({ audience, issues: issues.map(issueView), locales: MAIL_LOCALES });
});

adminNewsletterRouter.post('/issues', async (req, res) => {
  const body = parse(z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional() }), req.body ?? {});
  const issue = await createDraft({ month: body.month, createdById: req.user!.id });
  await audit(req, 'NEWSLETTER_DRAFT_CREATED', `newsletter:${issue.id}`, { month: issue.month });
  res.status(201).json({ issue: issueView(issue) });
});

adminNewsletterRouter.get('/issues/:id', async (req, res) => {
  res.json({ issue: issueView(await loadIssue(idOf(req.params.id))) });
});

adminNewsletterRouter.put('/issues/:id', async (req, res) => {
  const body = parse(z.object({ subject: l10nText(200), intro: l10nText(4000) }), req.body ?? {});
  const i = await loadIssue(idOf(req.params.id));
  if (i.status !== 'DRAFT') throw conflict('NEWSLETTER_NOT_DRAFT');
  const updated = await prisma.newsletterIssue.update({ where: { id: i.id }, data: { subject: body.subject, intro: body.intro } });
  res.json({ issue: issueView(updated) });
});

adminNewsletterRouter.post('/issues/:id/refresh', async (req, res) => {
  const i = await loadIssue(idOf(req.params.id));
  if (i.status !== 'DRAFT') throw conflict('NEWSLETTER_NOT_DRAFT');
  const updated = await prisma.newsletterIssue.update({ where: { id: i.id }, data: { items: (await collectItems()) as unknown as Prisma.InputJsonValue } });
  res.json({ issue: issueView(updated) });
});

adminNewsletterRouter.get('/issues/:id/preview', async (req, res) => {
  const i = await loadIssue(idOf(req.params.id));
  const r = await renderIssue(i, mailLocale(req.query.lng), null);
  res.json({ subject: r.subject, html: r.html });
});

adminNewsletterRouter.post('/issues/:id/test', async (req, res) => {
  const body = parse(z.object({ lng: z.string().max(5).optional() }), req.body ?? {});
  const i = await loadIssue(idOf(req.params.id));
  const r = await sendTest(i, req.user!.email, mailLocale(body.lng ?? req.user!.locale));
  res.json({ ok: r.status !== 'FAILED', status: r.status });
});

adminNewsletterRouter.post('/issues/:id/approve', async (req, res) => {
  const body = parse(z.object({ scheduledAt: z.coerce.date().nullable().optional() }), req.body ?? {});
  const i = await loadIssue(idOf(req.params.id));
  if (i.status !== 'DRAFT') throw conflict('NEWSLETTER_NOT_DRAFT');
  const { count } = await prisma.newsletterIssue.updateMany({
    where: { id: i.id, status: 'DRAFT' },
    data: { status: 'APPROVED', approvedById: req.user!.id, approvedAt: new Date(), scheduledAt: body.scheduledAt ?? new Date() },
  });
  if (!count) throw conflict('NEWSLETTER_NOT_DRAFT');
  await audit(req, 'NEWSLETTER_APPROVED', `newsletter:${i.id}`, { month: i.month, scheduledAt: (body.scheduledAt ?? new Date()).toISOString() });
  res.json({ issue: issueView(await loadIssue(i.id)) });
});

adminNewsletterRouter.post('/issues/:id/unapprove', async (req, res) => {
  const i = await loadIssue(idOf(req.params.id));
  const { count } = await prisma.newsletterIssue.updateMany({ where: { id: i.id, status: 'APPROVED' }, data: { status: 'DRAFT', approvedById: null, approvedAt: null, scheduledAt: null } });
  if (!count) throw conflict('NEWSLETTER_ALREADY_STARTED');
  await audit(req, 'NEWSLETTER_UNAPPROVED', `newsletter:${i.id}`);
  res.json({ issue: issueView(await loadIssue(i.id)) });
});

adminNewsletterRouter.post('/issues/:id/cancel', async (req, res) => {
  const i = await loadIssue(idOf(req.params.id));
  const { count } = await prisma.newsletterIssue.updateMany({ where: { id: i.id, status: { in: ['DRAFT', 'APPROVED', 'SENDING'] } }, data: { status: 'CANCELLED' } });
  if (!count) throw conflict('NEWSLETTER_ALREADY_SENT');
  await prisma.newsletterDelivery.updateMany({ where: { issueId: i.id, status: 'QUEUED' }, data: { status: 'SKIPPED' } });
  await audit(req, 'NEWSLETTER_CANCELLED', `newsletter:${i.id}`, { wasStatus: i.status });
  res.json({ issue: issueView(await loadIssue(i.id)) });
});

adminNewsletterRouter.delete('/issues/:id', async (req, res) => {
  const i = await loadIssue(idOf(req.params.id));
  if (i.status !== 'DRAFT' && i.status !== 'CANCELLED') throw conflict('NEWSLETTER_NOT_DRAFT');
  if (i.status === 'CANCELLED' && i.startedAt) throw conflict('NEWSLETTER_ALREADY_STARTED'); // keep the record of what was sent
  await prisma.newsletterIssue.delete({ where: { id: i.id } });
  await audit(req, 'NEWSLETTER_DELETED', `newsletter:${i.id}`, { month: i.month });
  res.json({ ok: true });
});
