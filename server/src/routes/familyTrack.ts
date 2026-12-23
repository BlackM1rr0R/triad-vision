import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { audit } from '../lib/audit.js';
import { limiter, notFound, parse } from '../lib/http.js';
import { requireRole } from '../middleware/auth.js';
import { LABEL_MAX } from '../lib/familyTrack/logic.js';
import { createLink, listLinks, publicView, revokeLink } from '../lib/familyTrack/service.js';

/**
 * Family tracking links (lib/familyTrack).
 *
 * Client cabinet — mounted at /api/account/family-links (CLIENT only, own cases only):
 *   GET    /       the client's links (no tokens: only a hash is stored)
 *   POST   /       { caseId, label } → { url } shown ONCE (max 3 active per case, 90 days)
 *   DELETE /:id    revoke
 * Public — mounted at /api/family-track:
 *   GET /:token    first name, stage, progress, last update day — 404 for a bad / revoked / expired token
 */
export const accountFamilyLinksRouter = Router();
accountFamilyLinksRouter.use(requireRole('CLIENT'));

const createSchema = z.object({ caseId: z.string().min(1).max(40), label: z.string().trim().min(1).max(LABEL_MAX) });

accountFamilyLinksRouter.get('/', async (req, res) => {
  res.json({ items: await listLinks(req.user!.id) });
});

accountFamilyLinksRouter.post('/', async (req, res) => {
  const body = parse(createSchema, req.body ?? {});
  const { token, row } = await createLink(req.user!.id, body.caseId, body.label);
  await audit(req, 'FAMILY_LINK_CREATE', row.id, { caseId: row.caseId });
  res.status(201).json({ id: row.id, label: row.label, expiresAt: row.expiresAt, url: `${config.clientUrl.replace(/\/$/, '')}/track/${token}` });
});

accountFamilyLinksRouter.delete('/:id', async (req, res) => {
  const id = String(req.params.id);
  await revokeLink(req.user!.id, id);
  await audit(req, 'FAMILY_LINK_REVOKE', id);
  res.json({ ok: true });
});

export const familyTrackRouter = Router();
const publicLimiter = limiter({ windowMs: 60 * 1000, limit: 30, skip: () => config.isTest });

familyTrackRouter.get('/:token', publicLimiter, async (req, res) => {
  const view = await publicView(String(req.params.token));
  if (!view) throw notFound('LINK_NOT_FOUND');
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }).json(view);
});
