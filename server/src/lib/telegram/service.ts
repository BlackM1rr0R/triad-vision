import type { Locale } from '@prisma/client';
import { config } from '../../config.js';
import { prisma } from '../../db.js';
import { badRequest, forbidden } from '../http.js';
import { isImpersonating } from '../privacy/impersonationContext.js';
import { sendTelegramMessage } from './client.js';
import { botTexts } from './texts.js';
import { codeExpiry, codeUsable, deepLink, hashLinkCode, newLinkCode, parseCommand, privateChatId } from './logic.js';
import { resolveTelegram, telegramConfigured } from './settings.js';

/** The client's card: availability + whether linked. Read only (no lazy writes). */
export const linkState = async (userId: string) => {
  const row = await prisma.telegramLink.findUnique({ where: { userId }, select: { chatId: true, linkedAt: true } });
  return { available: await telegramConfigured(), linked: !!row?.chatId, linkedAt: row?.chatId ? row.linkedAt : null };
};

/** New one-time code (replaces an older unused one) → deep link. Only for an own, non-impersonated session. */
export const createLinkCode = async (userId: string) => {
  if (isImpersonating()) throw forbidden('IMPERSONATION_READ_ONLY');
  const tg = await resolveTelegram();
  if (!tg.token || !tg.username) throw badRequest('TELEGRAM_UNAVAILABLE');
  const code = newLinkCode();
  const expiresAt = codeExpiry();
  await prisma.telegramLink.upsert({
    where: { userId },
    create: { userId, codeHash: hashLinkCode(code), codeExpiresAt: expiresAt },
    update: { codeHash: hashLinkCode(code), codeExpiresAt: expiresAt },
  });
  return { url: deepLink(tg.username, code), expiresAt };
};

export const unlink = async (userId: string) => {
  if (isImpersonating()) throw forbidden('IMPERSONATION_READ_ONLY');
  await prisma.telegramLink.deleteMany({ where: { userId } });
};

/**
 * Notification mirror: title + body + link to the user's chat. Fire-and-forget, never throws, no-op without a token,
 * for an impersonated session and for users without a link.
 */
export const telegramNotify = async (userId: string, msg: { title: string; body: string; link?: string | null }): Promise<void> => {
  try {
    if (isImpersonating() || !(await resolveTelegram()).token) return;
    const row = await prisma.telegramLink.findUnique({ where: { userId }, select: { chatId: true } });
    if (!row?.chatId) return;
    const url = msg.link ? `\n\n${config.clientUrl.replace(/\/$/, '')}${msg.link}` : '';
    await sendTelegramMessage(row.chatId, `${msg.title}\n\n${msg.body}${url}`);
  } catch (err) {
    console.warn('[telegram] notify failed', err instanceof Error ? err.name : 'error');
  }
};

interface Update {
  message?: { chat?: { id?: unknown; type?: unknown }; text?: string };
}

const localeOf = async (userId: string): Promise<Locale> => (await prisma.user.findUnique({ where: { id: userId }, select: { locale: true } }))?.locale ?? 'az';

/** One Telegram update (already authenticated by the webhook secret). Returns nothing; every failure is swallowed. */
export const handleUpdate = async (update: Update): Promise<void> => {
  const chatId = privateChatId(update.message?.chat);
  if (!chatId) return;
  const cmd = parseCommand(update.message?.text);
  const link = await prisma.telegramLink.findUnique({ where: { chatId }, select: { userId: true } });
  const loc: Locale = link ? await localeOf(link.userId) : 'az';
  const T = botTexts[loc];

  if (cmd.cmd === 'start') {
    if (!cmd.code) return void (await sendTelegramMessage(chatId, link ? T.help : T.badCode));
    const row = await prisma.telegramLink.findUnique({ where: { codeHash: hashLinkCode(cmd.code) } });
    if (!row || !codeUsable(row.codeExpiresAt)) return void (await sendTelegramMessage(chatId, T.badCode));
    // single use: the code is cleared in the same update; the chat moves to this account (one chat = one account)
    await prisma.telegramLink.deleteMany({ where: { chatId, NOT: { id: row.id } } });
    const { count } = await prisma.telegramLink.updateMany({ where: { id: row.id, codeHash: row.codeHash }, data: { chatId, linkedAt: new Date(), codeHash: null, codeExpiresAt: null } });
    if (!count) return void (await sendTelegramMessage(chatId, T.badCode));
    return void (await sendTelegramMessage(chatId, botTexts[await localeOf(row.userId)].linked));
  }

  if (!link) return void (await sendTelegramMessage(chatId, T.notLinked));

  if (cmd.cmd === 'stop') {
    await prisma.telegramLink.deleteMany({ where: { chatId } });
    return void (await sendTelegramMessage(chatId, T.stopped));
  }

  if (cmd.cmd === 'status') {
    // Only the case number and the localized status: no employer, no staff notes (client-facing rules).
    const cases = await prisma.case.findMany({ where: { clientId: link.userId }, orderBy: { createdAt: 'desc' }, take: 3, select: { number: true, status: true } });
    if (!cases.length) return void (await sendTelegramMessage(chatId, T.noCase));
    return void (await sendTelegramMessage(chatId, `${T.statusHead}\n${cases.map((c) => `${c.number}: ${T.status[c.status]}`).join('\n')}`));
  }

  await sendTelegramMessage(chatId, T.help);
};
