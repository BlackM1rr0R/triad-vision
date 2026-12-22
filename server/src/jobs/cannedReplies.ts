import { registerJob } from '../lib/scheduler.js';
import { seedTeamCannedReplies } from '../lib/cannedRepliesSeed.js';

/** One-time starter set of team canned replies (lib/cannedRepliesSeed.ts); a no-op once the Setting flag exists. */
registerJob({ name: 'canned-replies-seed', everyMs: 24 * 60 * 60 * 1000, firstRunAfterMs: 2 * 60 * 1000, run: async () => void (await seedTeamCannedReplies()) });
