import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { badRequest, notFound, parse } from '../lib/http.js';
import { MAX_ITEMS_PER_AREA, bestScore, clampScore, isItemId, isLearningArea } from '../lib/learningProgress/index.js';

/**
 * Self-study progress of a client (lib/learningProgress) — mounted at /api/learning-progress (CLIENT).
 *   GET    /:area             own rows { itemId, completedAt, score, max, updatedAt }
 *   PUT    /:area/:itemId     { score?, max? } → done (idempotent; the best score is kept)
 *   DELETE /:area/:itemId     undo
 * "View as client" is read-only (the DB write guard refuses PUT / DELETE).
 */
export const learningProgressRouter = Router();
learningProgressRouter.use(requireAuth, requireRole('CLIENT'));

const areaOf = (v: unknown) => {
  if (!isLearningArea(v)) throw notFound('AREA_NOT_FOUND');
  return v;
};
const itemOf = (v: unknown) => {
  if (!isItemId(v)) throw badRequest('ITEM_INVALID');
  return v;
};
const dto = (r: { itemId: string; completedAt: Date | null; score: number | null; max: number | null; updatedAt: Date }) => ({ itemId: r.itemId, completedAt: r.completedAt, score: r.score, max: r.max, updatedAt: r.updatedAt });

learningProgressRouter.get('/:area', async (req, res) => {
  const area = areaOf(req.params.area);
  const rows = await prisma.learnerProgress.findMany({ where: { userId: req.user!.id, area }, orderBy: { updatedAt: 'desc' }, take: MAX_ITEMS_PER_AREA });
  res.json({ items: rows.map(dto) });
});

learningProgressRouter.put('/:area/:itemId', async (req, res) => {
  const area = areaOf(req.params.area);
  const itemId = itemOf(req.params.itemId);
  const body = parse(z.object({ score: z.number().optional(), max: z.number().optional() }).strict(), req.body ?? {});
  const userId = req.user!.id;
  const existing = await prisma.learnerProgress.findUnique({ where: { userId_area_itemId: { userId, area, itemId } } });
  if (!existing && (await prisma.learnerProgress.count({ where: { userId, area } })) >= MAX_ITEMS_PER_AREA) throw badRequest('TOO_MANY_ITEMS');
  const best = bestScore(existing, clampScore(body.score, body.max));
  const row = await prisma.learnerProgress.upsert({
    where: { userId_area_itemId: { userId, area, itemId } },
    create: { userId, area, itemId, completedAt: new Date(), ...best },
    update: { completedAt: existing?.completedAt ?? new Date(), ...best },
  });
  res.json({ item: dto(row) });
});

learningProgressRouter.delete('/:area/:itemId', async (req, res) => {
  const area = areaOf(req.params.area);
  const itemId = itemOf(req.params.itemId);
  await prisma.learnerProgress.deleteMany({ where: { userId: req.user!.id, area, itemId } });
  res.status(204).end();
});
