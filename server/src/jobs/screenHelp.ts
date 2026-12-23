import { registerJob } from '../lib/scheduler.js';
import { expireStale } from '../lib/screenHelp/service.js';

/** Live screen-share help: waiting sessions close after 10 minutes, active ones after 60. */
registerJob({
  name: 'screenHelp',
  everyMs: 60 * 1000,
  firstRunAfterMs: 90 * 1000,
  run: async () => {
    await expireStale();
  },
});
