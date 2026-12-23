import type { CaseStatus } from '@prisma/client';

/**
 * Mentor programme — pure logic. A client whose visa was approved (CaseStatus APPROVED; "arrived" = the arrival plan
 * reached COMPLETED) may offer to help others. Contact details are shown to the other side only after an accept.
 */
export const BIO_MAX = 300;
export const MESSAGE_MAX = 300;
export const MAX_PENDING_PER_MENTEE = 3;
export const CONTACT_KINDS = ['PHONE', 'WHATSAPP', 'TELEGRAM'] as const;
export type ContactKind = (typeof CONTACT_KINDS)[number];
export const REQUEST_STATUSES = ['PENDING', 'ACCEPTED', 'DECLINED'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

/** Case statuses that make a client eligible: the visa is granted (APPROVED is the last "granted" status; later life is the arrival plan). */
export const ELIGIBLE_STATUSES: readonly CaseStatus[] = ['APPROVED'];

export const isEligible = (f: { statuses: readonly CaseStatus[]; arrivalCompleted?: boolean }) =>
  !!f.arrivalCompleted || f.statuses.some((s) => ELIGIBLE_STATUSES.includes(s));

/** "Aysel K." — first name + surname initial, nothing else. */
export const displayName = (firstName: string, lastName: string) => {
  const first = firstName.trim().split(/\s+/)[0] ?? '';
  const initial = [...lastName.trim()][0];
  return initial ? `${first} ${initial.toUpperCase()}.` : first;
};

const PHONE_RE = /^\+?[0-9][0-9\s\-()]{5,18}[0-9]$/;
const TG_RE = /^@?[A-Za-z][A-Za-z0-9_]{4,31}$/;

/** Validates and normalises the contact the mentor typed; null = invalid. */
export const normalizeContact = (kind: ContactKind, raw: string): string | null => {
  const s = raw.trim();
  if (kind === 'TELEGRAM') return TG_RE.test(s) ? `@${s.replace(/^@/, '')}` : null;
  return PHONE_RE.test(s) ? s.replace(/\s+/g, ' ') : null;
};

export const cleanText = (raw: string, max: number) => raw.replace(/\s+/g, ' ').trim().slice(0, max);

/** A new request is allowed? Returns the refusal code or null. */
export const requestRefusal = (f: { self: boolean; mentorActive: boolean; pending: number; duplicate: boolean }): string | null => {
  if (f.self) return 'MENTOR_SELF';
  if (!f.mentorActive) return 'MENTOR_NOT_FOUND';
  if (f.duplicate) return 'REQUEST_EXISTS';
  if (f.pending >= MAX_PENDING_PER_MENTEE) return 'TOO_MANY_PENDING';
  return null;
};
