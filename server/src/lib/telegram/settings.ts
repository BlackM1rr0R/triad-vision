import crypto from 'node:crypto';
import { config } from '../../config.js';
import { prisma } from '../../db.js';
import { open, seal } from '../secretBox.js';

/**
 * Telegram bot configuration: environment first (TELEGRAM_BOT_TOKEN / _USERNAME / _WEBHOOK_SECRET), then the
 * DB row set from /admin/system/telegram (Setting 'telegram'; the token is sealed with lib/secretBox and never
 * leaves the server). Cached ~60 s, invalidated on save; no cache in tests.
 */
export const TELEGRAM_SETTING_KEY = 'telegram';
const TTL_MS = 60_000;

export interface TelegramResolved {
  token: string;
  username: string;
  webhookSecret: string;
  source: 'env' | 'db' | null;
}

interface Stored {
  token?: string; // sealed
  username?: string;
  webhookSecret?: string; // sealed
  connectedAt?: string;
}

const EMPTY: TelegramResolved = { token: '', username: '', webhookSecret: '', source: null };
let cache: { at: number; value: TelegramResolved } | null = null;

export const invalidateTelegramConfig = () => {
  cache = null;
};

export const newWebhookSecret = () => crypto.randomBytes(32).toString('base64url');

export const readStoredTelegram = async (): Promise<(TelegramResolved & { connectedAt: string | null }) | null> => {
  const row = await prisma.setting.findUnique({ where: { key: TELEGRAM_SETTING_KEY } });
  const v = (row?.value ?? {}) as Stored;
  const token = open(v.token) ?? '';
  if (!token || !v.username) return null;
  return { token, username: v.username, webhookSecret: open(v.webhookSecret) ?? '', source: 'db', connectedAt: v.connectedAt ?? null };
};

export const storeTelegram = async (s: { token: string; username: string; webhookSecret: string }) => {
  const value = { token: seal(s.token), username: s.username, webhookSecret: seal(s.webhookSecret), connectedAt: new Date().toISOString() };
  await prisma.setting.upsert({ where: { key: TELEGRAM_SETTING_KEY }, create: { key: TELEGRAM_SETTING_KEY, value }, update: { value } });
  invalidateTelegramConfig();
};

export const clearStoredTelegram = async () => {
  await prisma.setting.deleteMany({ where: { key: TELEGRAM_SETTING_KEY } });
  invalidateTelegramConfig();
};

/** Env wins when a token is set there; otherwise the DB row. Never throws. */
export const resolveTelegram = async (): Promise<TelegramResolved> => {
  if (config.telegram.token) return { token: config.telegram.token, username: config.telegram.username, webhookSecret: config.telegram.webhookSecret, source: 'env' };
  if (cache && !config.isTest && Date.now() - cache.at < TTL_MS) return cache.value;
  let value = EMPTY;
  try {
    const s = await readStoredTelegram();
    if (s) value = { token: s.token, username: s.username, webhookSecret: s.webhookSecret, source: 'db' };
  } catch {
    value = EMPTY;
  }
  cache = { at: Date.now(), value };
  return value;
};

export const telegramConfigured = async () => {
  const t = await resolveTelegram();
  return !!(t.token && t.username);
};

/** /** Hint only: the last 4 characters. */
export const maskToken = (token: string) => (token.length > 8 ? `•••• ${token.slice(-4)}` : '••••');
