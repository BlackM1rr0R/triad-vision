import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db.js';
import { badRequest, forbidden, limiter, notFound, parse } from '../http.js';
import { audit } from '../audit.js';
import { notifyStaff } from '../notifications.js';
import { buildCvPdf } from '../cv/load.js';
import { attachmentHeader } from '../cv/pdf.js';
import { CV_LANGS } from '../cv/schema.js';
import { cvShared } from '../placement/shareLinks.js';
import { sendIntroVideo } from '../placement/introVideo.js';
import { partnerContextOf, requireClientList, type PartnerCtx } from '../partnerAccess/context.js';
import { FIRM_DECISIONS, INTERVIEW_MODES, canProposeInterview, firmDecisionError, normaliseSlots, safeMeetingUrl } from './rules.js';
import { createInterview, firmCandidateDetail, firmCaseOr404, interviewView, listFirmCandidates, notifyCancelled, notifyCandidateProposed, notifyStaffOfDecision, saveDecision } from './service.js';
import { staffTexts } from './texts.js';

/**
 * Partner-firm portal (German partner firms, ReferralPartner.isReferrer = false) — mounted into /api/partner:
 *
 *   GET  /candidates                         candidates linked to the firm (proposed by staff or own cases)
 *   GET  /candidates/:caseId                 anonymised profile, document status, CV / video availability, decision,
 *                                            interviews, visa timeline (accepted + caseStage permission)
 *   GET  /candidates/:caseId/cv.pdf          anonymised CV (only when the candidate shares it)
 *   GET  /candidates/:caseId/video           intro video
 *   POST /candidates/:caseId/decision        { decision: SHORTLISTED | ACCEPTED | REJECTED, reason? } (audited)
 *   POST /candidates/:caseId/interviews      { mode, meetingUrl?, location?, minutes, note?, slots: [{ day, time }] }
 *                                            (Europe/Berlin wall times; the candidate picks one in the cabinet)
 *   POST /interviews/:id/cancel              { reason }
 *
 * Access: the client list (masked or better); referrers get 403 PARTNER_FIRMS_ONLY; anything not linked to the firm
 * is 404 CANDIDATE_NOT_FOUND. Never passport / phone / e-mail.
 */
export const partnerFirmPortalRouter = Router();

const requireFirm = (ctx: PartnerCtx) => {
  if (ctx.partner.isReferrer) throw forbidden('PARTNER_FIRMS_ONLY');
  requireClientList(ctx, 'masked');
};

const firmCtx = async (req: Parameters<typeof partnerContextOf>[0]) => {
  const ctx = await partnerContextOf(req);
  requireFirm(ctx);
  return ctx;
};

const writeLimiter = limiter({ windowMs: 60 * 60 * 1000, limit: 120, keyGenerator: (req) => `partner-firm:${req.user?.id ?? 'anon'}` });
const caseIdOf = (v: unknown) => String(v ?? '').slice(0, 40);

partnerFirmPortalRouter.get('/candidates', async (req, res) => {
  const ctx = await firmCtx(req);
  res.json({ items: await listFirmCandidates(ctx.partner.id) });
});

partnerFirmPortalRouter.get('/candidates/:caseId', async (req, res) => {
  const ctx = await firmCtx(req);
  const detail = await firmCandidateDetail(ctx.partner.id, caseIdOf(req.params.caseId), { caseStage: ctx.perms.caseStage });
  await audit(req, 'PARTNER_FIRM_CANDIDATE_VIEWED', `case:${detail.caseId}`, { partnerId: ctx.partner.id, role: ctx.role });
  res.json({ candidate: detail });
});

partnerFirmPortalRouter.get('/candidates/:caseId/cv.pdf', async (req, res) => {
  const ctx = await firmCtx(req);
  const q = parse(z.object({ lang: z.enum(CV_LANGS).default('de'), inline: z.enum(['0', '1']).optional() }), req.query);
  const { c } = await firmCaseOr404(ctx.partner.id, caseIdOf(req.params.caseId));
  if (!(await cvShared(c.clientId))) throw notFound('CV_NOT_SHARED');
  const out = await buildCvPdf(c.clientId, { lang: q.lang, anonymised: true });
  if (!out) throw notFound('CV_NOT_SHARED');
  await audit(req, 'PARTNER_FIRM_CV_DOWNLOADED', `case:${c.id}`, { partnerId: ctx.partner.id, role: ctx.role });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Disposition', attachmentHeader(out.filename, q.inline === '1'));
  res.send(out.pdf);
});

partnerFirmPortalRouter.get('/candidates/:caseId/video', async (req, res) => {
  const ctx = await firmCtx(req);
  const { c } = await firmCaseOr404(ctx.partner.id, caseIdOf(req.params.caseId));
  await sendIntroVideo(res, c.client.introVideoKey);
});

partnerFirmPortalRouter.post('/candidates/:caseId/decision', writeLimiter, async (req, res) => {
  const ctx = await firmCtx(req);
  const body = parse(z.object({ decision: z.enum(FIRM_DECISIONS), reason: z.string().trim().max(2000).nullable().optional() }), req.body);
  const { c, link } = await firmCaseOr404(ctx.partner.id, caseIdOf(req.params.caseId));
  const err = firmDecisionError(link.status, body.decision, body.reason);
  if (err === 'CANDIDATE_NOT_FOUND') throw notFound(err);
  if (err) throw badRequest(err);
  const row = await saveDecision({ partnerId: ctx.partner.id, caseId: c.id, clientId: c.clientId, source: link.source, status: body.decision, reason: body.reason || null, actorId: req.user!.id, kind: 'PARTNER' });
  await audit(req, 'PARTNER_FIRM_DECISION', `case:${c.id}`, { partnerId: ctx.partner.id, from: link.status, to: body.decision, reason: body.reason ?? null, role: ctx.role });
  await notifyStaffOfDecision(ctx.partner.name, c, body.decision);
  res.json({ status: row.status, reason: row.reason, decidedAt: row.decidedAt });
});

export const interviewInput = z.object({
  mode: z.enum(INTERVIEW_MODES),
  meetingUrl: z.string().trim().max(500).nullable().optional(),
  location: z.string().trim().max(300).nullable().optional(),
  minutes: z.number().int().min(15).max(180).default(45),
  note: z.string().trim().max(2000).nullable().optional(),
  slots: z.array(z.object({ day: z.string().max(10), time: z.string().max(5) })).min(1).max(5),
});

/** Checks + normalises an interview proposal body (shared with the admin routes). */
export const interviewFields = (body: z.infer<typeof interviewInput>) => {
  const slots = normaliseSlots(body.slots, body.minutes);
  if (!slots.ok) throw badRequest(slots.code);
  const meetingUrl = body.meetingUrl ? safeMeetingUrl(body.meetingUrl) : null;
  if (body.meetingUrl && !meetingUrl) throw badRequest('MEETING_URL_INVALID');
  return { mode: body.mode, meetingUrl, location: body.location || null, minutes: body.minutes, note: body.note || null, slots: slots.slots };
};

partnerFirmPortalRouter.post('/candidates/:caseId/interviews', writeLimiter, async (req, res) => {
  const ctx = await firmCtx(req);
  const body = parse(interviewInput, req.body);
  const { c, link } = await firmCaseOr404(ctx.partner.id, caseIdOf(req.params.caseId));
  if (!canProposeInterview(link.status)) throw badRequest('CANDIDATE_REJECTED');
  const i = await createInterview({ partnerId: ctx.partner.id, caseId: c.id, clientId: c.clientId, ...interviewFields(body), actorId: req.user!.id, kind: 'PARTNER' });
  await audit(req, 'PARTNER_FIRM_INTERVIEW_PROPOSED', `case:${c.id}`, { partnerId: ctx.partner.id, interviewId: i.id, slots: i.slots, mode: i.mode, role: ctx.role });
  void notifyCandidateProposed(i);
  const t = staffTexts.interviewProposed(ctx.partner.name, c.number);
  await notifyStaff(t.title, t.body, { caseId: c.id, link: `/admin/cases/${c.id}#partner-firms`, type: 'PARTNER_INTERVIEW_PROPOSED' }).catch(() => undefined);
  res.status(201).json({ interview: interviewView(i) });
});

partnerFirmPortalRouter.post('/interviews/:id/cancel', writeLimiter, async (req, res) => {
  const ctx = await firmCtx(req);
  const { reason } = parse(z.object({ reason: z.string().trim().min(3).max(500) }), req.body);
  const i = await prisma.partnerInterview.findUnique({ where: { id: String(req.params.id).slice(0, 40) } });
  if (!i || i.partnerId !== ctx.partner.id) throw notFound('INTERVIEW_NOT_FOUND');
  await firmCaseOr404(ctx.partner.id, i.caseId); // still linked to the firm
  if (i.status === 'CANCELLED') throw badRequest('INTERVIEW_NOT_OPEN');
  const saved = await prisma.partnerInterview.update({ where: { id: i.id }, data: { status: 'CANCELLED', cancelReason: reason, cancelledAt: new Date() } });
  await audit(req, 'PARTNER_FIRM_INTERVIEW_CANCELLED', `case:${i.caseId}`, { partnerId: ctx.partner.id, interviewId: i.id, reason, role: ctx.role });
  void notifyCancelled(saved);
  res.json({ interview: interviewView(saved) });
});
