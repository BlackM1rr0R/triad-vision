import fs from 'node:fs/promises';
import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../db.js';
import { appointmentUpload, decodeOriginalName, verifyUploadedFile } from '../../middleware/upload.js';
import { parse } from '../../lib/http.js';
import { audit } from '../../lib/audit.js';
import { caseScopeWhere, withCaseScope } from '../../lib/access/index.js'; // staff case scope ({} = every case)
import { toCsv } from '../../lib/bulk/index.js';
import { toXlsx, XLSX_MIME } from '../../lib/bulk/xlsx.js';
import { MAX_VISA_FILES, VISA_EXPORT_HEADERS, visaDocWhere, visaExportRows, visaListWhere, visaValidity, type VisaRow } from '../../lib/visaScan/logic.js';
import { removeVisaScan, saveVisaScan, visaPanel } from '../../lib/visaScan/service.js';

/**
 * Visas after the decision (lib/visaScan):
 *  - /cases/:id/visa: the visa scan of an APPROVED case (upload, list, remove) + validity dates (admin case page);
 *  - /visas: "Vizalar", the list of issued visas (approved cases) with filters and CSV / Excel export.
 * Both follow the staff case scope (the access guard checks /cases/:id; the list applies caseScopeWhere).
 */
export const adminCaseVisaRouter = Router();
export const adminVisasRouter = Router();

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** Multipart date field: '' = clear the date, missing = keep it. */
const dateField = z.preprocess((v) => (v === undefined ? undefined : v === '' || v === 'null' ? null : v), z.coerce.date().nullable().optional());

adminCaseVisaRouter.get('/cases/:id/visa', async (req, res) => {
  res.json(await visaPanel(String(req.params.id)));
});

adminCaseVisaRouter.post('/cases/:id/visa', appointmentUpload.array('files', MAX_VISA_FILES), async (req, res) => {
  const uploaded = (Array.isArray(req.files) ? req.files : []) as Express.Multer.File[];
  try {
    const body = parse(z.object({ validFrom: dateField, validTo: dateField }), req.body ?? {});
    for (const f of uploaded) await verifyUploadedFile(f); // same checks as case documents (type, signature, HEIC → JPEG)
    const panel = await saveVisaScan(String(req.params.id), req.user!.id, {
      files: uploaded.map((f) => ({ filename: f.filename, originalname: decodeOriginalName(f.originalname), mimetype: f.mimetype, size: f.size })),
      validFrom: body.validFrom,
      validTo: body.validTo,
    });
    res.status(uploaded.length ? 201 : 200).json(panel);
  } catch (err) {
    // The files were not taken over by a case document: remove them from the disk.
    await Promise.all(uploaded.map((f) => fs.unlink(f.path).catch(() => undefined)));
    throw err;
  }
});

adminCaseVisaRouter.delete('/cases/:id/visa/:docId', async (req, res) => {
  res.json(await removeVisaScan(String(req.params.id), String(req.params.docId), req.user!.id));
});

const yesNo = z.enum(['true', 'false', '1', '0', 'yes', 'no']).transform((v) => v === 'true' || v === '1' || v === 'yes');

const listQuery = z.object({
  search: z.string().trim().max(120).optional(),
  validFrom: day.optional(),
  validTo: day.optional(),
  expiry: z.enum(['soon', 'expired', 'valid']).optional(),
  partnerId: z.string().trim().min(1).max(40).optional(),
  hasFile: yesNo.optional(),
  page: z.coerce.number().int().min(1).default(1),
});

const EXPORT_MAX = 5000;
const PAGE_SIZE = 50;

const loadRows = async (where: Prisma.CaseWhereInput, skip: number, take: number) => {
  const items = await prisma.case.findMany({
    where,
    // Soonest expiry first (no date last), then newest decision.
    orderBy: [{ visaValidTo: { sort: 'asc', nulls: 'last' } }, { decisionAt: 'desc' }],
    skip,
    take,
    select: {
      id: true,
      number: true,
      visaType: true,
      visaValidFrom: true,
      visaValidTo: true,
      decisionAt: true,
      client: { select: { firstName: true, lastName: true } },
      visaCategory: { select: { visaLabel: true } },
      partner: { select: { id: true, name: true } },
      referrer: { select: { id: true, name: true } },
      documents: { where: visaDocWhere, select: { id: true, originalName: true }, orderBy: { createdAt: 'asc' } },
    },
  });
  return items.map(
    (c): VisaRow & { partnerId: string | null; referrerId: string | null } => ({
      caseId: c.id,
      number: c.number,
      clientName: `${c.client.firstName} ${c.client.lastName}`.trim(),
      visaType: c.visaType,
      visaLabel: c.visaCategory?.visaLabel ?? null,
      validFrom: c.visaValidFrom,
      validTo: c.visaValidTo,
      decidedAt: c.decisionAt,
      partnerId: c.partner?.id ?? null,
      partnerName: c.partner?.name ?? null,
      referrerId: c.referrer?.id ?? null,
      referrerName: c.referrer?.name ?? null,
      files: c.documents.map((d) => ({ id: d.id, name: d.originalName })),
    }),
  );
};

adminVisasRouter.get('/', async (req, res) => {
  const q = parse(listQuery, req.query);
  const scope = await caseScopeWhere(req.user);
  const where = withCaseScope(visaListWhere(q), scope);
  const now = new Date();
  const [rows, total, soon] = await Promise.all([
    loadRows(where, (q.page - 1) * PAGE_SIZE, PAGE_SIZE),
    prisma.case.count({ where }),
    prisma.case.count({ where: withCaseScope(visaListWhere({ expiry: 'soon' }, now), scope) }),
  ]);
  res.json({ items: rows.map((r) => ({ ...r, validity: visaValidity(r.validTo, now) })), total, pageSize: PAGE_SIZE, expiringSoon: soon });
});

adminVisasRouter.get('/export', async (req, res) => {
  const q = parse(listQuery.extend({ format: z.enum(['csv', 'xlsx']).default('csv') }), req.query);
  const where = withCaseScope(visaListWhere(q), await caseScopeWhere(req.user));
  const rows = await loadRows(where, 0, EXPORT_MAX);
  // Personal data leaving the system: who exported which filter, how many rows (GDPR accountability).
  await audit(req, 'VISAS_EXPORTED', undefined, { rows: rows.length, format: q.format, filter: { ...q, page: undefined, format: undefined } });
  const file = `vizalar-${new Date().toISOString().slice(0, 10)}.${q.format}`;
  res.setHeader('Content-Disposition', `attachment; filename="${file}"`);
  if (q.format === 'xlsx') {
    res.setHeader('Content-Type', XLSX_MIME);
    res.send(await toXlsx('Vizalar', VISA_EXPORT_HEADERS, visaExportRows(rows)));
    return;
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.send(toCsv(VISA_EXPORT_HEADERS, visaExportRows(rows)));
});
