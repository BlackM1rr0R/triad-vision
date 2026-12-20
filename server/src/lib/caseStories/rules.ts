/**
 * Consent rules of success stories published from a case (pure, no database). A story reaches the public site
 * only with a recorded, explicit consent of the client for each part shown: the quote (always), the photo, the
 * video and the full name. Without the full-name consent only the first name and the initial of the surname are
 * shown ("Elvin M."); passport / ID numbers and the surname must never appear in the quote.
 */

/** Version of the consent wording staff read to / send the client (shown in the case panel). */
export const STORY_CONSENT_VERSION = '2026-12';
export const STORY_CONSENT_METHODS = ['WRITTEN', 'EMAIL', 'MESSAGE', 'IN_PERSON'] as const;
export type StoryConsentMethod = (typeof STORY_CONSENT_METHODS)[number];
export const STORY_STATUSES = ['DRAFT', 'PUBLISHED', 'WITHDRAWN'] as const;
export type StoryStatus = (typeof STORY_STATUSES)[number];

export const QUOTE_MIN = 20;
export const QUOTE_MAX = 1200;

export interface StoryForRules {
  quote: string;
  firstName: string;
  lastName: string | null;
  photoUrl: string | null;
  videoUrl: string | null;
  consentAt: Date | null;
  consentQuote: boolean;
  consentPhoto: boolean;
  consentVideo: boolean;
  consentFullName: boolean;
  withdrawnAt: Date | null;
}

export type StoryBlocker =
  | 'CONSENT_MISSING'
  | 'CONSENT_WITHDRAWN'
  | 'NAME_REQUIRED'
  | 'QUOTE_TOO_SHORT'
  | 'QUOTE_TOO_LONG'
  | 'QUOTE_HAS_ID_NUMBER'
  | 'QUOTE_HAS_SURNAME'
  | 'QUOTE_HAS_CONTACT'
  | 'PHOTO_WITHOUT_CONSENT'
  | 'VIDEO_WITHOUT_CONSENT';

const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const firstToken = (s: string) => clean(s).split(' ')[0] ?? '';
const upperFirst = (s: string) => (s ? s.charAt(0).toLocaleUpperCase('az') + s.slice(1) : s);

/**
 * Passport / ID numbers: Azerbaijani passports (C + 8 digits, AA + 7 digits), most other passport formats
 * (1–2 letters + 6–9 digits) and the 7-character FIN code when written next to "FIN".
 */
const ID_NUMBER = /\b[A-Z]{1,2}\s?\d{6,9}\b|\bFIN\s*[:\-]?\s*[A-Z0-9]{7}\b/i;
const CONTACT = /[\w.+-]+@[\w-]+\.[\w.]+|(?:\+|\b00)\d[\d\s()-]{7,}\d/;

/** Public name: full name only with the explicit full-name consent; otherwise first name + surname initial. */
export const storyPublicName = (s: Pick<StoryForRules, 'firstName' | 'lastName' | 'consentFullName'>): string => {
  const first = upperFirst(firstToken(s.firstName));
  const last = clean(s.lastName);
  if (!first) return '';
  if (!last) return first;
  if (s.consentFullName) return `${first} ${last}`;
  return `${first} ${upperFirst(last).charAt(0)}.`;
};

/** Whether the surname appears as a word in the text (case-insensitive, Unicode letters). */
const containsWord = (text: string, word: string) => {
  const w = clean(word);
  if (w.length < 3) return false;
  const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}])${esc}(?=$|[^\\p{L}])`, 'iu').test(text);
};

/** Everything that stops the story from being published (empty = it may go live). */
export const storyPublishBlockers = (s: StoryForRules): StoryBlocker[] => {
  const out: StoryBlocker[] = [];
  const quote = clean(s.quote);
  if (s.withdrawnAt) out.push('CONSENT_WITHDRAWN');
  else if (!s.consentAt || !s.consentQuote) out.push('CONSENT_MISSING');
  if (!firstToken(s.firstName)) out.push('NAME_REQUIRED');
  if (quote.length < QUOTE_MIN) out.push('QUOTE_TOO_SHORT');
  if (quote.length > QUOTE_MAX) out.push('QUOTE_TOO_LONG');
  if (ID_NUMBER.test(quote)) out.push('QUOTE_HAS_ID_NUMBER');
  if (CONTACT.test(quote)) out.push('QUOTE_HAS_CONTACT');
  if (!s.consentFullName && s.lastName && containsWord(quote, s.lastName)) out.push('QUOTE_HAS_SURNAME');
  if (s.photoUrl && !s.consentPhoto) out.push('PHOTO_WITHOUT_CONSENT');
  if (s.videoUrl && !s.consentVideo) out.push('VIDEO_WITHOUT_CONSENT');
  return out;
};

/** Whole months between the application and the visa decision (at least 1), null when unknown. */
export const monthsToVisa = (from: Date | null | undefined, to: Date | null | undefined): number | null => {
  if (!from || !to || to < from) return null;
  const months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth()) - (to.getUTCDate() < from.getUTCDate() ? 1 : 0);
  return Math.max(1, months + (to.getUTCDate() !== from.getUTCDate() ? 1 : 0));
};

export interface ConsentScope {
  quote: boolean;
  photo: boolean;
  video: boolean;
  fullName: boolean;
}
type RecordedConsent = Pick<StoryForRules, 'consentAt' | 'withdrawnAt' | 'consentQuote' | 'consentPhoto' | 'consentVideo' | 'consentFullName'>;

/**
 * What saving a consent scope means for the record: the scope may only grow (or be set the first time, or again
 * after a withdrawal) with a fresh staff confirmation, which stamps the record (who / when / how / version).
 * Narrowing needs no confirmation. Returns 'CONFIRMATION_REQUIRED' or whether to stamp.
 */
export const consentChange = (before: RecordedConsent | null, next: ConsentScope, confirmed: boolean): 'CONFIRMATION_REQUIRED' | { stamp: boolean } => {
  const valid = !!before?.consentAt && !before.withdrawnAt;
  const widened = valid
    ? (next.quote && !before!.consentQuote) || (next.photo && !before!.consentPhoto) || (next.video && !before!.consentVideo) || (next.fullName && !before!.consentFullName)
    : next.quote || next.photo || next.video || next.fullName;
  if (widened && !confirmed) return 'CONFIRMATION_REQUIRED';
  return { stamp: confirmed && (!valid || widened) };
};
