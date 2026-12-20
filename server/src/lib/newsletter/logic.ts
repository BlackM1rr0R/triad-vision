import crypto from 'node:crypto';
import { z } from 'zod';
import { config } from '../../config.js';
import { MAIL_LOCALES, type MailLocale } from './texts.js';

/**
 * Pure rules of the monthly newsletter (service.ts does the database and e-mail work).
 */

export const ISSUE_STATUSES = ['DRAFT', 'APPROVED', 'SENDING', 'SENT', 'CANCELLED'] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

/** Unconfirmed sign-ups are deleted after this many days; unsubscribed rows after UNSUBSCRIBED_TTL_DAYS (DSGVO). */
export const UNCONFIRMED_TTL_DAYS = 7;
export const UNSUBSCRIBED_TTL_DAYS = 30;
/** A confirmation e-mail to the same address at most this often. */
export const CONFIRM_RESEND_MINUTES = 10;
export const MAX_VACANCIES = 8;
export const MAX_POSTS = 4;
export const MAX_ATTEMPTS = 3;
/** Sending rate (NEWSLETTER_PER_MINUTE, default 60): small enough for the shared SMTP relay. */
export const perMinute = () => {
  const n = Number(process.env.NEWSLETTER_PER_MINUTE ?? '');
  return Number.isFinite(n) && n >= 1 ? Math.min(600, Math.floor(n)) : 60;
};
export const TICK_MS = 30 * 1000;
/** Share of one tick of the per-minute budget (at least 1). */
export const tickBudget = (rate: number, tickMs = TICK_MS) => Math.max(1, Math.floor((rate * tickMs) / 60_000));

const BAKU_OFFSET_MS = 4 * 60 * 60 * 1000;
/** "2026-12" — the Baku calendar month of a moment. */
export const bakuMonth = (d: Date) => new Date(d.getTime() + BAKU_OFFSET_MS).toISOString().slice(0, 7);
export const bakuDay = (d: Date) => Number(new Date(d.getTime() + BAKU_OFFSET_MS).toISOString().slice(8, 10));

/** The monthly job drafts an issue on the 1st–5th of a Baku month when there is none for that month yet. */
export const shouldAutoDraft = (now: Date, existingMonths: string[]) => bakuDay(now) <= 5 && !existingMonths.includes(bakuMonth(now));

export const l10nText = (max: number) =>
  z.object(Object.fromEntries(MAIL_LOCALES.map((l) => [l, z.string().trim().max(max)])) as Record<MailLocale, z.ZodString>);

export const readL10n = (raw: unknown): Record<MailLocale, string> => {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return Object.fromEntries(MAIL_LOCALES.map((l) => [l, typeof o[l] === 'string' ? (o[l] as string) : ''])) as Record<MailLocale, string>;
};

/** A localized JSON value (vacancy / post title): the language, else de → en → az → ru. */
export const pick = (raw: unknown, lng: MailLocale) => {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  for (const l of [lng, 'de', 'en', 'az', 'ru']) if (typeof o[l] === 'string' && (o[l] as string).trim()) return (o[l] as string).trim();
  return '';
};

export interface IssueItems {
  vacancies: { slug: string; title: Record<string, string>; city: string | null }[];
  posts: { slug: string; title: Record<string, string> }[];
}

export const readItems = (raw: unknown): IssueItems => {
  const o = raw && typeof raw === 'object' ? (raw as Partial<IssueItems>) : {};
  return {
    vacancies: Array.isArray(o.vacancies) ? o.vacancies.filter((v) => v && typeof v.slug === 'string').slice(0, MAX_VACANCIES) : [],
    posts: Array.isArray(o.posts) ? o.posts.filter((p) => p && typeof p.slug === 'string').slice(0, MAX_POSTS) : [],
  };
};

// ─── Signed links (confirm / unsubscribe) ───────────────────────────────

const sig = (id: string) => crypto.createHmac('sha256', config.jwtSecret).update(`newsletter:${id}`).digest('base64url').slice(0, 32);

/** "<id>.<sig>": never stored, derived from the subscriber id with the server secret. */
export const subscriberToken = (id: string) => `${id}.${sig(id)}`;

export const verifySubscriberToken = (token: unknown): string | null => {
  if (typeof token !== 'string' || token.length > 120) return null;
  const [id, s, extra] = token.split('.');
  if (!id || !s || extra !== undefined || !/^[a-z0-9]{10,40}$/i.test(id)) return null;
  const want = Buffer.from(sig(id));
  const got = Buffer.from(s);
  return want.length === got.length && crypto.timingSafeEqual(want, got) ? id : null;
};

export const maskEmail = (email: string) => {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 2)}${'•'.repeat(Math.max(1, Math.min(6, local.length - 2)))}@${domain}`;
};
