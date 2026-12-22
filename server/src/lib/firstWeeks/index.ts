import type { Locale } from '@prisma/client';
import { prisma } from '../../db.js';

/**
 * "Almaniyada ilk 30 gün": the client ticks the first errands in the cabinet (LearnerProgress area "lifeguide",
 * item "step:<key>", client lib/lifeGuide.ts GUIDE_STEPS). Here: the read-only staff view on the case page
 * (Gəlişdən sonra tab) and one gentle reminder when the Anmeldung is still not ticked 14 days after the arrival.
 */

/** Same keys and order as the client's GUIDE_STEPS (client/src/lib/lifeGuide.ts). */
export const FIRST30_STEPS = ['sim', 'anmeldung', 'ticket', 'bank', 'krankenkasse', 'steuerid', 'rente', 'rundfunk', 'hausarzt', 'aufenthalt'] as const;
export type First30Step = (typeof FIRST30_STEPS)[number];
export const stepItemId = (key: string) => `step:${key}`;

const DAY = 24 * 60 * 60 * 1000;
/** Days after the arrival when the Anmeldung reminder goes out (the legal limit is 14 days after moving in). */
export const ANMELDUNG_REMINDER_DAYS = 14;
/** Arrivals older than this are never reminded (no reminder flood for old cases on the first deploy). */
export const ANMELDUNG_REMINDER_MAX_DAYS = 45;

export interface First30Row {
  key: First30Step;
  done: boolean;
  doneAt: string | null;
}

/** Rows in guide order from the client's LearnerProgress rows. Unknown item ids are ignored. */
export const first30Rows = (items: { itemId: string; completedAt: Date | null }[]): First30Row[] => {
  const byId = new Map(items.map((i) => [i.itemId, i.completedAt]));
  return FIRST30_STEPS.map((key) => {
    const at = byId.get(stepItemId(key));
    return { key, done: !!at, doneAt: at ? at.toISOString() : null };
  });
};

/** Whether the Anmeldung reminder is due: arrived 14–45 days ago and the step is not ticked. */
export const anmeldungReminderDue = (arrivedAt: Date | null, anmeldungDone: boolean, now: Date) => {
  if (!arrivedAt || anmeldungDone) return false;
  const days = (now.getTime() - arrivedAt.getTime()) / DAY;
  return days >= ANMELDUNG_REMINDER_DAYS && days <= ANMELDUNG_REMINDER_MAX_DAYS;
};

/** Staff view of one case: the arrival date and the first-30-days ticks of the case's client. */
export const first30ForCase = async (caseId: string) => {
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { id: true, clientId: true, status: true } });
  if (!c) return null;
  const [items, follow] = await Promise.all([
    prisma.learnerProgress.findMany({ where: { userId: c.clientId, area: 'lifeguide' }, select: { itemId: true, completedAt: true } }),
    prisma.arrivalFollowUp.findUnique({ where: { caseId: c.id }, select: { arrivedAt: true } }),
  ]);
  const rows = first30Rows(items);
  return {
    arrivedAt: follow?.arrivedAt?.toISOString() ?? null,
    rows,
    done: rows.filter((r) => r.done).length,
    total: rows.length,
  };
};

// ─── Anmeldung reminder texts ─────────────────────────────────────────

export const ANMELDUNG_TEXTS: Record<Locale, { title: string; body: string; cta: string }> = {
  az: {
    title: 'Anmeldung (ünvan qeydiyyatı) etdiniz?',
    body: 'Almaniyaya gəlişinizdən 14 gün keçib. Anmeldung adətən ilk 14 gündə Bürgeramt-da (vətəndaş xidməti) edilir. Etmisinizsə, "Almaniyada ilk 30 gün" siyahısında qeyd edin. Kömək lazımdırsa, menecerinizə yazın.',
    cta: 'Siyahını aç',
  },
  de: {
    title: 'Haben Sie sich schon angemeldet?',
    body: 'Sie sind seit 14 Tagen in Deutschland. Die Anmeldung beim Bürgeramt erfolgt in der Regel in den ersten 14 Tagen. Wenn Sie sie erledigt haben, haken Sie sie in der Liste „Die ersten 30 Tage in Deutschland“ ab. Brauchen Sie Hilfe, schreiben Sie Ihrem Betreuer.',
    cta: 'Liste öffnen',
  },
  en: {
    title: 'Have you done your Anmeldung?',
    body: 'You arrived in Germany 14 days ago. The Anmeldung (address registration) at the Bürgeramt is usually done within the first 14 days. If it is done, tick it in the "First 30 days in Germany" list. If you need help, write to your manager.',
    cta: 'Open the list',
  },
  ru: {
    title: 'Вы уже сделали Anmeldung?',
    body: 'Вы в Германии уже 14 дней. Anmeldung (регистрация по адресу) в Bürgeramt обычно делается в первые 14 дней. Если всё готово, отметьте это в списке «Первые 30 дней в Германии». Нужна помощь — напишите вашему менеджеру.',
    cta: 'Открыть список',
  },
};
