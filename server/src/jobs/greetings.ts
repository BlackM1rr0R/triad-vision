import { registerJob } from '../lib/scheduler.js';
import { runGreetings } from '../lib/greetings/service.js';

/** Automatic client greetings (birthday, visa anniversary, first work day): hourly check, sent once a day from 09:00 Baku. */
registerJob({
  name: 'greetings',
  everyMs: 60 * 60 * 1000,
  firstRunAfterMs: 13 * 60 * 1000,
  run: async () => {
    await runGreetings();
  },
});
