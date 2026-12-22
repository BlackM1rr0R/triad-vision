import { prisma } from '../db.js';
import { registerJob } from '../lib/scheduler.js';
import { notifyPlanClient, notifyPlanStaff, planInclude, responsibleStaff } from '../lib/arrival/core.js';
import { claimReminder } from './reminders.js';
import { notifyUser } from '../lib/notifications.js';
import { ANMELDUNG_REMINDER_DAYS, ANMELDUNG_REMINDER_MAX_DAYS, ANMELDUNG_TEXTS, anmeldungReminderDue, stepItemId } from '../lib/firstWeeks/index.js';

/**
 * Arrival reminders, run hourly:
 *  - 48 h and 6 h before the arrival time → the client and the responsible staff member (once each;
 *    the ReminderLog key carries the arrival time, so a changed flight gets fresh reminders);
 *  - a SUBMITTED plan nobody touched for 2 days → every ADMIN+, at most once a day;
 *  - the Anmeldung still not ticked in "Almaniyada ilk 30 gün" 14 days after the arrival → one gentle reminder to the
 *    client (once per case, ReminderLog `anmeldung-14d:<caseId>`; arrivals older than 45 days are skipped).
 * Each function takes `now` so tests can drive time.
 */

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
export const STALE_DAYS = 2;

const safe = (p: Promise<unknown>) => p.catch((e) => console.error('[job:arrival] notification failed', e));

export const runArrivalReminders = async (now = new Date()) => {
  const plans = await prisma.arrivalPlan.findMany({
    where: { status: { in: ['SUBMITTED', 'CONFIRMED'] }, arrivalTime: { gt: now, lte: new Date(now.getTime() + 48 * HOUR) } },
    include: planInclude,
  });
  let sent = 0;
  for (const p of plans) {
    const left = p.arrivalTime!.getTime() - now.getTime();
    // Inside the last 6 hours only the 6 h reminder goes out (a late 48 h one would be noise).
    const kind = left <= 6 * HOUR ? '6h' : '48h';
    if (!(await claimReminder(`arrival-${kind}:${p.id}:${p.arrivalTime!.toISOString()}`, now))) continue;
    const staff = await responsibleStaff(p);
    await Promise.all([
      safe(notifyPlanClient(p, kind === '6h' ? 'REMINDER_6H' : 'REMINDER_48H')),
      staff ? safe(notifyPlanStaff(p, kind === '6h' ? 'STAFF_REMINDER_6H' : 'STAFF_REMINDER_48H', [staff.id])) : Promise.resolve(),
    ]);
    sent++;
  }
  return sent;
};

export const runStaleArrivalReminders = async (now = new Date()) => {
  const plans = await prisma.arrivalPlan.findMany({
    where: { status: 'SUBMITTED', updatedAt: { lte: new Date(now.getTime() - STALE_DAYS * DAY) } },
    include: planInclude,
  });
  const day = now.toISOString().slice(0, 10);
  let sent = 0;
  for (const p of plans) {
    if (!(await claimReminder(`arrival-stale:${p.id}:${day}`, now))) continue;
    await safe(notifyPlanStaff(p, 'STALE', 'admins'));
    sent++;
  }
  return sent;
};

export const runAnmeldungReminders = async (now = new Date()) => {
  const arrivals = await prisma.arrivalFollowUp.findMany({
    where: {
      arrivedAt: { lte: new Date(now.getTime() - ANMELDUNG_REMINDER_DAYS * DAY), gte: new Date(now.getTime() - ANMELDUNG_REMINDER_MAX_DAYS * DAY) },
      leftJobAt: null,
    },
    select: { caseId: true, clientId: true, arrivedAt: true },
  });
  if (!arrivals.length) return 0;
  const ticked = new Set(
    (
      await prisma.learnerProgress.findMany({
        where: { userId: { in: arrivals.map((a) => a.clientId) }, area: 'lifeguide', itemId: stepItemId('anmeldung'), completedAt: { not: null } },
        select: { userId: true },
      })
    ).map((r) => r.userId),
  );
  const clients = new Map(
    (await prisma.user.findMany({ where: { id: { in: arrivals.map((a) => a.clientId) }, isActive: true }, select: { id: true, locale: true } })).map((u) => [u.id, u]),
  );
  let sent = 0;
  for (const a of arrivals) {
    const client = clients.get(a.clientId);
    if (!client || !anmeldungReminderDue(a.arrivedAt, ticked.has(a.clientId), now)) continue;
    if (!(await claimReminder(`anmeldung-14d:${a.caseId}`, now))) continue;
    const tx = ANMELDUNG_TEXTS[client.locale] ?? ANMELDUNG_TEXTS.az;
    await safe(notifyUser(client.id, { type: 'ANMELDUNG_REMINDER', title: tx.title, body: tx.body, link: '/account/life-guide', caseId: a.caseId, ctaLabel: tx.cta }));
    sent++;
  }
  return sent;
};

registerJob({
  name: 'arrival-reminders',
  everyMs: HOUR,
  run: async () => {
    await runArrivalReminders();
    await runStaleArrivalReminders();
    await runAnmeldungReminders();
  },
});
