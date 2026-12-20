import type { TFunction } from 'i18next';
import i18n from 'i18next';
import { errorCode } from '@/lib/api';

/** German partner firms (server lib/partnerFirms): shared types and helpers of the portal, cabinet and staff panels. */

export type CandidateStatus = 'NEW' | 'SHORTLISTED' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN';
export type InterviewMode = 'VIDEO' | 'IN_PERSON';
export type InterviewStatus = 'OPEN' | 'BOOKED' | 'CANCELLED';

export interface FirmInterview {
  id: string;
  mode: InterviewMode;
  meetingUrl: string | null;
  location: string | null;
  minutes: number;
  note: string | null;
  slots: string[];
  status: InterviewStatus;
  startsAt: string | null;
  cancelReason: string | null;
  createdByKind?: 'PARTNER' | 'STAFF';
}

export interface SlotDraft {
  day: string;
  time: string;
}

const INTL: Record<string, string> = { az: 'az-Latn-AZ', de: 'de-DE', en: 'en-GB', ru: 'ru-RU', tr: 'tr-TR', uk: 'uk-UA' };
const intl = (lang: string) => INTL[lang.slice(0, 2)] ?? 'en-GB';

/** "12 Jan 2027, 10:30" in German time (interviews are planned in Europe/Berlin). */
export const fmtBerlin = (iso: string, lang: string) =>
  new Intl.DateTimeFormat(intl(lang), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' }).format(new Date(iso));

/** The same instant in the reader's own zone (the candidate may live in Baku, Lahore, Lagos …). */
export const fmtLocal = (iso: string, lang: string) => new Intl.DateTimeFormat(intl(lang), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

/** A proposal's empty slot row: next week, 10:00. */
export const emptySlot = (offsetDays = 7): SlotDraft => ({ day: new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10), time: '10:00' });

/** Error text of a failed request (partnerFirms.errors.<CODE>, else the generic one). */
export const firmError = (t: TFunction, err: unknown) => {
  const code = errorCode(err);
  return code && i18n.exists(`partnerFirms.errors.${code}`) ? t(`partnerFirms.errors.${code}`) : t('partnerFirms.errors.generic');
};

export const statusTone: Record<CandidateStatus, string> = {
  NEW: 'bg-info-bg text-info-fg',
  SHORTLISTED: 'bg-warning-bg text-warning-fg',
  ACCEPTED: 'bg-success-bg text-success-fg',
  REJECTED: 'bg-danger-bg text-danger-fg',
  WITHDRAWN: 'bg-sunken text-muted',
};
