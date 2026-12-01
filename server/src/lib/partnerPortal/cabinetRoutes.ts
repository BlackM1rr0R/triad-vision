import { Router } from 'express';
import { z } from 'zod';
import { audit } from '../audit.js';
import { forbidden, parse } from '../http.js';
import { clientSubmitDocuments } from '../caseFlow.js';
import { markReceivedSeen, receivedDocumentsFor } from '../receivedDocs/index.js'; // the client's "Bizdən gələn sənədlər"
import { atLeast, type DocumentLevel } from '../partnerAccess/permissions.js';
import { partnerContextOf, requireClientList, requireDocuments, type PartnerCtx } from '../partnerAccess/context.js';
import { partnerCaseOr404 } from './cases.js';
import { PARTNER_UPLOAD_TEXT } from './texts.js';

/**
 * A referrer's cabinet per OWN client (owner decision): close to what the client sees in their own cabinet. Mounted
 * into /api/partner (role AGENT, approved partner owner or active team member; lib/partnerAccess/context.ts):
 *
 *   POST /cases/:id/submit                        documents ≥ upload: "Yoxlamaya göndər" (the client's own submit)
 *   GET  /cases/:id/received-documents            documents = download: what Triad Vision sent to the client
 *   POST /cases/:id/received-documents/seen       documents = download: the referrer's own "new" marks
 *
 * The checklist and the upload are GET /cases/:id and POST /cases/:id/documents (routes/partnerPortal.ts); files open
 * through GET /cases/:id/documents/:docId/file (lib/partnerAccess/portalRoutes.ts). Every case goes through
 * `partnerCaseOr404`: only cases with `partnerId` = this partner — a downline sub-referrer's client (its own partnerId)
 * or another partner's client answers 404 CASE_NOT_FOUND. Non-referrers: 403 NOT_A_REFERRER.
 */
export const partnerCabinetRouter = Router();

/** Referrer + client list + the documents level (team members: their own capped set). */
export const requireReferrerCabinet = (ctx: PartnerCtx, level: DocumentLevel) => {
  if (!ctx.partner.isReferrer) throw forbidden('NOT_A_REFERRER');
  requireClientList(ctx);
  requireDocuments(ctx, level);
};

/** What the case page offers a referrer beyond the shared partner view (null: not a referrer). */
export const cabinetOf = (ctx: PartnerCtx, detail: { nextAction?: unknown }) =>
  ctx.partner.isReferrer && ctx.perms.clientList !== 'none'
    ? {
        submit: atLeast.documents(ctx.perms.documents, 'upload') && detail.nextAction === 'SUBMIT_DOCUMENTS',
        received: atLeast.documents(ctx.perms.documents, 'download'),
      }
    : null;

/** "Referal İlqar Abbasov" — how staff read the referrer's work on the case. */
export const referrerLabel = (ctx: PartnerCtx) => ctx.partner.name;

partnerCabinetRouter.post('/cases/:id/submit', async (req, res) => {
  const ctx = await partnerContextOf(req);
  requireReferrerCabinet(ctx, 'upload');
  const c = await partnerCaseOr404(ctx.partner.id, String(req.params.id));
  // Exactly the client's submit (same checks: open step, required documents uploaded; staff notice), done by the referrer.
  await clientSubmitDocuments(c.id, c.clientId, { actorId: req.user!.id, by: PARTNER_UPLOAD_TEXT.submittedBy(referrerLabel(ctx)) });
  await audit(req, 'PARTNER_DOCUMENTS_SUBMITTED', `case:${c.id}`, { partnerId: ctx.partner.id, source: 'PARTNER', role: ctx.role });
  res.json({ ok: true });
});

partnerCabinetRouter.get('/cases/:id/received-documents', async (req, res) => {
  const ctx = await partnerContextOf(req);
  requireReferrerCabinet(ctx, 'download');
  const c = await partnerCaseOr404(ctx.partner.id, String(req.params.id));
  // "New" marks are the referrer's own (the client's marks stay theirs). Read-only.
  res.json(await receivedDocumentsFor(c.id, req.user!.id));
});

partnerCabinetRouter.post('/cases/:id/received-documents/seen', async (req, res) => {
  const ctx = await partnerContextOf(req);
  requireReferrerCabinet(ctx, 'download');
  const c = await partnerCaseOr404(ctx.partner.id, String(req.params.id));
  const body = parse(z.object({ ids: z.array(z.string().max(40)).max(500).optional() }), req.body ?? {});
  res.json(await markReceivedSeen(c.id, req.user!.id, body.ids)); // skipped while an admin views as this login
});
