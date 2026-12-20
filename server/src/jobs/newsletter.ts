import { registerJob } from '../lib/scheduler.js';
import { TICK_MS } from '../lib/newsletter/logic.js';
import { autoDraft, newsletterTick, purgeSubscribers } from '../lib/newsletter/service.js';
import { notifyStaff } from '../lib/notifications.js';

/**
 * Monthly newsletter (lib/newsletter/service.ts): sends approved issues in small batches (every 30 s); once an hour the
 * draft of a new Baku month is prepared (admins approve it in /admin/newsletter — nothing goes out on its own) and
 * unconfirmed / unsubscribed addresses are purged (DSGVO).
 */
registerJob({
  name: 'newsletter-send',
  everyMs: TICK_MS,
  firstRunAfterMs: 3 * 60 * 1000,
  run: async () => {
    await newsletterTick();
  },
});

registerJob({
  name: 'newsletter-monthly',
  everyMs: 60 * 60 * 1000,
  firstRunAfterMs: 6 * 60 * 1000,
  run: async () => {
    const draft = await autoDraft();
    if (draft) {
      await notifyStaff('Bülleten qaralaması hazırdır', `${draft.month} bülleteninin qaralaması avtomatik hazırlandı. Yoxlayıb təsdiqləyin — təsdiqsiz heç nə göndərilmir.`, {
        link: '/admin/newsletter',
        type: 'NEWSLETTER_DRAFT',
      });
    }
    await purgeSubscribers();
  },
});
