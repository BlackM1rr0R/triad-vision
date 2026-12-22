import type { CaseStatus } from '@prisma/client';

/** Pure rules of the short stage survey ("pulse"). No database access: unit-tested directly. */

export const PULSE_MILESTONES = ['CONTRACT_SIGNED', 'EMBASSY_REVIEW', 'APPOINTMENT_SCHEDULED'] as const;
export type PulseMilestone = (typeof PULSE_MILESTONES)[number];
/** A client who got any survey or pulse within this many days gets no new pulse. */
export const PULSE_COOLDOWN_DAYS = 7;
/** An unanswered pulse stays open (card in the cabinet) this long. */
export const PULSE_OPEN_DAYS = 14;
export const PULSE_COMMENT_MAX = 1000;
export const PULSE_SETTING_KEY = 'stagePulse';
const DAY = 24 * 60 * 60 * 1000;

export const milestoneFor = (status: CaseStatus): PulseMilestone | null => ((PULSE_MILESTONES as readonly string[]).includes(status) ? (status as PulseMilestone) : null);

export interface PulseDecisionInput {
  milestone: PulseMilestone | null;
  enabled: boolean;
  impersonating: boolean;
  /** Family member cases are never asked (the main case is). */
  isChildCase: boolean;
  clientActive: boolean;
  clientIsClient: boolean;
  alreadySentForMilestone: boolean;
  /** sentAt of every survey / pulse already sent to this client. */
  recentSentAt: Date[];
  now: Date;
}

/** Who gets a pulse: see PulseDecisionInput. Returns the reason for skipping, or null when it should be sent. */
export const pulseSkipReason = (i: PulseDecisionInput): string | null => {
  if (!i.milestone) return 'NOT_A_MILESTONE';
  if (!i.enabled) return 'DISABLED';
  if (i.impersonating) return 'IMPERSONATING';
  if (i.isChildCase) return 'CHILD_CASE';
  if (!i.clientActive || !i.clientIsClient) return 'CLIENT_INACTIVE';
  if (i.alreadySentForMilestone) return 'ALREADY_SENT';
  const since = i.now.getTime() - PULSE_COOLDOWN_DAYS * DAY;
  if (i.recentSentAt.some((d) => d.getTime() > since)) return 'COOLDOWN';
  return null;
};

export const pulseOpen = (p: { answeredAt: Date | null; sentAt: Date }, now = new Date()) => !p.answeredAt && now.getTime() - p.sentAt.getTime() <= PULSE_OPEN_DAYS * DAY;

/** Average of the answered scores (1 decimal), null when nobody answered. */
export const pulseAverage = (scores: (number | null)[]) => {
  const v = scores.filter((s): s is number => typeof s === 'number');
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
};
