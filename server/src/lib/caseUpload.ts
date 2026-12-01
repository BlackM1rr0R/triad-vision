import type { CaseStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db.js';
import { decodeOriginalName, verifyUploadedFile } from '../middleware/upload.js';
import { badRequest, conflict, parse } from './http.js';
import { CLIENT_UPLOAD_STAGE } from './caseFlow.js';
import { notifyEarlyEmbassyUpload, notifyReplacement, resolveClientUploadTarget } from './clientUploadTarget.js'; // open step / replacement / early embassy
import { emitAutomationEvent } from './automation/events.js';
import { copyDocumentToDrive } from './drive/caseFolders.js';
import { linkUploadedDocument } from './docLink/service.js'; // one upload for the initial and the embassy list
import { checkCaseDocument } from './docCheck/index.js';
import { scheduleAiDocCheck } from './aiDocs/docCheck.js';
import { prepareCaseDocument, publicQuality, scheduleUploadAnalysis } from './uploadAi/index.js';
import { photoCheckOnUpload } from './photoCheck/index.js'; // biometric photo rules (PHOTO / PHOTO_2 uploads)
import { completeTasksForUpload } from './clientProcess/tasks.js';

/**
 * One file for a requirement of a client's case — the client's own upload (routes/cases.ts) and an upload a partner
 * makes on the client's behalf (lib/partnerPortal/cases.ts → partner portal) go through exactly this:
 *   - the open upload step, a replacement for a rejected document, or an early embassy document (lib/clientUploadTarget;
 *     409 UPLOAD_NOT_ALLOWED / 400 INVALID_REQUIREMENT), the content check of the stored file (lib/fileCheck),
 *   - the Document row (PENDING, `uploadedById` = who uploaded), a staff-only DOCUMENT_UPLOADED event, the automation hook,
 *     the copy into the client's Drive folder, the link to the matching requirement of the other list,
 *   - staff notices for replacements / early embassy uploads, automatic quality checks, photo rules, and the background
 *     AI check / recognition / client tasks.
 * The caller removes the spooled file when this throws.
 */
export const storeCaseUpload = async (input: {
  c: { id: string; number: string; status: CaseStatus };
  requirementId: unknown;
  file: Express.Multer.File;
  uploadedById: string;
  /** Appended to the file name in the event and staff notices, e.g. "(referal: İlqar Abbasov)". */
  byLabel?: string;
}) => {
  const { c, file } = input;
  const target = await resolveClientUploadTarget(c, input.requirementId);
  if (!target && !CLIENT_UPLOAD_STAGE[c.status]) throw conflict('UPLOAD_NOT_ALLOWED');
  await verifyUploadedFile(file);
  if (!target) {
    parse(z.object({ requirementId: z.string() }), { requirementId: input.requirementId });
    throw badRequest('INVALID_REQUIREMENT');
  }
  const { stage, requirement } = target;
  const doc = await prisma.document.create({
    data: {
      caseId: c.id,
      requirementId: requirement.id,
      stage,
      originalName: decodeOriginalName(file.originalname).slice(0, 200),
      storedName: file.filename,
      mimeType: file.mimetype,
      size: file.size,
      uploadedById: input.uploadedById,
    },
  });
  const label = input.byLabel ? `${doc.originalName} ${input.byLabel}` : doc.originalName;
  await prisma.caseEvent.create({ data: { caseId: c.id, type: 'DOCUMENT_UPLOADED', note: label.slice(0, 500), actorId: input.uploadedById, visibleToClient: false } });
  void emitAutomationEvent({ type: 'DOCUMENT_UPLOADED', entityType: 'document', entityId: doc.id, caseId: c.id }); // automation hook
  void copyDocumentToDrive(doc.id, { pending: true }); // into the client folder right away: "<client>/Reisepass" … (never throws)
  await linkUploadedDocument(doc.id); // also attached to the matching requirement of the other list (never throws)
  if (target.replacement) await notifyReplacement(c, requirement, label);
  if (target.early) await notifyEarlyEmbassyUpload(c, requirement, label); // no hand-in follows yet: staff are told
  // Automatic quality checks (PDF readable, photo is an image, resolution, passport MRZ/expiry); never throws.
  const checks = await checkCaseDocument(doc.id);
  // Smart uploads: scan quality (blur, darkness, glare, cut-off) for instant feedback; never throws.
  const quality = publicQuality(await prepareCaseDocument(doc.id));
  const photoCheck = await photoCheckOnUpload(doc.id); // biometric photo checklist (never throws)
  scheduleAiDocCheck(doc.id); // AI check against the requirement, in the background (checks.ai)
  scheduleUploadAnalysis({ documentId: doc.id }); // recognition + proposals, in the background
  void completeTasksForUpload(doc.id); // client tasks linked to this requirement are done (never throws)
  return { doc, requirement, target, checks, quality, photoCheck };
};
