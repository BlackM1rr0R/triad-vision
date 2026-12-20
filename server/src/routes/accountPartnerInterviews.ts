import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, limiter, notFound, parse } from '../lib/http.js';
import { audit } from '../lib/audit.js';
import { isImpersonating } from '../lib/privacy/impersonationContext.js';
import { pickError } from '../lib/partnerFirms/rules.js';
import { candidateInterviews, interviewView, notifyBooked } from '../lib/partnerFirms/service.js';

/**
 * The candidate's interview proposals from German partner firms (lib/partnerFirms) — /api/account/partner-interviews:
 *   GET  /                own proposals (open, booked, cancelled); no firm name (the employer is shown later)
 *   POST /:id/pick        { startsAt } one of the proposed times → BOOKED; candidate, firm and staff get a notice,
 *                         the first two with the .ics
 */
export const accountPartnerInterviewsRouter = Router();
accountPartnerInterviewsRouter.use(requireAuth);

const pickLimiter = limiter({ windowMs: 60 * 60 * 1000, limit: 30, keyGenerator: (req) => `partner-interview-pick:${req.user?.id ?? 'anon'}` });

accountPartnerInterviewsRouter.get('/', async (req, res) => {
  res.json({ items: await candidateInterviews(req.user!.id) });
});

accountPartnerInterviewsRouter.post('/:id/pick', pickLimiter, async (req, res) => {
  if (isImpersonating()) throw badRequest('READ_ONLY');
  const { startsAt } = parse(z.object({ startsAt: z.string().max(40) }), req.body);
  const i = await prisma.partnerInterview.findUnique({ where: { id: String(req.params.id).slice(0, 40) } });
  if (!i || i.clientId !== req.user!.id) throw notFound('INTERVIEW_NOT_FOUND');
  const r = pickError(i, startsAt);
  if (!r.ok) throw badRequest(r.code);
  // Only the still-open row is updated (two quick clicks cannot book twice).
  const done = await prisma.partnerInterview.updateMany({ where: { id: i.id, status: 'OPEN' }, data: { status: 'BOOKED', startsAt: r.at, pickedAt: new Date() } });
  if (!done.count) throw badRequest('INTERVIEW_NOT_OPEN');
  const saved = await prisma.partnerInterview.findUniqueOrThrow({ where: { id: i.id } });
  const c = await prisma.case.findUnique({ where: { id: i.caseId }, select: { number: true } });
  await audit(req, 'PARTNER_INTERVIEW_PICKED', `case:${i.caseId}`, { interviewId: i.id, startsAt: r.at.toISOString(), partnerId: i.partnerId });
  void notifyBooked(saved, c?.number ?? '');
  res.json({ interview: interviewView(saved) });
});
