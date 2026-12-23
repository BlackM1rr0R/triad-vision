import { Router } from 'express';
import { config } from '../config.js';
import { audit } from '../lib/audit.js';
import { limiter, notFound } from '../lib/http.js';
import { requireRole } from '../middleware/auth.js';
import { secretEquals } from '../lib/telegram/logic.js';
import { resolveTelegram } from '../lib/telegram/settings.js';
import { createLinkCode, handleUpdate, linkState, unlink } from '../lib/telegram/service.js';

/**
 * Telegram bot (lib/telegram).
 * Client cabinet — mounted at /api/account/telegram (CLIENT only):
 *   GET    /       { available, linked, linkedAt }
 *   POST   /       new one-time code (15 min) → { url } deep link t.me/<bot>?start=<code>
 *   DELETE /       unlink
 * Webhook — mounted at /api/telegram: POST /webhook/:secret (path secret AND X-Telegram-Bot-Api-Secret-Token, constant time).
 */
export const accountTelegramRouter = Router();
accountTelegramRouter.use(requireRole('CLIENT'));

accountTelegramRouter.get('/', async (req, res) => {
  res.json(await linkState(req.user!.id));
});

accountTelegramRouter.post('/', limiter({ windowMs: 10 * 60 * 1000, limit: 10, skip: () => config.isTest }), async (req, res) => {
  const out = await createLinkCode(req.user!.id);
  await audit(req, 'TELEGRAM_LINK_CODE', req.user!.id);
  res.status(201).json(out);
});

accountTelegramRouter.delete('/', async (req, res) => {
  await unlink(req.user!.id);
  await audit(req, 'TELEGRAM_UNLINK', req.user!.id);
  res.json({ ok: true });
});

export const telegramWebhookRouter = Router();

telegramWebhookRouter.post('/webhook/:secret', limiter({ windowMs: 60 * 1000, limit: 300, skip: () => config.isTest }), async (req, res) => {
  const tg = await resolveTelegram();
  const secret = tg.webhookSecret;
  const header = String(req.get('x-telegram-bot-api-secret-token') ?? '');
  // Without a token + secret the endpoint does not exist; a wrong secret looks the same.
  if (!tg.token || !secret || !secretEquals(String(req.params.secret), secret) || !secretEquals(header, secret)) throw notFound();
  try {
    await handleUpdate((req.body ?? {}) as Parameters<typeof handleUpdate>[0]);
  } catch (err) {
    console.warn('[telegram] update failed', err instanceof Error ? err.name : 'error'); // never ask Telegram to retry
  }
  res.json({ ok: true });
});
