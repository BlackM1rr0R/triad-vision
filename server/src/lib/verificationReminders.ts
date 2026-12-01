import type { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { sendVerificationEmail } from './emailVerification.js';

/** A user gets at most one verification e-mail (registration or reminder) per 24 hours from staff reminders. */
export const REMINDER_COOLDOWN_MS = 24 * 60 * 60 * 1000;
/** One bulk run sends at most this many e-mails (the rest stay for the next run). */
export const BULK_REMINDER_LIMIT = 500;

/** Pure: true while the last verification e-mail is younger than the cooldown. */
export const withinCooldown = (lastSentAt: Date | null | undefined, now = new Date()): boolean =>
  !!lastSentAt && now.getTime() - lastSentAt.getTime() < REMINDER_COOLDOWN_MS;

export type ReminderOutcome = 'sent' | 'cooldown' | 'skipped';

/** Sends one reminder when the user is an active, unverified client and none went out in the last 24 h. */
export const remindUser = async (userId: string): Promise<ReminderOutcome> => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, isActive: true, emailVerifiedAt: true, mergedIntoId: true } });
  if (!user || user.role !== 'CLIENT' || !user.isActive || user.emailVerifiedAt || user.mergedIntoId) return 'skipped';
  // E-mail change tokens (newEmail set) are a separate flow and do not count.
  const last = await prisma.emailVerificationToken.findFirst({ where: { userId, newEmail: null }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
  if (withinCooldown(last?.createdAt)) return 'cooldown';
  await sendVerificationEmail(userId);
  return 'sent';
};

/** Reminds every unverified active client matching `where` (already scoped by the caller). */
export const remindMany = async (where: Prisma.UserWhereInput) => {
  const ids = await prisma.user.findMany({
    where: { AND: [where, { role: 'CLIENT', isActive: true, emailVerifiedAt: null, mergedIntoId: null }] },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
    take: BULK_REMINDER_LIMIT,
  });
  const result = { sent: 0, cooldown: 0, skipped: 0 };
  for (const { id } of ids) result[await remindUser(id)] += 1;
  return result;
};
