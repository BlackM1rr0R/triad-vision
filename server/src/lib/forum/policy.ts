/**
 * Pure rules of the client community forum "İcma" (service.ts does the database work).
 *
 * Privacy: a member is shown as first name + initial of the last name ("Elçin M."), staff posts as "Triad Vision".
 * Passport, phone, e-mail, case number or the full name never leave the server (authorView is the only author
 * shape the forum API returns).
 */

export const CATEGORIES = ['GENERAL', 'VISA', 'LIFE', 'CITY', 'JOBS'] as const;
export type ForumCategory = (typeof CATEGORIES)[number];

export const TITLE_MIN = 5;
export const TITLE_MAX = 160;
export const BODY_MIN = 2;
export const BODY_MAX = 5000;
export const PAGE_SIZE = 20;
export const POSTS_PAGE_SIZE = 50;

/** Write limits per member (counted in the database, so they hold across restarts and instances). */
export const LIMITS = {
  threadsPerDay: 5,
  postsPerHour: 30,
  /** Seconds between two posts of the same member. */
  minGapSeconds: 15,
  reportsPerDay: 20,
  /** Same text again within this many minutes = duplicate. */
  duplicateMinutes: 30,
} as const;

export const MAX_LINKS = 2;
/** Hosts members may link to (our site and official German / Azerbaijani sources); any other link is refused. */
export const ALLOWED_LINK_HOSTS = [
  'triad-vision.de',
  'make-it-in-germany.com',
  'auswaertiges-amt.de',
  'diplo.de',
  'germany.info',
  'arbeitsagentur.de',
  'bamf.de',
  'anerkennung-in-deutschland.de',
  'bundesregierung.de',
  'service.berlin.de',
  'goethe.de',
  'e-gov.az',
  'migration.gov.az',
  'mfa.gov.az',
];

export const REPORT_REASONS = ['SPAM', 'ABUSE', 'PRIVACY', 'WRONG', 'OTHER'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

// ─── Author display ─────────────────────────────────────────────────────

export const STAFF_AUTHOR_NAME = 'Triad Vision';

/** "Elçin M." — first word of the first name + the initial of the last name. */
export const displayName = (u: { firstName?: string | null; lastName?: string | null } | null | undefined) => {
  if (!u) return null;
  const first = (u.firstName ?? '').trim().split(/\s+/)[0] ?? '';
  const initial = Array.from((u.lastName ?? '').trim())[0] ?? '';
  const name = [first, initial ? `${initial.toLocaleUpperCase('az')}.` : ''].filter(Boolean).join(' ');
  return name || null;
};

export interface AuthorView {
  /** "Elçin M." / "Triad Vision" / null (deleted account: the UI shows "deleted member") */
  name: string | null;
  staff: boolean;
  me: boolean;
}

export const authorView = (
  post: { authorId: string; asStaff: boolean },
  users: Map<string, { firstName: string; lastName: string }>,
  viewerId: string | null,
): AuthorView => ({
  name: post.asStaff ? STAFF_AUTHOR_NAME : displayName(users.get(post.authorId)),
  staff: post.asStaff,
  me: !!viewerId && post.authorId === viewerId,
});

// ─── Text checks ────────────────────────────────────────────────────────

/** Normalises whitespace: no more than two empty lines, no trailing spaces, no control characters. */
export const cleanText = (raw: string) =>
  raw
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>()]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|info|biz|ru|az|de|tr|io|me|xyz|top|site|online|link|ly|gl|co|us|uk|ua)\/?[^\s<>()]*/gi;

export const extractLinks = (text: string) => [...text.matchAll(URL_RE)].map((m) => m[0]);

const hostOf = (link: string) => {
  try {
    return new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
};

export const isAllowedLink = (link: string) => {
  const host = hostOf(link);
  return !!host && ALLOWED_LINK_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
};

/**
 * Basic local profanity list (az / tr / ru / en / de stems). Matched on whole words after lower-casing and folding
 * common look-alikes; a stem matches words that start with it. Deliberately short: moderators handle the rest via reports.
 */
const PROFANITY_STEMS = [
  // az / tr
  'sik', 'sikim', 'sikdir', 'siktir', 'amcıq', 'amciq', 'göt', 'qəhbə', 'qehbe', 'qahba', 'orospu', 'piç', 'gijdıllaq', 'peyser', 'peysər', 'yarraq', 'yarak',
  // ru (Latin + Cyrillic)
  'хуй', 'хуе', 'хуё', 'пизд', 'ебат', 'ёбан', 'ебан', 'бляд', 'сука', 'мудак', 'пидор', 'blyad', 'suka', 'pizd', 'hui', 'xuy',
  // en / de
  'fuck', 'shit', 'bitch', 'cunt', 'asshole', 'motherfucker', 'scheiße', 'scheisse', 'fotze', 'hurensohn', 'arschloch', 'wichser',
];
/** Stems that would hit innocent words as prefixes ("sikayet" / "şikayət", "göterir") match only as whole words. */
const WHOLE_WORD_ONLY = new Set(['sik', 'göt', 'hui', 'suka', 'yarak']);

const fold = (s: string) =>
  s
    .toLocaleLowerCase('az')
    .replace(/0/g, 'o')
    .replace(/[1!|]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4|@/g, 'a')
    .replace(/\$/g, 's');

export const containsProfanity = (text: string) => {
  const words = fold(text).split(/[^\p{L}]+/u).filter(Boolean);
  return words.some((w) => PROFANITY_STEMS.some((stem) => (WHOLE_WORD_ONLY.has(stem) ? w === stem : w.startsWith(stem))));
};

/** Phone numbers and e-mail addresses in a public post (members are asked to keep contact details private). */
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE_RE = /(?:\+|00)\d[\d\s().-]{7,}\d|\b0\d{2}[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}\b/;
export const containsContactDetails = (text: string) => EMAIL_RE.test(text) || PHONE_RE.test(text);

/** Shouting / repeated characters: a typical spam pattern. */
export const looksLikeSpam = (text: string) => {
  if (/(.)\1{14,}/u.test(text)) return true;
  const letters = text.replace(/[^\p{L}]/gu, '');
  return letters.length >= 30 && letters === letters.toLocaleUpperCase('az') && letters !== letters.toLocaleLowerCase('az');
};

export type TextProblem = 'TOO_MANY_LINKS' | 'LINK_NOT_ALLOWED' | 'PROFANITY' | 'CONTACT_DETAILS' | 'SPAM';

/**
 * Why a member's text cannot be posted (null = fine). Staff posts skip the checks except profanity.
 */
export const textProblem = (text: string, opts: { staff?: boolean } = {}): TextProblem | null => {
  if (containsProfanity(text)) return 'PROFANITY';
  if (opts.staff) return null;
  const links = extractLinks(text);
  if (links.length > MAX_LINKS) return 'TOO_MANY_LINKS';
  if (links.some((l) => !isAllowedLink(l))) return 'LINK_NOT_ALLOWED';
  if (containsContactDetails(text)) return 'CONTACT_DETAILS';
  if (looksLikeSpam(text)) return 'SPAM';
  return null;
};

// ─── Bans ───────────────────────────────────────────────────────────────

export const isBanned = (m: { bannedAt: Date | null; bannedUntil: Date | null } | null | undefined, now = new Date()) =>
  !!m?.bannedAt && (!m.bannedUntil || m.bannedUntil.getTime() > now.getTime());

/** Search term of the thread search (Prisma escapes the LIKE wildcards itself). */
export const likeTerm = (q: string) => q.replace(/\s+/g, ' ').trim().slice(0, 80);
