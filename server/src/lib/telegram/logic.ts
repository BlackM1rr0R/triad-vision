import crypto from 'node:crypto';
import { config } from '../../config.js';

/**
 * Telegram bot (free notifications + /status) — pure logic: link code, command parsing, secret compare.
 * Without TELEGRAM_BOT_TOKEN every Telegram feature is a silent no-op.
 */
export const CODE_TTL_MIN = 15;
/** Telegram allows A-Z a-z 0-9 _ - (max 64) in the /start parameter. */
export const CODE_RE = /^[A-Za-z0-9_-]{24,64}$/;

export const telegramConfigured = () => !!(config.telegram.token && config.telegram.username);

export const newLinkCode = () => crypto.randomBytes(18).toString('base64url'); // 24 characters
export const hashLinkCode = (code: string) => crypto.createHash('sha256').update(code, 'utf8').digest('hex');
export const codeExpiry = (now = new Date()) => new Date(now.getTime() + CODE_TTL_MIN * 60_000);
/** A code is usable only before its expiry (a used code is cleared from the row, so it never matches again). */
export const codeUsable = (expiresAt: Date | null | undefined, now = new Date()) => !!expiresAt && expiresAt.getTime() > now.getTime();
export const deepLink = (username: string, code: string) => `https://t.me/${username.replace(/^@/, '')}?start=${code}`;

/** Constant-time string compare (length differences leak nothing useful: both sides are hashed first). */
export const secretEquals = (a: string, b: string) => {
  const ha = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hb = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(ha, hb) && a.length > 0 && b.length > 0;
};

export type BotCommand = { cmd: 'start'; code: string | null } | { cmd: 'status' } | { cmd: 'stop' } | { cmd: 'help' };

/** "/start abc", "/start@MyBot abc", "/STATUS", "/stop" → command; anything else → help. */
export const parseCommand = (text: string | undefined | null): BotCommand => {
  const m = /^\/([A-Za-z]+)(?:@[A-Za-z0-9_]+)?(?:\s+(\S+))?/.exec((text ?? '').trim());
  if (!m) return { cmd: 'help' };
  const name = m[1].toLowerCase();
  if (name === 'start') return { cmd: 'start', code: m[2] && CODE_RE.test(m[2]) ? m[2] : null };
  if (name === 'status') return { cmd: 'status' };
  if (name === 'stop') return { cmd: 'stop' };
  return { cmd: 'help' };
};

/** Only a private chat with a positive numeric id may be linked (never a group or channel). */
export const privateChatId = (chat: { id?: unknown; type?: unknown } | undefined): string | null =>
  chat && chat.type === 'private' && typeof chat.id === 'number' && Number.isSafeInteger(chat.id) && chat.id > 0 ? String(chat.id) : null;
