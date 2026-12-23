import { config } from '../../config.js';
import { resolveTelegram } from './settings.js';

/** Thin Telegram Bot API client (fetch + timeout). Never throws: failures are logged without the token. */
const TIMEOUT_MS = 6000;

export interface TgReply<T = unknown> {
  ok: boolean;
  result?: T;
  description?: string;
  /** 'network' = timeout / unreachable. */
  error?: 'network';
}

/** One Bot API call with an explicit token; never throws and never logs the token. */
export const telegramApi = async <T = unknown>(token: string, method: string, payload: Record<string, unknown> = {}): Promise<TgReply<T>> => {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctl.signal,
    });
    if (!res.ok) console.warn(`[telegram] ${method} failed: HTTP ${res.status}`);
    const body = (await res.json().catch(() => null)) as { ok?: boolean; result?: T; description?: string } | null;
    return { ok: res.ok && body?.ok !== false, result: body?.result, description: body?.description };
  } catch (err) {
    console.warn(`[telegram] ${method} failed: ${err instanceof Error ? err.name : 'error'}`);
    return { ok: false, error: 'network' };
  } finally {
    clearTimeout(timer);
  }
};

const call = async (method: string, payload: Record<string, unknown>): Promise<boolean> => {
  const { token } = await resolveTelegram();
  if (!token) return false;
  return (await telegramApi(token, method, payload)).ok;
};

export const sendTelegramMessage = (chatId: string, text: string) =>
  call('sendMessage', { chat_id: chatId, text: text.slice(0, 4000), disable_web_page_preview: true });

/** Webhook URL of this API: https://<api host>/api/telegram/webhook/<secret> (the public site origin proxies /api). */
export const webhookUrlFor = (secret: string) => `${config.clientUrl.replace(/\/$/, '')}/api/telegram/webhook/${secret}`;

export const setTelegramWebhook = (token: string, secret: string) =>
  telegramApi(token, 'setWebhook', { url: webhookUrlFor(secret), secret_token: secret, allowed_updates: ['message'], drop_pending_updates: false });

/** Idempotent (Telegram replaces an identical webhook); runs at startup when the token and the secret are set. */
export const registerTelegramWebhook = async (): Promise<void> => {
  const t = await resolveTelegram();
  if (!t.token || !t.webhookSecret || config.isTest) return;
  const ok = (await setTelegramWebhook(t.token, t.webhookSecret)).ok;
  if (ok) console.log('[telegram] webhook registered');
};
