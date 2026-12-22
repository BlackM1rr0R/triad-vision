import type { CaseStatus } from '@prisma/client';
import { config } from '../../config.js';
import { prisma } from '../../db.js';
import { notifyUser } from '../notifications.js';
import { isImpersonating } from '../privacy/impersonationContext.js';
import { PULSE_COOLDOWN_DAYS, PULSE_SETTING_KEY, milestoneFor, pulseSkipReason } from './logic.js';
import { pulseTexts } from './texts.js';

/**
 * Short stage survey ("pulse"): 2 questions (1–5 "Razı qaldınızmı?" + optional "Nə çətin idi?") after the milestones
 * CONTRACT_SIGNED, EMBASSY_REVIEW and APPOINTMENT_SCHEDULED. One row per case and milestone (unique), delivered as
 * an in-app notification only (never e-mail, no reminder), skipped when the client got any survey / pulse in the
 * last 7 days, never while impersonating, and switched off with Setting `stagePulse` { enabled: false } (default on).
 */

const DAY = 24 * 60 * 60 * 1000;

export const pulseEnabled = async () => {
  const row = await prisma.setting.findUnique({ where: { key: PULSE_SETTING_KEY } });
  return (row?.value as { enabled?: boolean } | null)?.enabled !== false;
};

export const createPulseForCase = async (caseId: string, status: CaseStatus, now = new Date()) => {
  const milestone = milestoneFor(status);
  if (!milestone) return null;
  const c = await prisma.case.findUnique({
    where: { id: caseId },
    select: { id: true, clientId: true, status: true, parentCaseId: true, assignedStaffId: true, client: { select: { isActive: true, role: true, firstName: true, locale: true } } },
  });
  if (!c || c.status !== status || !c.client) return null;
  const since = new Date(now.getTime() - PULSE_COOLDOWN_DAYS * DAY);
  const [existing, surveys, pulses, enabled] = await Promise.all([
    prisma.stagePulse.findUnique({ where: { caseId_milestone: { caseId, milestone } }, select: { id: true } }),
    prisma.satisfactionSurvey.findMany({ where: { clientId: c.clientId, sentAt: { gt: since } }, select: { sentAt: true } }),
    prisma.stagePulse.findMany({ where: { clientId: c.clientId, sentAt: { gt: since } }, select: { sentAt: true } }),
    pulseEnabled(),
  ]);
  const skip = pulseSkipReason({
    milestone,
    enabled,
    impersonating: isImpersonating(),
    isChildCase: !!c.parentCaseId,
    clientActive: c.client.isActive,
    clientIsClient: c.client.role === 'CLIENT',
    alreadySentForMilestone: !!existing,
    recentSentAt: [...surveys, ...pulses].map((r) => r.sentAt),
    now,
  });
  if (skip) return null;
  try {
    const pulse = await prisma.stagePulse.create({ data: { caseId, clientId: c.clientId, staffId: c.assignedStaffId, milestone, sentAt: now } });
    const tx = pulseTexts(c.client.locale);
    await notifyUser(c.clientId, { type: 'PULSE', title: tx.title, body: tx.body(c.client.firstName), link: '/account', caseId, email: false });
    return pulse;
  } catch (err) {
    if ((err as { code?: string }).code === 'P2002') return null; // concurrent transition
    throw err;
  }
};

/** Fire-and-forget hook for caseFlow: never throws, never blocks the transition. */
export const pulseOnCaseStatus = async (caseId: string, status: CaseStatus) => {
  try {
    await createPulseForCase(caseId, status);
  } catch (err) {
    if (!config.isTest) console.error('[pulse] could not create the pulse', caseId, err);
  }
};
