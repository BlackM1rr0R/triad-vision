import type { Locale } from '@prisma/client';
import { prisma } from '../../db.js';
import { notifyUser } from '../notifications.js';
import { can } from '../access/api.js';

/**
 * Appointment day (jobs/appointmentPassed.ts, every 15 min): once the recorded embassy appointment time has passed and
 * the case is still APPOINTMENT_SCHEDULED, the assigned staff member (unassigned: every active staff member who may
 * edit cases) is asked "were the documents handed in?". The notification opens the case with a one-click confirm of
 * the existing "Səfirliyə təqdim edildi" transition (MARK_LODGED, `?confirm=lodged`); nothing moves without that click.
 * Idempotent: one notification per case and appointment time (ReminderLog key).
 */

/** Appointments further back than this are not asked about any more (the today queue still lists them). */
const LOOKBACK_MS = 14 * 24 * 3600 * 1000;

export const APPOINTMENT_PASSED_TEXT: Record<Locale, { title: (n: string) => string; body: (n: string) => string }> = {
  az: { title: (n) => `${n}: səfirlik görüşü bu gün idi — sənədlər təqdim edildimi?`, body: (n) => `${n} müraciətinin səfirlik görüşü vaxtı keçdi. Sənədlər səfirliyə təqdim edilibsə, «Səfirliyə təqdim edildi» ilə təsdiqləyin.` },
  de: { title: (n) => `${n}: Botschaftstermin war heute — Unterlagen eingereicht?`, body: (n) => `Der Botschaftstermin von ${n} ist vorbei. Wenn die Unterlagen eingereicht wurden, bestätigen Sie es mit „Bei der Botschaft eingereicht“.` },
  en: { title: (n) => `${n}: the embassy appointment was today — were the documents handed in?`, body: (n) => `The embassy appointment of ${n} has passed. If the documents were handed in, confirm it with “Lodged at the embassy”.` },
  ru: { title: (n) => `${n}: сегодня был приём в посольстве — документы поданы?`, body: (n) => `Время приёма в посольстве по ${n} прошло. Если документы поданы, подтвердите это кнопкой «Подано в посольство».` },
};

export const appointmentPassedKey = (caseId: string, at: Date) => `appt-passed:${caseId}:${at.toISOString()}`;

const claim = async (key: string, now: Date) => {
  try {
    await prisma.reminderLog.create({ data: { key: key.slice(0, 191), sentAt: now } });
    return true;
  } catch (err) {
    if ((err as { code?: string }).code === 'P2002') return false;
    throw err;
  }
};

/** Staff who are asked when the case has no assignee: active staff allowed to edit cases. */
const caseEditors = async () => {
  const staff = await prisma.user.findMany({ where: { role: { in: ['STAFF', 'ADMIN', 'SUPER_ADMIN'] }, isActive: true }, select: { id: true, role: true } });
  const out: string[] = [];
  for (const u of staff) if (await can(u, 'cases', 'edit')) out.push(u.id);
  return out;
};

export const runAppointmentPassed = async (now = new Date()) => {
  const cases = await prisma.case.findMany({
    where: { status: 'APPOINTMENT_SCHEDULED', appointmentAt: { lte: now, gte: new Date(now.getTime() - LOOKBACK_MS) } },
    select: { id: true, number: true, appointmentAt: true, assignedStaff: { select: { id: true, isActive: true } } },
    take: 200,
  });
  let sent = 0;
  let editors: string[] | null = null;
  for (const c of cases) {
    if (!(await claim(appointmentPassedKey(c.id, c.appointmentAt!), now))) continue;
    const to = c.assignedStaff?.isActive ? [c.assignedStaff.id] : (editors ??= await caseEditors());
    const users = await prisma.user.findMany({ where: { id: { in: to } }, select: { id: true, locale: true } });
    for (const u of users) {
      const t = APPOINTMENT_PASSED_TEXT[u.locale] ?? APPOINTMENT_PASSED_TEXT.az;
      await notifyUser(u.id, { type: 'APPOINTMENT_PASSED', title: t.title(c.number), body: t.body(c.number), link: `/admin/cases/${c.id}?confirm=lodged`, caseId: c.id, email: false }).catch(() => undefined);
    }
    sent++;
  }
  return { sent };
};
