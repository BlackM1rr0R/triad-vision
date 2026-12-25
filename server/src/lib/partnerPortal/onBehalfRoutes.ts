import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../../config.js';
import { prisma } from '../../db.js';
import { documentUpload } from '../../middleware/upload.js';
import { audit } from '../audit.js';
import { badRequest, conflict, forbidden, limiter, notFound, parse } from '../http.js';
import { metaOf } from '../esign/http.js';
import { partnerContextOf, requireClientList, requireFlag, type PartnerCtx } from '../partnerAccess/context.js';
import { casesOfPartner } from '../partners/caseLink.js';
import { loadCasePayments, confirmPaymentVisit, proposeOtherPaymentVisit } from '../casePayment/index.js';
import { bookOfficeVisit, freeOfficeSlots, listOffices } from '../clientProcess/office.js';
import { partnerContractFile, partnerContractView, uploadPaperSigned } from '../caseContracts/paper.js';
import { isOwnClient } from './cases.js';
import { meetingPartnerOf, pendingPaymentVisits } from './visits.js';

/**
 * What a partner may do ON BEHALF of an own client, besides the document upload (routes/partnerPortal.ts, lib/partnerPortal/
 * cabinetRoutes.ts) — mounted into /api/partner (role AGENT, owner or active team member). Every case goes through `ownCase`:
 * only cases linked to this partner whose client is THEIRS (referrer link of the case or owner of the client account);
 * anything else answers 404 CASE_NOT_FOUND, exactly like a missing case.
 *
 *   Contract (permission `contractPaper`, + client list):
 *     GET  /cases/:id/contract              state, can download, can upload the paper copy, staff rejection note
 *     GET  /cases/:id/contract/file         the contract PDF to print (audited)
 *     POST /cases/:id/contract/paper        multipart "file" (PDF / photo scan of the handwritten signature) → the client's
 *                                           signature step is "signed via PAPER" (never an e-signature in the client's name)
 *   Office visit for the payment (permission `officeVisit`, only the partner who meets the client):
 *     GET  /office-slots                    free office times (to book for the client)
 *     GET  /visits/pending                  payment visits of own clients waiting for confirmation (overview tasks)
 *     POST /cases/:id/payment-visit         { slotId } book the visit for the client (counts as confirmed)
 *     POST /cases/:id/payment-visit/confirm "Gəliş vaxtını təsdiqlə"
 *     POST /cases/:id/payment-visit/propose-other { message? } "Başqa vaxt təklif et" (the client picks again)
 * Recording the payment stays with the staff ("Ödəniş alındı"): the partner has no route for it.
 */
export const partnerOnBehalfRouter = Router();

const paperLimiter = limiter({ windowMs: 60 * 60 * 1000, limit: 12, keyGenerator: (req) => `partner-paper:${req.user?.id ?? 'anon'}` });
const visitLimiter = limiter({ windowMs: 60 * 60 * 1000, limit: 40, keyGenerator: (req) => `partner-visit:${req.user?.id ?? 'anon'}` });

/** The partner's own client's case, or 404 (a case of another partner / of a firm's candidate looks like a missing one). */
const ownCase = async (ctx: PartnerCtx, caseId: string) => {
  const c = await prisma.case.findFirst({
    where: { id: caseId, ...casesOfPartner(ctx.partner.id) },
    select: { id: true, number: true, status: true, clientId: true, referrerId: true, client: { select: { ownerPartnerId: true, firstName: true, lastName: true } } },
  });
  if (!c || !isOwnClient(c, ctx.partner.id)) throw notFound('CASE_NOT_FOUND');
  return c;
};

/** The partner who meets the client (the one who confirms the payment visit) must be this login's partner. */
const visitCase = async (ctx: PartnerCtx, caseId: string) => {
  requireClientList(ctx);
  requireFlag(ctx, 'officeVisit');
  const c = await ownCase(ctx, caseId);
  if ((await meetingPartnerOf(c.id))?.partnerId !== ctx.partner.id) throw notFound('CASE_NOT_FOUND');
  return c;
};

const contractCase = async (ctx: PartnerCtx, caseId: string) => {
  requireClientList(ctx);
  requireFlag(ctx, 'contractPaper');
  return ownCase(ctx, caseId);
};

/** The extra block of the partner's case page: contract + payment visit (null parts the login may not use). */
export const onBehalfOf = async (ctx: PartnerCtx, caseId: string) => {
  const c = await ownCase(ctx, caseId).catch(() => null);
  if (!c) return null;
  const canContract = ctx.perms.contractPaper && ctx.perms.clientList !== 'none';
  const meeting = ctx.perms.officeVisit && ctx.perms.clientList !== 'none' ? ((await meetingPartnerOf(c.id))?.partnerId === ctx.partner.id) : false;
  const visit = meeting && c.status === 'CONTRACT_SIGNED' ? (await loadCasePayments([c.id])).get(c.id) : null;
  return {
    contract: canContract && ['CONTRACT_SENT', 'CONTRACT_SIGNED', 'EMBASSY_DOCUMENTS', 'EMBASSY_REVIEW'].includes(c.status) ? await partnerContractView(c.id) : null,
    paymentVisit: meeting
      ? {
          /** Booked time (null: the client has not chosen one yet — the partner can book it for them). */
          visit: visit?.visit ? { id: visit.visit.id, startsAt: visit.visit.startsAt, location: visit.visit.location, confirmed: visit.visit.confirmed } : null,
          canBook: c.status === 'CONTRACT_SIGNED' && !visit?.paid && !visit?.visit,
          paid: !!visit?.paid,
        }
      : null,
  };
};

partnerOnBehalfRouter.get('/cases/:id/contract', async (req, res) => {
  const ctx = await partnerContextOf(req);
  const c = await contractCase(ctx, String(req.params.id));
  res.json({ contract: await partnerContractView(c.id) });
});

partnerOnBehalfRouter.get('/cases/:id/contract/file', async (req, res) => {
  const ctx = await partnerContextOf(req);
  const c = await contractCase(ctx, String(req.params.id));
  const file = await partnerContractFile(c.id);
  await audit(req, 'PARTNER_CASE_CONTRACT_DOWNLOADED', `case:${c.id}`, { partnerId: ctx.partner.id, role: ctx.role });
  const name = file.name.toLowerCase().endsWith('.pdf') ? file.name : `${file.name}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(await file.buffer());
});

partnerOnBehalfRouter.post(
  '/cases/:id/contract/paper',
  paperLimiter,
  async (req, _res, next) => {
    // Rights are checked before a single byte is spooled to disk.
    const ctx = await partnerContextOf(req);
    requireClientList(ctx);
    requireFlag(ctx, 'contractPaper');
    next();
  },
  documentUpload.single('file'),
  async (req, res) => {
    const file = req.file;
    if (!file) throw badRequest('FILE_REQUIRED');
    try {
      const ctx = await partnerContextOf(req);
      const c = await contractCase(ctx, String(req.params.id));
      if (!ctx.partner.active) throw forbidden('PARTNER_INACTIVE');
      const out = await uploadPaperSigned(c.id, { userId: req.user!.id, label: `${ctx.partner.isReferrer ? 'Referal ' : 'Partnyor '}${ctx.partner.name}`, partnerId: ctx.partner.id }, file, metaOf(req));
      await audit(req, 'PARTNER_CONTRACT_PAPER_UPLOADED', `case:${c.id}`, { partnerId: ctx.partner.id, role: ctx.role, documentId: out.documentId, requestId: out.requestId });
      res.status(201).json({ ok: true, contract: await partnerContractView(c.id) });
    } catch (err) {
      await fs.unlink(path.join(config.uploads.privateDir, file.filename)).catch(() => undefined);
      throw err;
    }
  },
);

partnerOnBehalfRouter.get('/office-slots', async (req, res) => {
  const ctx = await partnerContextOf(req);
  requireClientList(ctx);
  requireFlag(ctx, 'officeVisit');
  const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { locale: true } });
  res.json({ slots: await freeOfficeSlots(), offices: await listOffices(user?.locale ?? 'az') });
});

partnerOnBehalfRouter.get('/visits/pending', async (req, res) => {
  const ctx = await partnerContextOf(req);
  requireClientList(ctx);
  requireFlag(ctx, 'officeVisit');
  res.json({ items: await pendingPaymentVisits(ctx.partner.id) });
});

partnerOnBehalfRouter.post('/cases/:id/payment-visit', visitLimiter, async (req, res) => {
  const ctx = await partnerContextOf(req);
  const c = await visitCase(ctx, String(req.params.id));
  if (!ctx.partner.active) throw forbidden('PARTNER_INACTIVE');
  const body = parse(z.object({ slotId: z.string().trim().min(1).max(80) }), req.body);
  if (c.status !== 'CONTRACT_SIGNED') throw conflict('INVALID_TRANSITION');
  if ((await loadCasePayments([c.id])).get(c.id)?.paid) throw conflict('ALREADY_PAID');
  const visit = await bookOfficeVisit(c.clientId, { caseId: c.id, slotId: body.slotId, reason: 'payment', byPartner: true });
  // The partner picked the time with the client: it counts as confirmed.
  await prisma.booking.update({ where: { id: visit.id }, data: { confirmedAt: new Date() } });
  await audit(req, 'PARTNER_PAYMENT_VISIT_BOOKED', `case:${c.id}`, { partnerId: ctx.partner.id, role: ctx.role, bookingId: visit.id });
  res.status(201).json({ ok: true, bookingId: visit.id });
});

partnerOnBehalfRouter.post('/cases/:id/payment-visit/confirm', visitLimiter, async (req, res) => {
  const ctx = await partnerContextOf(req);
  const c = await visitCase(ctx, String(req.params.id));
  const out = await confirmPaymentVisit(c.id);
  await audit(req, 'PARTNER_PAYMENT_VISIT_CONFIRMED', `case:${c.id}`, { partnerId: ctx.partner.id, role: ctx.role, bookingId: out.bookingId });
  res.json({ ok: true });
});

partnerOnBehalfRouter.post('/cases/:id/payment-visit/propose-other', visitLimiter, async (req, res) => {
  const ctx = await partnerContextOf(req);
  const c = await visitCase(ctx, String(req.params.id));
  const body = parse(z.object({ message: z.string().trim().max(500).nullish() }), req.body ?? {});
  const out = await proposeOtherPaymentVisit(c.id, body.message ?? null);
  await audit(req, 'PARTNER_PAYMENT_VISIT_REPROPOSED', `case:${c.id}`, { partnerId: ctx.partner.id, role: ctx.role, bookingId: out.bookingId });
  res.json({ ok: true });
});
