import { zonedToUtc } from '../ics.js';

/**
 * Partner-firm portal rules (pure, unit-tested). German partner firms (ReferralPartner.isReferrer = false) see the
 * candidates linked to them — cases proposed by staff (PartnerCandidate rows) and their own cases (Case.partnerId) —
 * decide on them and propose interview slots the candidate picks in the cabinet.
 *
 * Privacy (same as employer share links, lib/placement/shareLinks.ts): anonymised profile (first name + initial),
 * CV / intro video only when the candidate shares them, document status as titles + state; never passport, phone,
 * e-mail, birth date or address. After ACCEPTED the full name is shown (contacts still go through Triad Vision).
 */

export const CANDIDATE_STATUSES = ['NEW', 'SHORTLISTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN'] as const;
export type CandidateStatus = (typeof CANDIDATE_STATUSES)[number];
export const FIRM_DECISIONS = ['SHORTLISTED', 'ACCEPTED', 'REJECTED'] as const;
export type FirmDecision = (typeof FIRM_DECISIONS)[number];
/** What staff may set (override): any status but NEW. */
export const STAFF_STATUSES = ['SHORTLISTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN'] as const;

export const INTERVIEW_MODES = ['VIDEO', 'IN_PERSON'] as const;
export type InterviewMode = (typeof INTERVIEW_MODES)[number];
export const INTERVIEW_TZ = 'Europe/Berlin';
export const MAX_SLOTS = 5;
export const MIN_NOTICE_MS = 2 * 60 * 60 * 1000;
export const MAX_AHEAD_MS = 120 * 24 * 60 * 60 * 1000;
export const MIN_REASON = 3;

const asStatus = (s: string | null | undefined): CandidateStatus => ((CANDIDATE_STATUSES as readonly string[]).includes(s ?? '') ? (s as CandidateStatus) : 'NEW');

/**
 * Whether the firm may set `next` on a candidate in `current`. Open (NEW / SHORTLISTED) → any decision; a final decision
 * (ACCEPTED / REJECTED) is changed only by staff (override); WITHDRAWN candidates are not visible at all.
 * REJECTED needs a reason.
 */
export const firmDecisionError = (current: string | null | undefined, next: FirmDecision, reason: string | null | undefined): string | null => {
  const cur = asStatus(current);
  if (cur === 'WITHDRAWN') return 'CANDIDATE_NOT_FOUND';
  if (cur === 'ACCEPTED' || cur === 'REJECTED') return 'DECISION_FINAL';
  if (cur === next) return 'DECISION_UNCHANGED';
  if (next === 'REJECTED' && (reason ?? '').trim().length < MIN_REASON) return 'REASON_REQUIRED';
  return null;
};

/** A row is shown to the firm unless staff withdrew the proposal. */
export const visibleToFirm = (status: string | null | undefined) => asStatus(status) !== 'WITHDRAWN';

/** Interviews may be proposed while the candidate is open or accepted (not after a rejection). */
export const canProposeInterview = (status: string | null | undefined) => {
  const s = asStatus(status);
  return s === 'NEW' || s === 'SHORTLISTED' || s === 'ACCEPTED';
};

/** The visa timeline is shown for accepted candidates only. */
export const showsVisaProgress = (status: string | null | undefined) => asStatus(status) === 'ACCEPTED';

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** A German wall time ("2027-01-12" + "10:30", Europe/Berlin) → UTC instant; null when not a real date / time. */
export const berlinInstant = (day: string, time: string): Date | null => {
  const d = DAY.exec(day);
  const t = TIME.exec(time);
  if (!d || !t) return null;
  const [y, m, dd] = [+d[1], +d[2], +d[3]];
  const probe = new Date(Date.UTC(y, m - 1, dd));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== dd) return null;
  return zonedToUtc(y, m, dd, +t[1], +t[2], INTERVIEW_TZ);
};

/**
 * The proposed slots → sorted unique UTC instants, or an error code. 1–5 slots, each at least 2 h ahead and at most
 * 120 days ahead, at least `minutes` apart (no overlapping proposals).
 */
export const normaliseSlots = (slots: { day: string; time: string }[], minutes: number, now = new Date()): { ok: true; slots: Date[] } | { ok: false; code: string } => {
  if (!slots.length || slots.length > MAX_SLOTS) return { ok: false, code: 'SLOTS_COUNT' };
  const out: Date[] = [];
  for (const s of slots) {
    const at = berlinInstant(s.day, s.time);
    if (!at) return { ok: false, code: 'SLOT_INVALID' };
    if (at.getTime() < now.getTime() + MIN_NOTICE_MS) return { ok: false, code: 'SLOT_TOO_SOON' };
    if (at.getTime() > now.getTime() + MAX_AHEAD_MS) return { ok: false, code: 'SLOT_TOO_FAR' };
    out.push(at);
  }
  out.sort((a, b) => a.getTime() - b.getTime());
  for (let i = 1; i < out.length; i++) if (out[i].getTime() - out[i - 1].getTime() < minutes * 60 * 1000) return { ok: false, code: 'SLOTS_OVERLAP' };
  return { ok: true, slots: out };
};

/** Stored slots (JSON string[]) → instants (invalid entries dropped). */
export const slotsOf = (raw: unknown): Date[] =>
  (Array.isArray(raw) ? raw : []).flatMap((x) => {
    const d = typeof x === 'string' ? new Date(x) : null;
    return d && !Number.isNaN(d.getTime()) ? [d] : [];
  });

/**
 * The candidate's pick: must be one of the proposed slots (same instant), the interview still OPEN and the slot not
 * in the past. Returns the chosen instant or an error code.
 */
export const pickError = (interview: { status: string; slots: unknown }, startsAt: string, now = new Date()): { ok: true; at: Date } | { ok: false; code: string } => {
  if (interview.status !== 'OPEN') return { ok: false, code: 'INTERVIEW_NOT_OPEN' };
  const want = new Date(startsAt);
  if (Number.isNaN(want.getTime())) return { ok: false, code: 'SLOT_INVALID' };
  const hit = slotsOf(interview.slots).find((s) => s.getTime() === want.getTime());
  if (!hit) return { ok: false, code: 'SLOT_NOT_OFFERED' };
  if (hit.getTime() <= now.getTime()) return { ok: false, code: 'SLOT_PASSED' };
  return { ok: true, at: hit };
};

/** First name + initial ("Aysel M."), full name only after the firm accepted the candidate. */
export const firmCandidateName = (u: { firstName: string; lastName: string }, status: string | null | undefined) => {
  const first = u.firstName.trim();
  const last = u.lastName.trim();
  if (asStatus(status) === 'ACCEPTED') return `${first} ${last}`.trim();
  return `${first}${last ? ` ${last[0]!.toUpperCase()}.` : ''}`;
};

/** Meeting links: https only (no javascript: / data: links reach the candidate). */
export const safeMeetingUrl = (url: string | null | undefined) => {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
};
