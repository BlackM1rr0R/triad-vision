import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { requireRole } from '../middleware/auth.js';
import { conflict, notFound, parse } from '../lib/http.js';
import { PULSE_COMMENT_MAX, pulseOpen } from '../lib/stagePulse/logic.js';

/**
 * Stage pulse, client side (mounted at /api/pulse, CLIENT only, own cases only):
 *   GET  /open          the newest open pulse (card in the cabinet) or { pulse: null }
 *   POST /:id/answer    { score 1–5, comment? } — one answer; someone else's pulse answers 404
 */
export const stagePulseRouter = Router();
stagePulseRouter.use(requireRole('CLIENT'));

stagePulseRouter.get('/open', async (req, res) => {
  const rows = await prisma.stagePulse.findMany({ where: { clientId: req.user!.id, answeredAt: null }, orderBy: { sentAt: 'desc' }, take: 5, include: { case: { select: { number: true } } } });
  const p = rows.find((r) => pulseOpen(r));
  res.json({ pulse: p ? { id: p.id, milestone: p.milestone, caseNumber: p.case.number } : null });
});

const answerSchema = z.object({ score: z.number().int().min(1).max(5), comment: z.string().trim().max(PULSE_COMMENT_MAX).nullish() });

stagePulseRouter.post('/:id/answer', async (req, res) => {
  const body = parse(answerSchema, req.body ?? {});
  const p = await prisma.stagePulse.findUnique({ where: { id: String(req.params.id) } });
  if (!p || p.clientId !== req.user!.id) throw notFound('PULSE_NOT_FOUND');
  if (p.answeredAt) throw conflict('ALREADY_ANSWERED');
  const { count } = await prisma.stagePulse.updateMany({ where: { id: p.id, answeredAt: null }, data: { score: body.score, comment: body.comment || null, answeredAt: new Date() } });
  if (!count) throw conflict('ALREADY_ANSWERED');
  res.json({ ok: true });
});
