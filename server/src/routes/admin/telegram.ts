import { Router } from 'express';
import { z } from 'zod';
import { audit } from '../../lib/audit.js';
import { config } from '../../config.js';
import { badRequest, limiter, parse } from '../../lib/http.js';
import { setTelegramWebhook, telegramApi } from '../../lib/telegram/client.js';
import {
  clearStoredTelegram,
  maskToken,
  newWebhookSecret,
  readStoredTelegram,
  resolveTelegram,
  storeTelegram,
} from '../../lib/telegram/settings.js';

/**
 * System → Telegram (SUPER_ADMIN, mounted at /api/admin/telegram): the owner pastes the BotFather token; the
 * server validates it with getMe, picks the username, generates the webhook secret and registers the webhook.
 * The token is never returned (only a masked hint). Environment variables, when set, win and lock the page.
 */
export const adminTelegramRouter = Router();

const TOKEN_RE = /^\d{5,15}:[A-Za-z0-9_-]{30,60}$/;

interface WebhookInfo {
  url?: string;
  pending_update_count?: number;
  last_error_date?: number;
  last_error_message?: string;
}

const statusView = async () => {
  const t = await resolveTelegram();
  if (!t.token) return { connected: false, source: null, username: null, tokenHint: null, webhook: null, connectedAt: null };
  const stored = t.source === 'db' ? await readStoredTelegram() : null;
  const info = await telegramApi<WebhookInfo>(t.token, 'getWebhookInfo');
  const w = info.result;
  return {
    connected: true,
    source: t.source,
    username: t.username || null,
    tokenHint: maskToken(t.token),
    connectedAt: stored?.connectedAt ?? null,
    webhook: info.ok
      ? {
          registered: !!w?.url,
          pending: w?.pending_update_count ?? 0,
          lastError: w?.last_error_message ? String(w.last_error_message).slice(0, 200) : null,
          lastErrorAt: w?.last_error_date ? new Date(w.last_error_date * 1000).toISOString() : null,
        }
      : null,
    unreachable: !info.ok,
  };
};

adminTelegramRouter.get('/', async (_req, res) => {
  res.json(await statusView());
});

// "Yoxla": the same read (getWebhookInfo) on demand.
adminTelegramRouter.post('/check', limiter({ windowMs: 60_000, limit: 20, skip: () => config.isTest }), async (_req, res) => {
  res.json(await statusView());
});

const connectSchema = z.object({ token: z.string().trim().min(10).max(200) });

adminTelegramRouter.put('/', limiter({ windowMs: 10 * 60_000, limit: 15, skip: () => config.isTest }), async (req, res) => {
  const { token } = parse(connectSchema, req.body);
  if ((await resolveTelegram()).source === 'env') throw badRequest('TELEGRAM_ENV_LOCKED');
  if (!TOKEN_RE.test(token)) throw badRequest('TELEGRAM_TOKEN_INVALID');
  const me = await telegramApi<{ username?: string; is_bot?: boolean }>(token, 'getMe');
  if (me.error === 'network') throw badRequest('TELEGRAM_UNREACHABLE');
  if (!me.ok || !me.result?.username) throw badRequest('TELEGRAM_TOKEN_REJECTED');
  const secret = newWebhookSecret();
  const hook = await setTelegramWebhook(token, secret);
  if (!hook.ok) throw badRequest(hook.error === 'network' ? 'TELEGRAM_UNREACHABLE' : 'TELEGRAM_WEBHOOK_FAILED');
  await storeTelegram({ token, username: me.result.username, webhookSecret: secret });
  await audit(req, 'TELEGRAM_BOT_CONNECTED', me.result.username, { username: me.result.username });
  res.json(await statusView());
});

adminTelegramRouter.delete('/', async (req, res) => {
  const t = await resolveTelegram();
  if (t.source === 'env') throw badRequest('TELEGRAM_ENV_LOCKED');
  if (t.token) await telegramApi(t.token, 'deleteWebhook', { drop_pending_updates: false });
  await clearStoredTelegram();
  await audit(req, 'TELEGRAM_BOT_DISCONNECTED', t.username || undefined);
  res.json(await statusView());
});
