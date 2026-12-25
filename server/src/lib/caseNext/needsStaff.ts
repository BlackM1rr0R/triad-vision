import type { Locale } from '@prisma/client';
import { prisma } from '../../db.js';
import { notifyUser } from '../notifications.js';
import { NEEDS_TEXTS, NOTIFY_CODES, staffActionLabel } from './needsStaffTexts.js';
import { staffActionCases, tabOfCode, type StaffActionCase } from './waiting.js';

/**
 * "A case needs you": when a case enters a state the team has to act on (documents to review, a contract to sign, visa
 * granted → plan the arrival / Cod 95 …) the assigned staff member (the admins when nobody is assigned) gets ONE in-app
 * notification (+ push) per case, step and status. The scan runs every few minutes (jobs/caseNeedsStaff.ts); the key
 * lives in ReminderLog, so restarts, parallel runs and later scans never notify twice.
 *
 * The first scan after the feature is deployed only records the cases that already wait (silent baseline): they are
 * in the daily digest, nobody gets a flood of old cases.
 */

export const NEEDS_TYPE = 'CASE_NEEDS_STAFF';
const KEY_PREFIX = 'case-needs:';
const MAX_PER_RUN = 60;

export const needsKey = (c: Pick<StaffActionCase, 'caseId' | 'code'>, status: string) => `${KEY_PREFIX}${c.caseId}:${c.code}:${status}`.slice(0, 191);

const claim = async (key: string, now: Date) => {
  try {
    await prisma.reminderLog.create({ data: { key, sentAt: now } });
    return true;
  } catch (err) {
    if ((err as { code?: string }).code === 'P2002') return false;
    throw err;
  }
};

const recipientsOf = async (assignedStaffId: string | null) => {
  if (assignedStaffId) {
    const u = await prisma.user.findFirst({ where: { id: assignedStaffId, isActive: true }, select: { id: true, locale: true } });
    if (u) return [u];
  }
  return prisma.user.findMany({ where: { isActive: true, role: { in: ['ADMIN', 'SUPER_ADMIN'] } }, select: { id: true, locale: true } });
};

export const notifyCaseNeedsStaff = async (c: StaffActionCase): Promise<number> => {
  const people = await recipientsOf(c.assignedStaffId);
  for (const p of people) {
    const tx = NEEDS_TEXTS[p.locale as Locale] ?? NEEDS_TEXTS.az;
    await notifyUser(p.id, {
      type: NEEDS_TYPE,
      title: tx.title,
      body: tx.body(c.number, c.clientName, staffActionLabel(c.code, p.locale as Locale)),
      link: `/admin/cases/${c.caseId}?tab=${tabOfCode(c.code)}`,
      caseId: c.caseId,
      email: false, // the daily digest carries the e-mail
    });
  }
  return people.length;
};

/** One scan (job body). Returns the number of cases notified. */
export const runCaseNeedsStaff = async (now = new Date()): Promise<number> => {
  // The very first scan ever (marker row, written even when nothing waits) only records; later scans notify.
  const first = await claim(`${KEY_PREFIX}baseline`, now);
  const cases = (await staffActionCases({ id: 'system', role: 'SUPER_ADMIN' }, { now, everyone: true })).filter((c) => NOTIFY_CODES.has(c.code));
  if (!cases.length) return 0;
  const status = new Map((await prisma.case.findMany({ where: { id: { in: cases.map((c) => c.caseId) } }, select: { id: true, status: true } })).map((r) => [r.id, r.status]));
  let sent = 0;
  for (const c of cases) {
    const key = needsKey(c, status.get(c.caseId) ?? '');
    try {
      if (!first && sent >= MAX_PER_RUN) break; // the rest is claimed by the next run
      if (!(await claim(key, now))) continue;
      if (first) continue; // baseline
      await notifyCaseNeedsStaff(c);
      sent++;
    } catch (err) {
      console.error('[job:case-needs-staff] failed for', c.caseId, err);
    }
  }
  return sent;
};
