import { registerJob } from '../lib/scheduler.js';
import { runQueueMaintenance } from '../lib/walkInQueue/service.js';

/** Walk-in queue: open tickets close at the end of the Baku day; visitor name + phone rows are deleted after 30 days. */
registerJob({
  name: 'walkInQueue',
  everyMs: 60 * 60 * 1000,
  firstRunAfterMs: 3 * 60 * 1000,
  run: async () => {
    const r = await runQueueMaintenance();
    if (r.expired || r.deleted) console.log(`[job:walkInQueue] expired=${r.expired} deleted=${r.deleted}`);
  },
});
