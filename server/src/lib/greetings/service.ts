import { prisma } from '../../db.js';
import { notifyUser } from '../notifications.js';
import { birthdayAge, bakuDay, greetingKey, greetingWindowOpen, isFirstWorkDay, visaAnniversaryYears, type GreetingKind } from './dates.js';
import { GREETING_TEXTS, asGreetingLocale } from './texts.js';

/**
 * Automatic greetings for clients (job jobs/greetings.ts, hourly; sent from 09:00 Baku):
 *   birthday        — User.birthDate
 *   visa anniversary — every full year after the visa approval (APPROVED case, closedAt)
 *   first work day  — EmploymentContract.startDate of the client's case
 * In-app notification + e-mail (notifyUser: the client's e-mail preference applies) in the client's language.
 * Opt-out: User.greetingsOptIn (profile). Idempotent: ReminderLog `greeting:<kind>:<clientId>:<year>` is claimed
 * before sending, and a day's scan is recorded as `greeting-run:<yyyy-mm-dd>` once it finished.
 */

const dayKey = (now: Date) => {
  const d = bakuDay(now);
  return `greeting-run:${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
};

/** Claims a ReminderLog key; false when it was taken already (sent before / by a parallel run). */
const claim = (key: string) =>
  prisma.reminderLog
    .create({ data: { key } })
    .then(() => true)
    .catch(() => false);

const recipientOk = async (userId: string) => {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, isActive: true, greetingsOptIn: true, firstName: true, locale: true } });
  return u && u.role === 'CLIENT' && u.isActive && u.greetingsOptIn ? u : null;
};

const send = async (kind: GreetingKind, userId: string, now: Date, msg: (t: (typeof GREETING_TEXTS)['az'], firstName: string) => { title: string; body: string }) => {
  const u = await recipientOk(userId);
  if (!u) return false;
  if (!(await claim(greetingKey(kind, userId, bakuDay(now).y)))) return false;
  const T = GREETING_TEXTS[asGreetingLocale(u.locale)];
  const m = msg(T, u.firstName);
  await notifyUser(userId, { type: 'GREETING', title: m.title, body: `${m.body}\n\n${T.optOut}`, link: '/account', ctaLabel: T.cta });
  return true;
};

export interface GreetingRunResult {
  skipped?: 'before-window' | 'done-today';
  birthday: number;
  visa: number;
  work: number;
}

export const runGreetings = async (now = new Date(), { force = false } = {}): Promise<GreetingRunResult> => {
  const out: GreetingRunResult = { birthday: 0, visa: 0, work: 0 };
  if (!force && !greetingWindowOpen(now)) return { ...out, skipped: 'before-window' };
  const runKey = dayKey(now);
  if (await prisma.reminderLog.findUnique({ where: { key: runKey } })) return { ...out, skipped: 'done-today' };

  // Birthdays
  const people = await prisma.user.findMany({ where: { role: 'CLIENT', isActive: true, greetingsOptIn: true, birthDate: { not: null } }, select: { id: true, birthDate: true } });
  for (const p of people) {
    if (birthdayAge(p.birthDate, now) === null) continue;
    if (await send('birthday', p.id, now, (T, name) => ({ title: T.birthdayTitle(name), body: T.birthdayBody }))) out.birthday += 1;
  }

  // Visa anniversaries (one per client and year, even with family cases)
  const approved = await prisma.case.findMany({ where: { status: 'APPROVED', closedAt: { not: null } }, select: { clientId: true, closedAt: true }, orderBy: { closedAt: 'asc' } });
  const seen = new Set<string>();
  for (const c of approved) {
    if (seen.has(c.clientId)) continue;
    seen.add(c.clientId); // the first (oldest) approval of the client counts
    const years = visaAnniversaryYears(c.closedAt, now);
    if (years === null) continue;
    if (await send('visa', c.clientId, now, (T) => ({ title: T.visaTitle(years), body: T.visaBody(years) }))) out.visa += 1;
  }

  // First work day
  const from = new Date(now.getTime() - 2 * 86_400_000);
  const to = new Date(now.getTime() + 2 * 86_400_000);
  const contracts = await prisma.employmentContract.findMany({ where: { startDate: { gte: from, lte: to } }, select: { caseId: true, startDate: true, employerName: true } });
  for (const k of contracts) {
    if (!isFirstWorkDay(k.startDate, now)) continue;
    const c = await prisma.case.findUnique({ where: { id: k.caseId }, select: { clientId: true, status: true } });
    if (!c || c.status !== 'APPROVED') continue;
    if (await send('work', c.clientId, now, (T) => ({ title: T.workTitle, body: T.workBody(k.employerName) }))) out.work += 1;
  }

  await claim(runKey);
  return out;
};
