import type { Locale } from '@prisma/client';
import { prisma } from '../../db.js';
import { conflict, notFound } from '../http.js';
import { decodeOriginalName, verifyUploadedFile } from '../../middleware/upload.js';
import { notifyStaff, notifyUser } from '../notifications.js';
import { readStored, revertPaperSignature, signAsPaper, type Meta } from '../esign/service.js';
import { FLOW_V2, latestOf, stepState, type StepState } from './flow.js';

/**
 * Contract signed by hand on paper (referral clients who cannot use their account). The partner of the client downloads
 * the contract PDF, the client signs it on paper, the partner uploads the scan:
 *   - the client's signature step is done "via PAPER" (SignatureSigner.signedVia / paperDocumentId / paperUploadedById /
 *     paperUploadedAt), the scan is a case document (stage CONTRACT_SIGNED) and the request continues as usual
 *     (Triad Vision signs → approved). Nobody ever signs electronically in the client's name.
 *   - staff see it was a paper upload by the partner and can reject it with a reason: the client signer is open again
 *     (the client must sign), the scan is marked rejected, client and partner are told.
 * Only the V2 Əmək müqaviləsi while the client is the current signer (Triad Vision signs after the client) qualifies, so
 * a rejection can always reopen it.
 */

const COPY: Record<Locale, { clientTitle: string; clientBody: (n: string, reason: string) => string; partnerTitle: (c: string) => string; partnerBody: (c: string, n: string, reason: string) => string }> = {
  az: {
    clientTitle: 'Kağız üzərində imzalanmış müqavilə qəbul edilmədi',
    clientBody: (n, r) => `${n} müraciətinin kağız üzərində imzalanmış müqaviləsi qəbul edilmədi. Müqaviləni yenidən imzalamalısınız.\n\nSəbəb: ${r}`,
    partnerTitle: (c) => `Kağız müqavilə qəbul edilmədi: ${c}`,
    partnerBody: (c, n, r) => `Müştəriniz ${c} (müraciət ${n}) üçün yüklədiyiniz kağız imzalı müqavilə qəbul edilmədi. Müştəri müqaviləni yenidən imzalamalıdır (kağızda və ya kabinetində).\n\nSəbəb: ${r}`,
  },
  de: {
    clientTitle: 'Auf Papier unterschriebener Vertrag nicht akzeptiert',
    clientBody: (n, r) => `Der auf Papier unterschriebene Vertrag zu Antrag ${n} wurde nicht akzeptiert. Bitte unterschreiben Sie den Vertrag erneut.\n\nGrund: ${r}`,
    partnerTitle: (c) => `Papiervertrag nicht akzeptiert: ${c}`,
    partnerBody: (c, n, r) => `Der von Ihnen hochgeladene, auf Papier unterschriebene Vertrag Ihres Kunden ${c} (Antrag ${n}) wurde nicht akzeptiert. Der Kunde muss den Vertrag erneut unterschreiben (auf Papier oder im Kundenkonto).\n\nGrund: ${r}`,
  },
  en: {
    clientTitle: 'Your paper-signed contract was not accepted',
    clientBody: (n, r) => `The paper-signed contract for application ${n} was not accepted. Please sign the contract again.\n\nReason: ${r}`,
    partnerTitle: (c) => `Paper contract not accepted: ${c}`,
    partnerBody: (c, n, r) => `The paper-signed contract you uploaded for your client ${c} (application ${n}) was not accepted. The client must sign the contract again (on paper or in their account).\n\nReason: ${r}`,
  },
  ru: {
    clientTitle: 'Договор, подписанный на бумаге, не принят',
    clientBody: (n, r) => `Договор по заявке ${n}, подписанный на бумаге, не принят. Пожалуйста, подпишите договор повторно.\n\nПричина: ${r}`,
    partnerTitle: (c) => `Бумажный договор не принят: ${c}`,
    partnerBody: (c, n, r) => `Договор вашего клиента ${c} (заявка ${n}), подписанный на бумаге и загруженный вами, не принят. Клиент должен подписать договор повторно (на бумаге или в кабинете).\n\nПричина: ${r}`,
  },
};

const full = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`.trim();

const labourRequests = (caseId: string) =>
  prisma.signatureRequest.findMany({ where: { caseId, contractKind: 'LABOUR' }, include: { signers: { orderBy: [{ order: 'asc' }, { createdAt: 'asc' }] } }, orderBy: { createdAt: 'desc' } });

/** The Əmək müqaviləsi request that describes the case's contract now (null: none sent yet). */
const currentLabour = async (caseId: string) => latestOf(await labourRequests(caseId));

export interface PartnerContractView {
  /** A contract was sent: the partner can download it (PDF, to print). */
  available: boolean;
  state: StepState;
  fileName: string | null;
  /** The client must sign now and the paper copy can be uploaded. */
  canUploadPaper: boolean;
  /** The client's signature was recorded from a paper scan (waiting for Triad Vision / approved). */
  paper: { uploadedAt: Date; approved: boolean } | null;
  /** Staff rejected an earlier paper copy (reason, shown while the client has to sign again). */
  rejected: { at: Date; reason: string | null } | null;
}

/** What the partner's case page shows about the contract of an own client (the route already checked ownership). */
export const partnerContractView = async (caseId: string): Promise<PartnerContractView> => {
  const r = await currentLabour(caseId);
  if (!r) return { available: false, state: 'NOT_SENT', fileName: null, canUploadPaper: false, paper: null, rejected: null };
  const state = stepState(r);
  const client = r.signers.find((s) => s.role === 'CANDIDATE');
  const paper = client?.signedVia === 'PAPER' && client.paperUploadedAt ? { uploadedAt: client.paperUploadedAt, approved: !!r.approvedAt } : null;
  const canUploadPaper = r.status === 'SENT' && r.contractFlow === FLOW_V2 && state === 'CLIENT_TO_SIGN' && !!client && (client.status === 'PENDING' || client.status === 'VIEWED');
  let rejected: PartnerContractView['rejected'] = null;
  if (!paper && canUploadPaper) {
    const ev = await prisma.signatureEvent.findFirst({ where: { requestId: r.id, type: 'PAPER_REJECTED' }, orderBy: { at: 'desc' }, select: { at: true, note: true } });
    if (ev) rejected = { at: ev.at, reason: ev.note };
  }
  return { available: r.status !== 'DRAFT', state, fileName: r.originalName, canUploadPaper, paper, rejected };
};

/** The contract PDF the partner prints for the client (the original, unsigned file of the running request). */
export const partnerContractFile = async (caseId: string) => {
  const r = await currentLabour(caseId);
  if (!r) throw notFound('CONTRACT_NOT_FOUND');
  return { key: r.originalKey, name: r.originalName, buffer: () => readStored(r.originalKey) };
};

export interface PaperUploader {
  userId: string;
  /** "Referal İlqar Abbasov" — how staff read it. */
  label: string;
  partnerId: string;
}

/**
 * The partner uploads the scan of the paper-signed contract (multer file already stored in the private folder; the
 * route removes it when this throws). Never accepted twice: once the client signer is SIGNED the request moves on.
 */
export const uploadPaperSigned = async (caseId: string, by: PaperUploader, file: Express.Multer.File, meta: Meta = {}) => {
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { id: true, number: true, status: true, client: { select: { id: true, firstName: true, lastName: true } } } });
  if (!c) throw notFound('CASE_NOT_FOUND');
  if (c.status !== 'CONTRACT_SENT') throw conflict('NOTHING_TO_SIGN');
  const r = await currentLabour(caseId);
  if (!r || r.status !== 'SENT' || r.contractFlow !== FLOW_V2) throw conflict('NOTHING_TO_SIGN');
  const client = r.signers.find((s) => s.role === 'CANDIDATE');
  if (!client || stepState(r) !== 'CLIENT_TO_SIGN' || (client.status !== 'PENDING' && client.status !== 'VIEWED')) throw conflict('NOTHING_TO_SIGN');
  await verifyUploadedFile(file); // same content check as every case upload (type vs. bytes; removes the file when it fails)
  const doc = await prisma.document.create({
    data: {
      caseId: c.id,
      stage: 'CONTRACT_SIGNED',
      originalName: `${c.number}-contract-paper-signed-${decodeOriginalName(file.originalname)}`.slice(0, 200),
      storedName: file.filename,
      mimeType: file.mimetype,
      size: file.size,
      uploadedById: by.userId,
    },
  });
  try {
    await signAsPaper(client.id, { documentId: doc.id, uploadedById: by.userId, uploaderLabel: by.label }, meta);
  } catch (err) {
    await prisma.document.delete({ where: { id: doc.id } }).catch(() => undefined);
    throw err;
  }
  await prisma.caseEvent.create({ data: { caseId: c.id, type: 'CONTRACT_PAPER_UPLOADED', note: `${by.label}: paper-signed contract uploaded`.slice(0, 500), actorId: by.userId, visibleToClient: false } }).catch(() => undefined);
  await notifyStaff(
    `${c.number}: müqavilə kağız üzərində imzalanıb`,
    `${by.label} müştəri ${full(c.client)} adından kağız üzərində imzalanmış müqavilənin skanını yüklədi. Müştərinin imzası «kağızda» kimi qeyd olundu. Skanı yoxlayın: düzgündürsə Triad Vision imzalasın, deyilsə səbəb göstərərək rədd edin (müştəri yenidən imzalamalı olacaq).`,
    { caseId: c.id, link: `/admin/cases/${c.id}`, type: 'CONTRACT_PAPER_UPLOADED' },
  ).catch(() => undefined);
  return { documentId: doc.id, requestId: r.id };
};

/**
 * Staff reject the paper signature (reason required): the client must sign again, the scan is marked rejected, client and
 * partner are told. 409 when the contract was not paper-signed or Triad Vision already signed.
 */
export const rejectPaperSigned = async (caseId: string, reason: string, actor: { id: string }, meta: Meta = {}) => {
  const why = reason.trim().slice(0, 500);
  const r = await currentLabour(caseId);
  const client = r?.signers.find((s) => s.role === 'CANDIDATE');
  if (!r || !client || client.signedVia !== 'PAPER') throw conflict('NOT_PAPER_SIGNED');
  const done = await revertPaperSignature(client.id, why, actor.id, { ...meta, actorId: actor.id });
  if (done.paperDocumentId) await prisma.document.updateMany({ where: { id: done.paperDocumentId }, data: { status: 'REJECTED', reviewNote: why } });
  await prisma.caseEvent.create({ data: { caseId, type: 'CONTRACT_PAPER_REJECTED', note: why, actorId: actor.id, visibleToClient: false } }).catch(() => undefined);
  const c = await prisma.case.findUnique({
    where: { id: caseId },
    select: { id: true, number: true, client: { select: { id: true, firstName: true, lastName: true, locale: true } } },
  });
  if (c) {
    const t = COPY[c.client.locale] ?? COPY.az;
    await notifyUser(c.client.id, { type: 'CONTRACT_PAPER_REJECTED', title: t.clientTitle, body: t.clientBody(c.number, why), link: `/account/cases/${c.id}#contract`, caseId: c.id, email: true }).catch(() => undefined);
    if (done.paperUploadedById) {
      const partner = await prisma.user.findUnique({ where: { id: done.paperUploadedById }, select: { id: true, locale: true, role: true } });
      if (partner?.role === 'AGENT') {
        const pt = COPY[partner.locale] ?? COPY.az;
        await notifyUser(partner.id, { type: 'PARTNER_PAPER_CONTRACT_REJECTED', title: pt.partnerTitle(full(c.client)), body: pt.partnerBody(full(c.client), c.number, why), link: `/partner/clients/${c.id}`, caseId: c.id, push: false }).catch(() => undefined);
      }
    }
  }
  return { requestId: done.requestId };
};
