import { config } from './config.js';
import { createApp } from './app.js';
import { purgeDeadSessions } from './middleware/auth.js';
import { startScheduler } from './lib/scheduler.js';
import { mailSettings } from './lib/mail/settings.js';
import { startMailIdle, stopMailIdle } from './lib/mail/idle.js';
import './jobs/index.js';
import { getBrand } from './lib/brand/index.js';
import { logLicense, refreshLicense } from './lib/license/index.js';
import { allowSelfOnMailServer } from './lib/stalwart/allowSelf.js';
import { registerTelegramWebhook } from './lib/telegram/client.js';

// Many side effects run fire-and-forget (`void promise`). Node 22 would end the whole API (and every job) on
// one stray rejection; log it with its reason instead and keep serving.
process.on('unhandledRejection', (reason) => {
  console.error('[process] unhandled rejection', reason);
});

// White-label: verify the licence and load the brand before the first request (both are cached afterwards).
logLicense(refreshLicense());
void getBrand();

const server = createApp().listen(config.port, () => {
  console.log(`Triad Vision API listening on http://localhost:${config.port}`);
});

// Slowloris-style protection: do not keep idle or half-open connections around for long.
server.headersTimeout = 20_000;
server.requestTimeout = 60_000;
server.keepAliveTimeout = 10_000;

// Expired and long-revoked sessions are useless; clean them up once an hour.
const cleanup = setInterval(() => {
  purgeDeadSessions().catch((err) => console.error('[sessions] purge failed', err));
}, 60 * 60 * 1000);
cleanup.unref();

const stopJobs = startScheduler();

// Push mail: one IMAP IDLE connection per mailbox (lib/mail/idle.ts); the mail-sync job polls the rest.
if (mailSettings.idleEnabled) void startMailIdle();

// Our own mail server must never ban this container's address (lib/stalwart/allowSelf.ts).
void allowSelfOnMailServer();

// Telegram bot: register the webhook (no-op without TELEGRAM_BOT_TOKEN + TELEGRAM_WEBHOOK_SECRET; logs errors only).
void registerTelegramWebhook().catch(() => undefined);

const shutdown = () => {
  clearInterval(cleanup);
  stopJobs();
  void stopMailIdle().catch(() => undefined);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
