import type { Request } from 'express';
import type { NewsletterIssue, NewsletterSubscriber, Prisma } from '@prisma/client';
import { config } from '../../config.js';
import { prisma } from '../../db.js';
import { escapeHtml, localizedPath } from '../seo.js';
import { renderEmail, sendMailDetailed } from '../mailer.js';
import { recordConsent } from '../privacy/consents.js';
import { legalFooterLine } from '../campaigns/content.js';
import { suppressedAmong } from '../deliverability/service.js';
import { openVacancyWhere } from '../vacancies.js';
import { isImpersonating } from '../privacy/impersonationContext.js';
import {
  CONFIRM_RESEND_MINUTES,
  MAX_ATTEMPTS,
  MAX_POSTS,
  MAX_VACANCIES,
  UNCONFIRMED_TTL_DAYS,
  UNSUBSCRIBED_TTL_DAYS,
  bakuMonth,
  perMinute,
  pick,
  readItems,
  readL10n,
  shouldAutoDraft,
  subscriberToken,
  tickBudget,
  verifySubscriberToken,
  type IssueItems,
} from './logic.js';
import { CONSENT_VERSION, MAIL_LOCALES, NEWSLETTER_MAIL, mailLocale, type MailLocale } from './texts.js';

/**
 * Monthly newsletter (models NewsletterSubscriber / NewsletterIssue / NewsletterDelivery): new vacancies + news.
 *
 *  - Subscribing: public form (double opt-in — only the confirmation e-mail until the link is opened; unconfirmed rows are
 *    deleted after 7 days) or the checkbox in the client cabinet (the account address, confirmed at once). Consent and
 *    withdrawal are written to the consent log (type NEWSLETTER, with IP / user agent / wording version: DSGVO Art. 7).
 *  - Language per subscriber (az / de / en / ru; tr → az, uk → ru).
 *  - Issues: the monthly job drafts one on the 1st of the Baku month (vacancies published in the last 31 days + news);
 *    nothing is sent until an admin approves it (/admin/newsletter: edit subject / intro per language, preview, test).
 *  - Sending: the approved issue is queued for every confirmed, not unsubscribed, not suppressed address and sent in
 *    small batches (NEWSLETTER_PER_MINUTE, default 60) by the job; failures retried up to 3 times. Every mail carries an
 *    unsubscribe link and RFC 8058 one-click List-Unsubscribe headers (signed token, never stored).
 *  - Erasure: with the account (lib/userDeletion) and 30 days after unsubscribing.
 */

const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;

const origin = () => new URL(config.clientUrl).origin;

export const pageUrl = (token: string, lng: MailLocale, action: 'confirm' | 'unsubscribe') =>
  `${origin()}${localizedPath('/newsletter', lng)}?token=${encodeURIComponent(token)}&action=${action}`;
export const oneClickUrl = (token: string) => `${origin()}/api/newsletter/unsubscribe/${encodeURIComponent(token)}`;
const listHeaders = (token: string) => ({ 'List-Unsubscribe': `<${oneClickUrl(token)}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' });

export const subscriberView = (s: NewsletterSubscriber) => ({
  subscribed: !!s.confirmedAt && !s.unsubscribedAt,
  pending: !s.confirmedAt && !s.unsubscribedAt,
  locale: s.locale,
  confirmedAt: s.confirmedAt,
  unsubscribedAt: s.unsubscribedAt,
});

// ─── Subscribe / confirm / unsubscribe ─────────────────────────────────

export const renderConfirmMail = (s: Pick<NewsletterSubscriber, 'id' | 'locale'>) => {
  const lng = mailLocale(s.locale);
  const m = NEWSLETTER_MAIL[lng];
  return { subject: m.confirmSubject, html: renderEmail(m.confirmSubject, m.confirmBody, { label: m.confirmCta, url: pageUrl(subscriberToken(s.id), lng, 'confirm') }) };
};

/**
 * Public sign-up. Always looks the same to the caller (no "already subscribed" answer: no address probing). An address
 * that is already confirmed keeps its subscription (only the language follows); otherwise a confirmation e-mail goes out
 * (at most every 10 minutes per address).
 */
export const subscribePublic = async (input: { email: string; lng?: string; visitorId?: string | null }, now = new Date()) => {
  const email = input.email.trim().toLowerCase();
  const locale = mailLocale(input.lng);
  const existing = await prisma.newsletterSubscriber.findUnique({ where: { email } });
  if (existing?.confirmedAt && !existing.unsubscribedAt) {
    if (existing.locale !== locale) await prisma.newsletterSubscriber.update({ where: { id: existing.id }, data: { locale } });
    return { sent: false };
  }
  if (existing && !existing.confirmedAt && !existing.unsubscribedAt && now.getTime() - existing.updatedAt.getTime() < CONFIRM_RESEND_MINUTES * MINUTE) return { sent: false };
  const s = existing
    ? await prisma.newsletterSubscriber.update({
        where: { id: existing.id },
        data: { locale, confirmedAt: null, unsubscribedAt: null, consentVersion: CONSENT_VERSION, source: 'PUBLIC', visitorId: input.visitorId ?? existing.visitorId },
      })
    : await prisma.newsletterSubscriber.create({ data: { email, locale, source: 'PUBLIC', consentVersion: CONSENT_VERSION, visitorId: input.visitorId ?? null } });
  const mail = renderConfirmMail(s);
  // Transactional: no unsubscribe header (nothing is subscribed yet).
  await sendMailDetailed({ to: email, subject: mail.subject, html: mail.html });
  return { sent: true };
};

export const findByToken = async (token: unknown) => {
  const id = verifySubscriberToken(token);
  return id ? prisma.newsletterSubscriber.findUnique({ where: { id } }) : null;
};

export const confirmSubscriber = async (s: NewsletterSubscriber, req?: Pick<Request, 'ip' | 'get'>, now = new Date()) => {
  if (s.confirmedAt && !s.unsubscribedAt) return s;
  const updated = await prisma.newsletterSubscriber.update({ where: { id: s.id }, data: { confirmedAt: now, unsubscribedAt: null } });
  await recordConsent({ userId: s.userId, email: s.email, type: 'NEWSLETTER', granted: true, source: 'NEWSLETTER_FORM', version: s.consentVersion ?? CONSENT_VERSION, req });
  return updated;
};

export const unsubscribeSubscriber = async (s: NewsletterSubscriber, source: string, req?: Pick<Request, 'ip' | 'get'>, now = new Date()) => {
  if (s.unsubscribedAt) return s;
  const updated = await prisma.newsletterSubscriber.update({ where: { id: s.id }, data: { unsubscribedAt: now } });
  // Withdrawal is logged only for a consent that was given (an unconfirmed sign-up never was one).
  if (s.confirmedAt) await recordConsent({ userId: s.userId, email: s.email, type: 'NEWSLETTER', granted: false, source, version: s.consentVersion ?? CONSENT_VERSION, req });
  return updated;
};

/** The cabinet checkbox: the subscriber row of the account (by user id, else by its address). */
export const accountSubscriber = (user: { id: string; email: string }) =>
  prisma.newsletterSubscriber.findFirst({ where: { OR: [{ userId: user.id }, { email: user.email.toLowerCase() }] }, orderBy: { updatedAt: 'desc' } });

export const setAccountSubscription = async (user: { id: string; email: string; locale: string }, on: boolean, lng: string | undefined, req?: Pick<Request, 'ip' | 'get'>, now = new Date()) => {
  const existing = await accountSubscriber(user);
  const locale = mailLocale(lng ?? existing?.locale ?? user.locale);
  if (on) {
    if (existing?.confirmedAt && !existing.unsubscribedAt) {
      return prisma.newsletterSubscriber.update({ where: { id: existing.id }, data: { userId: user.id, locale } });
    }
    const data = { userId: user.id, locale, source: 'PORTAL', consentVersion: CONSENT_VERSION, confirmedAt: now, unsubscribedAt: null };
    const s = existing
      ? await prisma.newsletterSubscriber.update({ where: { id: existing.id }, data })
      : await prisma.newsletterSubscriber.upsert({ where: { email: user.email.toLowerCase() }, create: { email: user.email.toLowerCase(), ...data }, update: data });
    await recordConsent({ userId: user.id, email: user.email, type: 'NEWSLETTER', granted: true, source: 'PORTAL', version: CONSENT_VERSION, req });
    return s;
  }
  if (!existing) return null;
  return unsubscribeSubscriber(existing, 'PORTAL', req, now);
};

// ─── Issues ─────────────────────────────────────────────────────────────

/** Vacancies published (and still open) and news posts of the last 31 days. */
export const collectItems = async (now = new Date()): Promise<IssueItems> => {
  const since = new Date(now.getTime() - 31 * DAY);
  const [vacancies, posts] = await Promise.all([
    prisma.vacancy.findMany({
      where: { ...openVacancyWhere(now), publishedAt: { gte: since } },
      orderBy: { publishedAt: 'desc' },
      take: MAX_VACANCIES,
      select: { slug: true, title: true, city: true },
    }),
    prisma.post.findMany({ where: { published: true, noindex: false, publishedAt: { gte: since, lte: now } }, orderBy: { publishedAt: 'desc' }, take: MAX_POSTS, select: { slug: true, title: true } }),
  ]);
  return {
    vacancies: vacancies.map((v) => ({ slug: v.slug, title: readL10n(v.title), city: v.city })),
    posts: posts.map((p) => ({ slug: p.slug, title: readL10n(p.title) })),
  };
};

const defaults = (month: string) => ({
  subject: Object.fromEntries(MAIL_LOCALES.map((l) => [l, NEWSLETTER_MAIL[l].defaultSubject(month)])),
  intro: Object.fromEntries(MAIL_LOCALES.map((l) => [l, NEWSLETTER_MAIL[l].defaultIntro])),
});

export const createDraft = async (opts: { month?: string; createdById?: string | null; auto?: boolean } = {}, now = new Date()) => {
  const month = opts.month ?? bakuMonth(now);
  const d = defaults(month);
  return prisma.newsletterIssue.create({
    data: { month, subject: d.subject, intro: d.intro, items: (await collectItems(now)) as unknown as Prisma.InputJsonValue, autoDrafted: !!opts.auto, createdById: opts.createdById ?? null },
  });
};

/** Monthly job step: a draft for the new Baku month (the admin edits / approves it; nothing is sent automatically). */
export const autoDraft = async (now = new Date()) => {
  const month = bakuMonth(now);
  const existing = await prisma.newsletterIssue.findMany({ where: { month }, select: { month: true } });
  if (!shouldAutoDraft(now, existing.map((e) => e.month))) return null;
  return createDraft({ month, auto: true }, now);
};

export interface RenderedIssue {
  subject: string;
  html: string;
}

/** The e-mail of an issue in one language. `token` = the subscriber's token (null for previews). */
export const renderIssue = async (issue: Pick<NewsletterIssue, 'subject' | 'intro' | 'items' | 'month'>, lng: MailLocale, token: string | null, opts: { test?: boolean } = {}): Promise<RenderedIssue> => {
  const m = NEWSLETTER_MAIL[lng];
  const subjects = readL10n(issue.subject);
  const intros = readL10n(issue.intro);
  const subject = `${opts.test ? m.testPrefix : ''}${subjects[lng] || subjects.az || m.defaultSubject(issue.month)}`;
  const intro = intros[lng] || intros.az || m.defaultIntro;
  const items = readItems(issue.items);
  const utm = 'utm_source=newsletter&utm_medium=email';
  const link = (path: string) => `${origin()}${localizedPath(path, lng)}?${utm}`;
  const li = (href: string, label: string, meta?: string | null) =>
    `<li style="margin:0 0 10px"><a href="${escapeHtml(href)}" style="color:#1565e8;font-weight:600">${escapeHtml(label)}</a>${meta ? `<br><span style="color:#5b6b88;font-size:13px">${escapeHtml(meta)}</span>` : ''}</li>`;
  const vacancies = items.vacancies.length
    ? `<ul style="padding-left:18px;margin:0 0 8px">${items.vacancies.map((v) => li(link(`/jobs/${v.slug}`), pick(v.title, lng), v.city)).join('')}</ul>`
    : `<p style="margin:0 0 8px;color:#5b6b88">${escapeHtml(m.noVacancies)}</p>`;
  const posts = items.posts.length ? `<h3 style="margin:22px 0 10px;font-size:16px">${escapeHtml(m.newsHeading)}</h3><ul style="padding-left:18px;margin:0">${items.posts.map((p) => li(link(`/news/${p.slug}`), pick(p.title, lng))).join('')}</ul>` : '';
  const footer = `<p style="margin:26px 0 0;font-size:12px;color:#5b6b88;line-height:1.6">${escapeHtml(m.why)}${
    token ? `<br><a href="${escapeHtml(pageUrl(token, lng, 'unsubscribe'))}" style="color:#1565e8">${escapeHtml(m.unsubscribe)}</a>` : ''
  }<br>${escapeHtml(await legalFooterLine())}</p>`;
  const html = renderEmail(subject, intro, { label: m.allVacancies, url: link('/jobs') }, {
    html: `<h3 style="margin:18px 0 10px;font-size:16px">${escapeHtml(m.vacanciesHeading)}</h3>${vacancies}${posts}${footer}`,
  });
  return { subject, html };
};

export const issueView = (i: NewsletterIssue) => ({
  id: i.id,
  month: i.month,
  status: i.status,
  subject: readL10n(i.subject),
  intro: readL10n(i.intro),
  items: readItems(i.items),
  autoDrafted: i.autoDrafted,
  approvedAt: i.approvedAt,
  scheduledAt: i.scheduledAt,
  startedAt: i.startedAt,
  sentAt: i.sentAt,
  recipientCount: i.recipientCount,
  sentCount: i.sentCount,
  failedCount: i.failedCount,
  createdAt: i.createdAt,
});

export const audienceCounts = async () => {
  const active = { confirmedAt: { not: null }, unsubscribedAt: null } satisfies Prisma.NewsletterSubscriberWhereInput;
  const [total, pending, unsubscribed, byLocale] = await Promise.all([
    prisma.newsletterSubscriber.count({ where: active }),
    prisma.newsletterSubscriber.count({ where: { confirmedAt: null, unsubscribedAt: null } }),
    prisma.newsletterSubscriber.count({ where: { unsubscribedAt: { not: null } } }),
    prisma.newsletterSubscriber.groupBy({ by: ['locale'], where: active, _count: { _all: true } }),
  ]);
  return { subscribed: total, pending, unsubscribed, byLocale: Object.fromEntries(byLocale.map((r) => [r.locale, r._count._all])) };
};

// ─── Sending ────────────────────────────────────────────────────────────

/** Queues an approved issue whose time has come for every active subscriber. */
const startIssue = async (issue: NewsletterIssue, now: Date) => {
  const { count } = await prisma.newsletterIssue.updateMany({ where: { id: issue.id, status: 'APPROVED' }, data: { status: 'SENDING', startedAt: now } });
  if (!count) return;
  let cursor: string | undefined;
  let queued = 0;
  for (;;) {
    const subs = await prisma.newsletterSubscriber.findMany({
      where: { confirmedAt: { not: null }, unsubscribedAt: null },
      orderBy: { id: 'asc' },
      take: 500,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true },
    });
    if (!subs.length) break;
    const r = await prisma.newsletterDelivery.createMany({ data: subs.map((s) => ({ issueId: issue.id, subscriberId: s.id })), skipDuplicates: true });
    queued += r.count;
    cursor = subs[subs.length - 1]!.id;
  }
  await prisma.newsletterIssue.update({ where: { id: issue.id }, data: { recipientCount: queued } });
};

/** Address a subscriber's mail goes to: the account's current address for account subscriptions (null = skip). */
const recipientOf = async (s: NewsletterSubscriber) => {
  if (!s.userId) return s.email;
  const u = await prisma.user.findUnique({ where: { id: s.userId }, select: { email: true, isActive: true } });
  if (!u) return s.email;
  return u.isActive ? u.email : null;
};

const sendBatch = async (issue: NewsletterIssue, budget: number, now: Date) => {
  const rows = await prisma.newsletterDelivery.findMany({ where: { issueId: issue.id, status: 'QUEUED' }, orderBy: { id: 'asc' }, take: budget });
  if (!rows.length) return 0;
  const subs = await prisma.newsletterSubscriber.findMany({ where: { id: { in: rows.map((r) => r.subscriberId) } } });
  const byId = new Map(subs.map((s) => [s.id, s]));
  const suppressed = await suppressedAmong(subs.map((s) => s.email));
  const rendered = new Map<MailLocale, RenderedIssue>();
  for (const row of rows) {
    const s = byId.get(row.subscriberId);
    const to = s && s.confirmedAt && !s.unsubscribedAt ? await recipientOf(s) : null;
    if (!s || !to || suppressed.has(to.toLowerCase())) {
      await prisma.newsletterDelivery.update({ where: { id: row.id }, data: { status: 'SKIPPED' } });
      continue;
    }
    const lng = mailLocale(s.locale);
    const token = subscriberToken(s.id);
    // The issue body only differs by the unsubscribe link: render once per language, then put the link in.
    if (!rendered.has(lng)) rendered.set(lng, await renderIssue(issue, lng, '__TOKEN__'));
    const base = rendered.get(lng)!;
    const html = base.html.split(encodeURIComponent('__TOKEN__')).join(encodeURIComponent(token));
    const res = await sendMailDetailed({ to, subject: base.subject, html, headers: listHeaders(token), category: 'NEWSLETTER' });
    const attempts = row.attempts + 1;
    if (res.status === 'SENT' || res.status === 'CONSOLE') {
      await prisma.newsletterDelivery.update({ where: { id: row.id }, data: { status: 'SENT', sentAt: now, attempts, error: null } });
      await prisma.newsletterSubscriber.update({ where: { id: s.id }, data: { lastSentAt: now } });
    } else {
      const permanent = (res.responseCode ?? 0) >= 500;
      await prisma.newsletterDelivery.update({
        where: { id: row.id },
        data: { status: permanent || attempts >= MAX_ATTEMPTS ? 'FAILED' : 'QUEUED', attempts, error: (res.error ?? 'FAILED').slice(0, 500) },
      });
    }
  }
  return rows.length;
};

const finishIfDone = async (issue: NewsletterIssue, now: Date) => {
  const open = await prisma.newsletterDelivery.count({ where: { issueId: issue.id, status: 'QUEUED' } });
  if (open) return;
  const [sent, failed] = await Promise.all([
    prisma.newsletterDelivery.count({ where: { issueId: issue.id, status: 'SENT' } }),
    prisma.newsletterDelivery.count({ where: { issueId: issue.id, status: 'FAILED' } }),
  ]);
  await prisma.newsletterIssue.updateMany({ where: { id: issue.id, status: 'SENDING' }, data: { status: 'SENT', sentAt: now, sentCount: sent, failedCount: failed } });
};

/** One worker run (job every 30 s): start due approved issues, send one batch, close finished issues. */
export const newsletterTick = async (opts: { now?: Date; budget?: number } = {}) => {
  if (isImpersonating()) return;
  const now = opts.now ?? new Date();
  const due = await prisma.newsletterIssue.findMany({ where: { status: 'APPROVED', OR: [{ scheduledAt: null }, { scheduledAt: { lte: now } }] } });
  for (const issue of due) await startIssue(issue, now);
  let budget = opts.budget ?? tickBudget(perMinute());
  const sending = await prisma.newsletterIssue.findMany({ where: { status: 'SENDING' }, orderBy: { startedAt: 'asc' } });
  for (const issue of sending) {
    if (budget > 0) budget -= await sendBatch(issue, budget, now);
    await finishIfDone(issue, now);
    const counts = await Promise.all([
      prisma.newsletterDelivery.count({ where: { issueId: issue.id, status: 'SENT' } }),
      prisma.newsletterDelivery.count({ where: { issueId: issue.id, status: 'FAILED' } }),
    ]);
    await prisma.newsletterIssue.updateMany({ where: { id: issue.id, status: 'SENDING' }, data: { sentCount: counts[0], failedCount: counts[1] } });
  }
};

/** Test e-mail of an issue to one address (staff), never to subscribers. */
export const sendTest = async (issue: NewsletterIssue, to: string, lng: MailLocale) => {
  const r = await renderIssue(issue, lng, null, { test: true });
  return sendMailDetailed({ to, subject: r.subject, html: r.html, category: 'NEWSLETTER' });
};

// ─── Housekeeping / erasure ─────────────────────────────────────────────

/** DSGVO: unconfirmed sign-ups after 7 days, unsubscribed rows (and their delivery rows) after 30 days. */
export const purgeSubscribers = async (now = new Date()) => {
  const old = await prisma.newsletterSubscriber.findMany({
    where: {
      OR: [
        { confirmedAt: null, createdAt: { lt: new Date(now.getTime() - UNCONFIRMED_TTL_DAYS * DAY) } },
        { unsubscribedAt: { lt: new Date(now.getTime() - UNSUBSCRIBED_TTL_DAYS * DAY) } },
      ],
    },
    select: { id: true },
    take: 1000,
  });
  if (!old.length) return 0;
  const ids = old.map((o) => o.id);
  await prisma.newsletterDelivery.deleteMany({ where: { subscriberId: { in: ids } } });
  await prisma.newsletterSubscriber.deleteMany({ where: { id: { in: ids } } });
  return ids.length;
};

export const eraseNewsletter = async (email: string, userId: string | null, tx: Prisma.TransactionClient) => {
  const rows = await tx.newsletterSubscriber.findMany({ where: { OR: [{ email: email.toLowerCase() }, ...(userId ? [{ userId }] : [])] }, select: { id: true } });
  if (!rows.length) return;
  await tx.newsletterDelivery.deleteMany({ where: { subscriberId: { in: rows.map((r) => r.id) } } });
  await tx.newsletterSubscriber.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
};

/** DSGVO Art. 15 export: the subscription of the account / address (no tokens). */
export const exportNewsletter = async (email: string, userId: string) => {
  const rows = await prisma.newsletterSubscriber.findMany({ where: { OR: [{ email: email.toLowerCase() }, { userId }] } });
  return rows.map((s) => ({ email: s.email, locale: s.locale, source: s.source, consentVersion: s.consentVersion, createdAt: s.createdAt, confirmedAt: s.confirmedAt, unsubscribedAt: s.unsubscribedAt, lastSentAt: s.lastSentAt }));
};
