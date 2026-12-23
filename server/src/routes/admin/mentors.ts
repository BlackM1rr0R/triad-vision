import { Router } from 'express';
import { z } from 'zod';
import { audit } from '../../lib/audit.js';
import { parse } from '../../lib/http.js';
import { adminOverview, staffSetActive } from '../../lib/mentors/service.js';

/**
 * Mentor programme, staff side (mounted at /api/admin/mentors; STAFF+ and the "clients" permission via routeMap):
 *   GET  /                   mentors + requests (names, city, profession, counts — never contact details)
 *   POST /:id/deactivate     { reason } the profile disappears from the list; the mentor is notified
 *   POST /:id/reactivate     switch it back on
 */
export const adminMentorsRouter = Router();

adminMentorsRouter.get('/', async (_req, res) => {
  res.json(await adminOverview());
});

adminMentorsRouter.post('/:id/deactivate', async (req, res) => {
  const { reason } = parse(z.object({ reason: z.string().trim().min(5).max(300) }), req.body ?? {});
  const userId = await staffSetActive(String(req.params.id), false, reason);
  await audit(req, 'MENTOR_DEACTIVATE', userId, { reason });
  res.json({ ok: true });
});

adminMentorsRouter.post('/:id/reactivate', async (req, res) => {
  const userId = await staffSetActive(String(req.params.id), true, null);
  await audit(req, 'MENTOR_REACTIVATE', userId);
  res.json({ ok: true });
});
