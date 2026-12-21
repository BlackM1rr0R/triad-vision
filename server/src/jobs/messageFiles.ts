import { registerJob } from '../lib/scheduler.js';
import { sweepMessageDrafts, sweepMessageFileOrphans } from '../lib/messagingPlus/files.js';
import { sweepUnusedVoice, sweepVoiceOrphans } from '../lib/messagingPlus/voice.js';
import { sweepAvatarOrphans } from '../lib/avatar/index.js';

/**
 * Hourly: files uploaded for a chat message that was never sent (older than a day) are deleted; once a day, bytes in
 * private/messages, private/avatars and private/voice that no database row names (older than a week, at most 500 per
 * folder and run), and voice clips whose message is gone (older than a day).
 */
const DAY = 24 * 60 * 60 * 1000;
let lastOrphanSweep = 0;

registerJob({
  name: 'message-files',
  everyMs: 60 * 60 * 1000,
  firstRunAfterMs: 25 * 60 * 1000,
  run: async () => {
    const drafts = await sweepMessageDrafts();
    let orphans = 0;
    if (Date.now() - lastOrphanSweep >= DAY) {
      orphans = (await sweepMessageFileOrphans()) + (await sweepAvatarOrphans()) + (await sweepUnusedVoice()) + (await sweepVoiceOrphans());
      lastOrphanSweep = Date.now();
    }
    if (drafts || orphans) console.log(`[job:message-files] unsent=${drafts} orphans=${orphans}`);
  },
});
