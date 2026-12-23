import { Router } from 'express';
import { config } from '../config.js';
import { limiter } from '../lib/http.js';
import { successFeed } from '../lib/successFeed/service.js';

/** GET /api/public/success-feed — { events: [{ kind, profession, city, at }] } (anonymised, at most 10, [] below 3). */
export const publicSuccessFeedRouter = Router();

publicSuccessFeedRouter.get('/', limiter({ windowMs: 60 * 1000, limit: 60, skip: () => config.isTest }), async (_req, res) => {
  res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=600').json(await successFeed());
});
