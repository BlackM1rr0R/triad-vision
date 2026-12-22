import type { Locale } from '@prisma/client';
import { prisma } from '../../db.js';
import { notifyUser } from '../notifications.js';

/**
 * In-app notice to the admins (ADMIN / SUPER_ADMIN — who can open Admin → Dublikatlar) when a NEW pair with a high
 * score is stored (registration scan, profile change, nightly scan). Once per pair: a ReminderLog claim
 * `dup-pair:<a>|<b>` (a pair removed and found again later is not announced twice). Staff only, never the client.
 */
export const HIGH_SCORE = 90;
/** At most this many notices per scan (a first full scan must not flood the bell); the rest are on the page. */
export const MAX_NOTICES_PER_SCAN = 20;

const TEXT: Record<Locale, { title: string; body: (score: number) => string }> = {
  az: { title: 'Ehtimal olunan dublikat müştəri', body: (s) => `İki müştəri hesabı çox oxşardır (bal ${s}). Dublikatlar səhifəsində yoxlayın.` },
  de: { title: 'Wahrscheinliches Kunden-Duplikat', body: (s) => `Zwei Kundenkonten sind sehr ähnlich (Punktzahl ${s}). Bitte auf der Seite Duplikate prüfen.` },
  en: { title: 'Likely duplicate client', body: (s) => `Two client accounts look very similar (score ${s}). Please check them on the Duplicates page.` },
  ru: { title: 'Вероятный дубликат клиента', body: (s) => `Два аккаунта клиентов очень похожи (балл ${s}). Проверьте на странице «Дубликаты».` },
};

export const pairNoticeKey = (a: string, b: string) => `dup-pair:${a}|${b}`.slice(0, 191);

export const notifyHighScorePairs = async (pairs: { userAId: string; userBId: string; score: number }[]) => {
  const high = pairs.filter((p) => p.score >= HIGH_SCORE).sort((x, y) => y.score - x.score).slice(0, MAX_NOTICES_PER_SCAN);
  if (!high.length) return 0;
  const admins = await prisma.user.findMany({ where: { role: { in: ['ADMIN', 'SUPER_ADMIN'] }, isActive: true }, select: { id: true, locale: true } });
  let sent = 0;
  for (const p of high) {
    const claimed = await prisma.reminderLog.create({ data: { key: pairNoticeKey(p.userAId, p.userBId) } }).then(() => true).catch(() => false);
    if (!claimed) continue;
    for (const a of admins) {
      const t = TEXT[a.locale as Locale] ?? TEXT.az;
      await notifyUser(a.id, { type: 'DUPLICATE_PAIR', title: t.title, body: t.body(p.score), link: `/admin/duplicates?a=${encodeURIComponent(p.userAId)}&b=${encodeURIComponent(p.userBId)}`, email: false }).catch(() => undefined);
    }
    sent++;
  }
  return sent;
};
