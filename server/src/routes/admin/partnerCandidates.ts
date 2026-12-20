import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db.js';
import { badRequest, notFound, parse } from '../../lib/http.js';
import { audit } from '../../lib/audit.js';
import { assertCaseInScope, caseScopeWhere } from '../../lib/access/api.js';
import { employerSharingAllowed } from '../../lib/placement/shareLinks.js';
import { STAFF_STATUSES } from '../../lib/partnerFirms/rules.js';
import { createInterview, interviewView, notifyCancelled, notifyCandidateProposed, notifyFirmProposed, saveDecision } from '../../lib/partnerFirms/service.js';
import { interviewFields, interviewInput } from '../../lib/partnerFirms/portalRoutes.js';

/**
 * Admin: German partner firms' decisions and interviews (lib/partnerFirms) — /api/admin/partner-candidates (area
 * partners; case routes also check the staff member's case scope):
 *
 *   GET  /                                  firm decisions (?status=&partnerId=), newest first
 *   GET  /interviews                        "Müsahibələr": proposals and booked interviews (?status=)
 *   GET  /cases/:caseId                     the case's firm links + interviews (case page)
 *   POST /cases/:caseId/propose             { partnerId, note? } offer the candidate to a firm
 *   POST /cases/:caseId/status              { partnerId, status, reason } staff override (audited)
 *   POST /cases/:caseId/interviews          { partnerId, …interview } on behalf of the firm
 *   POST /interviews/:id/cancel             { reason }
 */
export const adminPartnerCandidatesRouter = Router();

const firmOr404 = async (partnerId: string) => {
  const p = await prisma.referralPartner.findUnique({ where: { id: partnerId.slice(0, 40) }, select: { id: true, name: true, isReferrer: true, active: true } });
  if (!p || p.isReferrer) throw notFound('PARTNER_FIRM_NOT_FOUND');
  return p;
};

const caseOr404 = async (caseId: string) => {
  const c = await prisma.case.findUnique({ where: { id: caseId.slice(0, 40) }, select: { id: true, number: true, clientId: true, partnerId: true, client: { select: { firstName: true, lastName: true } } } });
  if (!c) throw notFound('CASE_NOT_FOUND');
  return c;
};

const names = async (partnerIds: string[], caseIds: string[]) => {
  const [partners, cases] = await Promise.all([
    prisma.referralPartner.findMany({ where: { id: { in: [...new Set(partnerIds)] } }, select: { id: true, name: true } }),
    prisma.case.findMany({ where: { id: { in: [...new Set(caseIds)] } }, select: { id: true, number: true, client: { select: { firstName: true, lastName: true } } } }),
  ]);
  return { partner: new Map(partners.map((p) => [p.id, p.name])), kase: new Map(cases.map((c) => [c.id, { number: c.number, client: `${c.client.firstName} ${c.client.lastName}`.trim() }])) };
};

/** Case ids the staff member may see ({} scope = all). */
const scopedCaseIds = async (user: Express.Request['user'], ids: string[]) => {
  const scope = await caseScopeWhere(user);
  if (!Object.keys(scope).length) return new Set(ids);
  const rows = await prisma.case.findMany({ where: { AND: [{ id: { in: ids } }, scope] }, select: { id: true } });
  return new Set(rows.map((r) => r.id));
};

adminPartnerCandidatesRouter.get('/', async (req, res) => {
  const q = parse(z.object({ status: z.string().max(12).optional(), partnerId: z.string().max(40).optional() }), req.query);
  const rows = await prisma.partnerCandidate.findMany({
    where: { ...(q.status ? { status: q.status } : {}), ...(q.partnerId ? { partnerId: q.partnerId } : {}) },
    orderBy: { updatedAt: 'desc' },
    take: 300,
  });
  const allowed = await scopedCaseIds(req.user, rows.map((r) => r.caseId));
  const visible = rows.filter((r) => allowed.has(r.caseId));
  const n = await names(visible.map((r) => r.partnerId), visible.map((r) => r.caseId));
  res.json({ items: visible.map((r) => ({ ...r, partnerName: n.partner.get(r.partnerId) ?? null, case: n.kase.get(r.caseId) ?? null })) });
});

adminPartnerCandidatesRouter.get('/interviews', async (req, res) => {
  const q = parse(z.object({ status: z.enum(['OPEN', 'BOOKED', 'CANCELLED']).optional() }), req.query);
  const rows = await prisma.partnerInterview.findMany({ where: q.status ? { status: q.status } : {}, orderBy: [{ startsAt: 'desc' }, { createdAt: 'desc' }], take: 300 });
  const allowed = await scopedCaseIds(req.user, rows.map((r) => r.caseId));
  const visible = rows.filter((r) => allowed.has(r.caseId));
  const n = await names(visible.map((r) => r.partnerId), visible.map((r) => r.caseId));
  res.json({ items: visible.map((r) => ({ ...interviewView(r), caseId: r.caseId, partnerId: r.partnerId, partnerName: n.partner.get(r.partnerId) ?? null, case: n.kase.get(r.caseId) ?? null })) });
});

adminPartnerCandidatesRouter.get('/cases/:caseId', async (req, res) => {
  const c = await caseOr404(String(req.params.caseId));
  await assertCaseInScope(req.user!, c.id);
  const [rows, interviews, firms] = await Promise.all([
    prisma.partnerCandidate.findMany({ where: { caseId: c.id }, orderBy: { createdAt: 'asc' } }),
    prisma.partnerInterview.findMany({ where: { caseId: c.id }, orderBy: { createdAt: 'desc' } }),
    prisma.referralPartner.findMany({ where: { isReferrer: false, active: true }, select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 500 }),
  ]);
  const n = await names([...rows.map((r) => r.partnerId), ...interviews.map((i) => i.partnerId), ...(c.partnerId ? [c.partnerId] : [])], []);
  // The case's own firm (Case.partnerId) is linked even without a row.
  const links = rows.map((r) => ({ ...r, partnerName: n.partner.get(r.partnerId) ?? null }));
  if (c.partnerId && !rows.some((r) => r.partnerId === c.partnerId) && firms.some((f) => f.id === c.partnerId)) {
    links.unshift({ id: '', partnerId: c.partnerId, caseId: c.id, clientId: c.clientId, source: 'ASSIGNED', status: 'NEW', reason: null, decidedAt: null, decidedById: null, decidedByKind: null, proposedById: null, note: null, createdAt: new Date(0), updatedAt: new Date(0), partnerName: n.partner.get(c.partnerId) ?? null });
  }
  res.json({
    links,
    interviews: interviews.map((i) => ({ ...interviewView(i), partnerId: i.partnerId, partnerName: n.partner.get(i.partnerId) ?? null })),
    firms,
    sharingAllowed: await employerSharingAllowed(c.clientId),
  });
});

adminPartnerCandidatesRouter.post('/cases/:caseId/propose', async (req, res) => {
  const body = parse(z.object({ partnerId: z.string().min(1).max(40), note: z.string().trim().max(2000).nullable().optional() }), req.body);
  const c = await caseOr404(String(req.params.caseId));
  await assertCaseInScope(req.user!, c.id);
  const firm = await firmOr404(body.partnerId);
  if (!(await employerSharingAllowed(c.clientId))) throw badRequest('EMPLOYER_SHARING_REFUSED');
  const existing = await prisma.partnerCandidate.findUnique({ where: { partnerId_caseId: { partnerId: firm.id, caseId: c.id } } });
  const row = existing
    ? await prisma.partnerCandidate.update({ where: { id: existing.id }, data: existing.status === 'WITHDRAWN' ? { status: 'NEW', reason: null, decidedAt: null, decidedById: null, decidedByKind: null, note: body.note ?? existing.note } : { note: body.note ?? existing.note } })
    : await prisma.partnerCandidate.create({ data: { partnerId: firm.id, caseId: c.id, clientId: c.clientId, source: c.partnerId === firm.id ? 'ASSIGNED' : 'PROPOSED', proposedById: req.user!.id, note: body.note || null } });
  await audit(req, 'PARTNER_FIRM_CANDIDATE_PROPOSED', `case:${c.id}`, { partnerId: firm.id, reopened: existing?.status === 'WITHDRAWN' });
  if (!existing || existing.status === 'WITHDRAWN') void notifyFirmProposed(firm.id, c.id, c.client);
  res.status(existing ? 200 : 201).json({ link: row });
});

adminPartnerCandidatesRouter.post('/cases/:caseId/status', async (req, res) => {
  const body = parse(z.object({ partnerId: z.string().min(1).max(40), status: z.enum(STAFF_STATUSES), reason: z.string().trim().min(3).max(2000) }), req.body);
  const c = await caseOr404(String(req.params.caseId));
  await assertCaseInScope(req.user!, c.id);
  const firm = await firmOr404(body.partnerId);
  const before = await prisma.partnerCandidate.findUnique({ where: { partnerId_caseId: { partnerId: firm.id, caseId: c.id } }, select: { status: true } });
  if (!before && c.partnerId !== firm.id) throw notFound('CANDIDATE_NOT_FOUND');
  const row = await saveDecision({ partnerId: firm.id, caseId: c.id, clientId: c.clientId, source: c.partnerId === firm.id ? 'ASSIGNED' : 'PROPOSED', status: body.status, reason: body.reason, actorId: req.user!.id, kind: 'STAFF' });
  await audit(req, 'PARTNER_FIRM_DECISION_OVERRIDDEN', `case:${c.id}`, { partnerId: firm.id, from: before?.status ?? 'NEW', to: body.status, reason: body.reason });
  res.json({ link: row });
});

adminPartnerCandidatesRouter.post('/cases/:caseId/interviews', async (req, res) => {
  const body = parse(interviewInput.extend({ partnerId: z.string().min(1).max(40) }), req.body);
  const c = await caseOr404(String(req.params.caseId));
  await assertCaseInScope(req.user!, c.id);
  const firm = await firmOr404(body.partnerId);
  const link = await prisma.partnerCandidate.findUnique({ where: { partnerId_caseId: { partnerId: firm.id, caseId: c.id } }, select: { status: true } });
  if (!link && c.partnerId !== firm.id) throw notFound('CANDIDATE_NOT_FOUND');
  const i = await createInterview({ partnerId: firm.id, caseId: c.id, clientId: c.clientId, ...interviewFields(body), actorId: req.user!.id, kind: 'STAFF' });
  await audit(req, 'PARTNER_FIRM_INTERVIEW_PROPOSED', `case:${c.id}`, { partnerId: firm.id, interviewId: i.id, slots: i.slots, byStaff: true });
  void notifyCandidateProposed(i);
  res.status(201).json({ interview: interviewView(i) });
});

adminPartnerCandidatesRouter.post('/interviews/:id/cancel', async (req, res) => {
  const { reason } = parse(z.object({ reason: z.string().trim().min(3).max(500) }), req.body);
  const i = await prisma.partnerInterview.findUnique({ where: { id: String(req.params.id).slice(0, 40) } });
  if (!i) throw notFound('INTERVIEW_NOT_FOUND');
  await assertCaseInScope(req.user!, i.caseId);
  if (i.status === 'CANCELLED') throw badRequest('INTERVIEW_NOT_OPEN');
  const saved = await prisma.partnerInterview.update({ where: { id: i.id }, data: { status: 'CANCELLED', cancelReason: reason, cancelledAt: new Date() } });
  await audit(req, 'PARTNER_FIRM_INTERVIEW_CANCELLED', `case:${i.caseId}`, { partnerId: i.partnerId, interviewId: i.id, reason, byStaff: true });
  void notifyCancelled(saved);
  res.json({ interview: interviewView(saved) });
});
