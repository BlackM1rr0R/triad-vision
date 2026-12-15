import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../../config.js';
import { prisma } from '../../db.js';
import { badRequest, conflict, notFound } from '../http.js';
import { copyDocumentToDrive } from '../drive/caseFolders.js';
import { MAX_VISA_FILES, VISA_DRIVE_FOLDER, validRangeOk, visaDocName, visaDocWhere } from './logic.js';

/** What the upload route hands over for each verified file (multer's stored file). */
export interface VisaUpload {
  filename: string;
  originalname: string;
  mimetype: string;
  size: number;
}

/** The visa scans of a case (stage VISA documents named by the marker), oldest first. */
export const listVisaDocs = (caseId: string) =>
  prisma.document.findMany({
    where: { caseId, ...visaDocWhere },
    select: { id: true, originalName: true, mimeType: true, size: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });

/** Visa panel of the admin case page: the files plus the validity dates. */
export const visaPanel = async (caseId: string) => {
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { id: true, status: true, visaValidFrom: true, visaValidTo: true, visaType: true } });
  if (!c) throw notFound('CASE_NOT_FOUND');
  return { status: c.status, visaType: c.visaType, validFrom: c.visaValidFrom, validTo: c.visaValidTo, files: await listVisaDocs(caseId), maxFiles: MAX_VISA_FILES };
};

/**
 * Stores the visa scan(s) of an APPROVED case: one case document per file (stage VISA, ACCEPTED, staff uploader,
 * "Viza — <case number>.<ext>"), a copy in the client's drive folder "Visum", and a client-visible case event
 * (the client sees the file in "Bizdən gələn sənədlər" with the "new" badge). Optionally updates the validity dates. The files stay on disk only when stored here.
 */
export const saveVisaScan = async (
  caseId: string,
  actorId: string,
  input: { files: VisaUpload[]; validFrom?: Date | null; validTo?: Date | null },
) => {
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { id: true, number: true, status: true, visaValidFrom: true, visaValidTo: true } });
  if (!c) throw notFound('CASE_NOT_FOUND');
  if (c.status !== 'APPROVED') throw conflict('VISA_NOT_APPROVED');
  const from = input.validFrom === undefined ? c.visaValidFrom : input.validFrom;
  const to = input.validTo === undefined ? c.visaValidTo : input.validTo;
  if (!validRangeOk(from, to)) throw badRequest('INVALID_VISA_DATES');
  const current = await listVisaDocs(caseId);
  if (current.length + input.files.length > MAX_VISA_FILES) throw badRequest('TOO_MANY_VISA_FILES');

  if (input.validFrom !== undefined || input.validTo !== undefined) {
    await prisma.case.update({ where: { id: caseId }, data: { visaValidFrom: from, visaValidTo: to } });
  }
  const taken = current.map((d) => d.originalName);
  const created: string[] = [];
  for (const f of input.files) {
    const originalName = visaDocName(c.number, f.originalname, taken);
    taken.push(originalName);
    const doc = await prisma.document.create({
      data: { caseId, stage: 'VISA', originalName, storedName: f.filename, mimeType: f.mimetype, size: f.size, status: 'ACCEPTED', uploadedById: actorId },
    });
    created.push(doc.id);
    await copyDocumentToDrive(doc.id, { folder: VISA_DRIVE_FOLDER }); // never throws
  }
  if (created.length) {
    await prisma.caseEvent.create({ data: { caseId, type: 'STAFF_DOCUMENT_UPLOADED', note: taken.slice(-created.length).join(', '), actorId, visibleToClient: true } });
  }
  return visaPanel(caseId);
};

/** Removes one visa scan: the case document (row + stored file) and its drive copy (to the bin). */
export const removeVisaScan = async (caseId: string, documentId: string, actorId: string) => {
  const doc = await prisma.document.findFirst({ where: { id: documentId, caseId, ...visaDocWhere }, select: { id: true, storedName: true, originalName: true } });
  if (!doc) throw notFound('VISA_FILE_NOT_FOUND');
  await prisma.driveNode.updateMany({ where: { documentId: doc.id, deletedAt: null }, data: { deletedAt: new Date(), deletedById: actorId } });
  await prisma.document.delete({ where: { id: doc.id } });
  await fs.unlink(path.join(config.uploads.privateDir, path.basename(doc.storedName))).catch(() => undefined);
  await prisma.caseEvent.create({ data: { caseId, type: 'CASE_UPDATED', note: `Viza faylı silindi: ${doc.originalName}`, actorId, visibleToClient: false } });
  return visaPanel(caseId);
};
