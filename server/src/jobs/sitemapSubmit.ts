import { registerJob } from '../lib/scheduler.js';
import { submitSitemap } from '../lib/searchConsoleTracker.js';

/**
 * Once a week the sitemap is submitted to Google again (the button in Admin → Search performance does the same), so
 * new and changed pages are read without anyone thinking of it. Does nothing without the GSC_* credentials.
 */
registerJob({
  name: 'sitemap-submit',
  everyMs: 7 * 24 * 60 * 60 * 1000,
  firstRunAfterMs: 15 * 60 * 1000,
  run: async () => {
    const r = await submitSitemap();
    if (r.ok) console.log('[job:sitemap-submit] submitted');
    else if (r.code !== 'NOT_CONFIGURED') console.warn(`[job:sitemap-submit] ${r.code}`);
  },
});
