import { config } from '../../config.js';

/** Thin Telegram Bot API client (fetch + timeout). Never throws: failures are logged without the token. */
const TIMEOUT_MS = 6000;

const call = async (method: string, payload: Record<string, unknown>): Promise<boolean> => {
  const token = config.telegram.token;
  if (!token) return false;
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
    return res.ok;
  } catch (err) {
    console.warn(`[telegram] ${method} failed: ${err instanceof Error ? err.name : 'error'}`);
    return false;
  } finally {
    clearTimeout(timer);
  }
};

export const sendTelegramMessage = (chatId: string, text: string) =>
  call('sendMessage', { chat_id: chatId, text: text.slice(0, 4000), disable_web_page_preview: true });

/** Webhook URL of this API: https://<api host>/api/telegram/webhook/<secret> (the public site origin proxies /api). */
export const webhookUrl = () => `${config.clientUrl.replace(/\/$/, '')}/api/telegram/webhook/${config.telegram.webhookSecret}`;

/** Idempotent (Telegram replaces an identical webhook); runs at startup when the token and the secret are set. */
export const registerTelegramWebhook = async (): Promise<void> => {
  if (!config.telegram.token || !config.telegram.webhookSecret || config.isTest) return;
  const ok = await call('setWebhook', {
    url: webhookUrl(),
    secret_token: config.telegram.webhookSecret,
    allowed_updates: ['message'],
    drop_pending_updates: false,
  });
  if (ok) console.log('[telegram] webhook registered');
};
