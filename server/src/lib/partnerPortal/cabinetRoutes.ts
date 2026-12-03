import { Router } from 'express';
import { z } from 'zod';
import { audit } from '../audit.js';
import type { Locale } from '@prisma/client';
import { prisma } from '../../db.js';
import { conflict, forbidden, limiter, parse } from '../http.js';
import { notifyUser } from '../notifications.js';
import { sendReferredClientVerification } from '../emailVerification.js';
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
 *   POST /cases/:id/verification                  documents ≥ upload: the client's e-mail verification link again (rate-limited)
 *   POST /cases/:id/remind-sign                   client list: "Müştəriyə xatırlatma göndər" — the client signs in their own
 *                                                 cabinet (notification + e-mail, rate-limited); the referrer never signs
 *
 * Uploads and "Yoxlamaya göndər" need the client's verified e-mail (409 CLIENT_EMAIL_NOT_VERIFIED, `assertClientVerified`).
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

/** Whether the client of a case confirmed their e-mail (referrer uploads wait for it). */
export const clientEmailVerified = async (clientId: string) =>
  !!(await prisma.user.findUnique({ where: { id: clientId }, select: { emailVerifiedAt: true } }))?.emailVerifiedAt;

/** A referrer may upload / submit for a client only after the client verified their e-mail (409 CLIENT_EMAIL_NOT_VERIFIED). */
export const assertClientVerified = async (clientId: string) => {
  if (!(await clientEmailVerified(clientId))) throw conflict('CLIENT_EMAIL_NOT_VERIFIED');
};

/** What the case page offers a referrer beyond the shared partner view (null: not a referrer). */
export const cabinetOf = async (ctx: PartnerCtx, detail: { id: string; nextAction?: unknown }) => {
  if (!ctx.partner.isReferrer || ctx.perms.clientList === 'none') return null;
  const row = await prisma.case.findUnique({ where: { id: detail.id }, select: { client: { select: { emailVerifiedAt: true } } } });
  const verified = !!row?.client.emailVerifiedAt;
  const upload = atLeast.documents(ctx.perms.documents, 'upload');
  return {
    submit: upload && verified && detail.nextAction === 'SUBMIT_DOCUMENTS',
    received: atLeast.documents(ctx.perms.documents, 'download'),
    /** false: uploads wait for the client's e-mail verification (the UI offers "Təsdiq məktubunu yenidən göndər"). */
    clientEmailVerified: verified,
    canUpload: upload && verified,
    /** The client must sign the contract in their own cabinet: the referrer can only send a reminder. */
    remindSign: detail.nextAction === 'SIGN_CONTRACT',
  };
};

/** "Referal İlqar Abbasov" — how staff read the referrer's work on the case. */
export const referrerLabel = (ctx: PartnerCtx) => ctx.partner.name;

partnerCabinetRouter.post('/cases/:id/submit', async (req, res) => {
  const ctx = await partnerContextOf(req);
  requireReferrerCabinet(ctx, 'upload');
  const c = await partnerCaseOr404(ctx.partner.id, String(req.params.id));
  await assertClientVerified(c.clientId);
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

const verifyLimiter = limiter({ windowMs: 60 * 60 * 1000, limit: 3, keyGenerator: (req) => `referrer-verify:${req.user?.id ?? 'anon'}:${String(req.params.id).slice(0, 40)}` });
const remindLimiter = limiter({ windowMs: 6 * 60 * 60 * 1000, limit: 2, keyGenerator: (req) => `referrer-remind:${req.user?.id ?? 'anon'}:${String(req.params.id).slice(0, 40)}` });

partnerCabinetRouter.post('/cases/:id/verification', verifyLimiter, async (req, res) => {
  const ctx = await partnerContextOf(req);
  requireReferrerCabinet(ctx, 'upload');
  const c = await partnerCaseOr404(ctx.partner.id, String(req.params.id));
  if (await clientEmailVerified(c.clientId)) throw conflict('CLIENT_ALREADY_VERIFIED');
  await sendReferredClientVerification(c.clientId, ctx.partner.name);
  await audit(req, 'PARTNER_CLIENT_VERIFICATION_SENT', `user:${c.clientId}`, { partnerId: ctx.partner.id, caseId: c.id, role: ctx.role });
  res.json({ ok: true });
});

const REMIND_TEXT: Record<'az' | 'de' | 'en' | 'ru', { title: string; body: (p: string, n: string) => string; cta: string }> = {
  az: { title: 'Müqaviləni imzalamağınız gözlənilir', body: (p, n) => `${p} xatırladır: müraciət ${n} üzrə müqaviləni şəxsi kabinetinizdə imzalayın.`, cta: 'Müqaviləyə bax' },
  de: { title: 'Bitte unterschreiben Sie den Vertrag', body: (p, n) => `${p} erinnert Sie: Bitte unterschreiben Sie den Vertrag zu Antrag ${n} in Ihrem Kundenkonto.`, cta: 'Zum Vertrag' },
  en: { title: 'Please sign your contract', body: (p, n) => `${p} reminds you: please sign the contract for application ${n} in your account.`, cta: 'Open the contract' },
  ru: { title: 'Пожалуйста, подпишите договор', body: (p, n) => `${p} напоминает: подпишите договор по заявке ${n} в личном кабинете.`, cta: 'Открыть договор' },
};

partnerCabinetRouter.post('/cases/:id/remind-sign', remindLimiter, async (req, res) => {
  const ctx = await partnerContextOf(req);
  if (!ctx.partner.isReferrer) throw forbidden('NOT_A_REFERRER');
  requireClientList(ctx);
  const c = await partnerCaseOr404(ctx.partner.id, String(req.params.id));
  if (c.status !== 'CONTRACT_SENT' && c.status !== 'CONTRACT_SIGNED') throw conflict('NOTHING_TO_SIGN');
  const client = await prisma.user.findUnique({ where: { id: c.clientId }, select: { locale: true } });
  const t = REMIND_TEXT[(client?.locale ?? 'az') as Locale as keyof typeof REMIND_TEXT] ?? REMIND_TEXT.az;
  await notifyUser(c.clientId, { type: 'CONTRACT_SIGN_REMINDER', title: t.title, body: t.body(ctx.partner.name, c.number), link: `/account/cases/${c.id}`, caseId: c.id, ctaLabel: t.cta, forceEmail: true });
  await audit(req, 'PARTNER_SIGN_REMINDER_SENT', `case:${c.id}`, { partnerId: ctx.partner.id, role: ctx.role });
  res.json({ ok: true });
});
