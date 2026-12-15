import fs from 'node:fs/promises';
import { Router, type Request, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { appointmentUpload, decodeOriginalName, documentUpload, verifyUploadedFile } from '../middleware/upload.js';
import { audit } from '../lib/audit.js';
import { badRequest, forbidden, notFound, parse } from '../lib/http.js';
import { visitView } from '../lib/clientProcess/office.js';
import { CODE95_CURRENCIES } from '../lib/code95/flow.js';
import { bookCode95Visit, cancelCode95, code95ViewFor, completeCode95, confirmCode95Visit, markTruckDocsOk, proposeOtherCode95Visit, recordCode95Payment, requestCode95, scheduleCode95, skipCode95, unscheduleCode95, uploadTruckDoc } from '../lib/code95/service.js';
import { TRUCK_DOC_KEYS } from '../lib/code95/gate.js';
import { CODE95_TZ, appointmentInstant, isAppointmentAt, isAppointmentTz } from '../lib/caseAppointment/tz.js';
import { partnerContextOf, requireClientList, requireFlag } from '../lib/partnerAccess/context.js';
import { partnerCaseOr404 } from '../lib/partnerPortal/cases.js';

/**
 * "Cod 95 müraciəti" (lib/code95). Three routers:
 *
 * Client (/api/code95, own cases only — anything else 404 CASE_NOT_FOUND):
 *   GET  /cases/:id                 the section: eligible / application / booked payment visit / appointment files
 *   POST /cases/:id/request         "Müraciət et" (APPROVED truck driver case)
 *   POST /cases/:id/visit           { slotId } office visit to pay (reason code95) → PAYMENT_DUE
 *   POST /cases/:id/cancel          { reason? } only before paying
 *   POST /cases/:id/truck-docs      multipart { key: ADR | DRIVER_CARD, file } optional ADR / Taxo kartı after the visa
 *
 * Staff (admin router, area cases — routeMap '/admin/cases/:id/code95'):
 *   GET  /cases/:id/code95                       view (+ cancel reason)
 *   POST /cases/:id/code95                       open the application for the client
 *   POST /cases/:id/code95/payment               { amountCents, currency, note? } "Ödəniş alındı" → ClientPayment (Finance)
 *   POST /cases/:id/code95/appointment           { at, place, note?, removeDocumentIds? } + files (multipart) "Litvada görüş"
 *   POST /cases/:id/code95/appointment/cancel    { reason? } the appointment only (→ PAID)
 *   POST /cases/:id/code95/complete              optional file "file" (the certificate) "Tamamlandı"
 *   POST /cases/:id/code95/cancel                { reason } the whole application
 *   POST /cases/:id/code95/visit/confirm         confirm the client's payment visit ("Təsdiqlə")
 *   POST /cases/:id/code95/visit/other           { message? } "Başqa vaxt təklif et" (the booking is released)
 *   POST /cases/:id/code95/truck-docs/ok         "ADR / Taxo kartı: OK" (the arrival plan opens)
 *   POST /cases/:id/code95/skip                  { reason? } skip the Cod 95 step after the visa
 *
 * Referrer (/api/partner, read-only): GET /cases/:id/code95 — status of an own client's application.
 */

// ─── Client ─────────────────────────────────────────────────────────

export const code95Router = Router();
code95Router.use(requireAuth);

const ownCase = async (caseId: string, userId: string) => {
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { id: true, clientId: true, deletedAt: true } });
  if (!c || c.clientId !== userId || c.deletedAt) throw notFound('CASE_NOT_FOUND');
  return c;
};

code95Router.get('/cases/:id', async (req, res) => {
  const c = await ownCase(String(req.params.id), req.user!.id);
  res.json({ code95: await code95ViewFor(c.id) });
});

code95Router.post('/cases/:id/request', async (req, res) => {
  const c = await ownCase(String(req.params.id), req.user!.id);
  await requestCode95(c.id, { id: req.user!.id, kind: 'CLIENT' });
  res.status(201).json({ code95: await code95ViewFor(c.id) });
});

code95Router.post('/cases/:id/visit', async (req, res) => {
  const { slotId } = parse(z.object({ slotId: z.string().min(1).max(100) }), req.body ?? {});
  const c = await ownCase(String(req.params.id), req.user!.id);
  const visit = await bookCode95Visit(req.user!.id, c.id, slotId);
  res.status(201).json({ visit: visitView(visit), code95: await code95ViewFor(c.id) });
});

code95Router.post(
  '/cases/:id/truck-docs',
  (req, res, next) => documentUpload.single('file')(req, res, next),
  async (req, res) => {
    const file = req.file;
    try {
      if (!file) throw badRequest('FILE_REQUIRED');
      const { key } = parse(z.object({ key: z.enum(TRUCK_DOC_KEYS) }), req.body ?? {});
      const c = await ownCase(String(req.params.id), req.user!.id);
      await verifyUploadedFile(file);
      await uploadTruckDoc(req.user!.id, c.id, key, { filename: file.filename, originalname: decodeOriginalName(file.originalname), mimetype: file.mimetype, size: file.size });
      res.status(201).json({ code95: await code95ViewFor(c.id) });
    } catch (err) {
      if (file) await fs.unlink(file.path).catch(() => undefined);
      throw err;
    }
  },
);

code95Router.post('/cases/:id/cancel', async (req, res) => {
  const { reason } = parse(z.object({ reason: z.string().trim().max(500).optional() }), req.body ?? {});
  const c = await ownCase(String(req.params.id), req.user!.id);
  await cancelCode95(c.id, { id: req.user!.id, kind: 'CLIENT' }, reason ?? null);
  res.json({ code95: await code95ViewFor(c.id) });
});

// ─── Staff ──────────────────────────────────────────────────────────

export const adminCode95Router = Router();

const ensureCase = async (id: string) => {
  const c = await prisma.case.findUnique({ where: { id }, select: { id: true } });
  if (!c) throw notFound('CASE_NOT_FOUND');
  return c;
};

const staffView = async (caseId: string) => ({ code95: await code95ViewFor(caseId, new Date(), { staff: true }) });

/** Multipart fields arrive as strings: "id1" / '["id1","id2"]' → string[]. */
const listOfIds = (v: unknown) => {
  if (typeof v !== 'string') return v;
  const t = v.trim();
  if (!t) return [];
  if (t.startsWith('[')) {
    try {
      return JSON.parse(t) as unknown;
    } catch {
      return v;
    }
  }
  return [t];
};

const cleanup = (files: Express.Multer.File[]) => Promise.all(files.map((f) => fs.unlink(f.path).catch(() => undefined)));
const uploadOf = (f: Express.Multer.File) => ({ filename: f.filename, originalname: decodeOriginalName(f.originalname), mimetype: f.mimetype, size: f.size });

/** Runs the handler; uploaded files not taken over by a document are removed from the disk on failure. */
const withFiles = (fn: (req: Request, res: Response, files: Express.Multer.File[]) => Promise<void>) => async (req: Request, res: Response) => {
  const files = (Array.isArray(req.files) ? req.files : req.file ? [req.file] : []) as Express.Multer.File[];
  try {
    for (const f of files) await verifyUploadedFile(f);
    await fn(req, res, files);
  } catch (err) {
    await cleanup(files);
    throw err;
  }
};

const multi: RequestHandler = (req, res, next) => (req.is('multipart/form-data') ? appointmentUpload.array('files', 5)(req, res, next) : next());
const single: RequestHandler = (req, res, next) => (req.is('multipart/form-data') ? documentUpload.single('file')(req, res, next) : next());

adminCode95Router.get('/cases/:id/code95', async (req, res) => {
  const c = await ensureCase(String(req.params.id));
  res.json(await staffView(c.id));
});

adminCode95Router.post('/cases/:id/code95', async (req, res) => {
  const c = await ensureCase(String(req.params.id));
  await requestCode95(c.id, { id: req.user!.id, kind: 'STAFF' });
  await audit(req, 'CODE95_REQUESTED', c.id, {});
  res.status(201).json(await staffView(c.id));
});

adminCode95Router.post('/cases/:id/code95/payment', async (req, res) => {
  const body = parse(
    z.object({ amountCents: z.coerce.number().int().min(1).max(100_000_000), currency: z.enum(CODE95_CURRENCIES).default('AZN'), note: z.string().trim().max(300).optional() }),
    req.body ?? {},
  );
  const c = await ensureCase(String(req.params.id));
  const out = await recordCode95Payment(c.id, req.user!.id, body);
  await audit(req, 'CODE95_PAYMENT_RECEIVED', c.id, { paymentId: out.paymentId, amountCents: body.amountCents, currency: body.currency });
  res.status(201).json(await staffView(c.id));
});

const scheduleSchema = z.object({
  /** Wall time at the place "YYYY-MM-DDTHH:mm" (read in `tz`, default Europe/Vilnius) or an ISO instant. */
  at: z.string().trim().min(10).max(40).refine(isAppointmentAt, 'INVALID_DATE'),
  tz: z.string().trim().max(40).optional(),
  place: z.string().trim().min(3).max(300),
  note: z.string().trim().max(2000).optional(),
  removeDocumentIds: z.preprocess(listOfIds, z.array(z.string().min(1).max(40)).max(20).optional()),
});

adminCode95Router.post(
  '/cases/:id/code95/appointment',
  multi,
  withFiles(async (req, res, files) => {
    const body = parse(scheduleSchema, req.body ?? {});
    const c = await ensureCase(String(req.params.id));
    const tz = isAppointmentTz(body.tz) ? body.tz : CODE95_TZ;
    const at = appointmentInstant(body.at, tz);
    if (!at) throw badRequest('INVALID_DATE');
    const out = await scheduleCode95(c.id, req.user!.id, { at, tz, place: body.place, note: body.note ?? null, files: { add: files.map(uploadOf), removeIds: body.removeDocumentIds ?? [] } });
    await audit(req, out.rescheduled ? 'CODE95_RESCHEDULED' : 'CODE95_SCHEDULED', c.id, { at: at.toISOString(), tz, files: files.length });
    res.json(await staffView(c.id));
  }),
);

adminCode95Router.post('/cases/:id/code95/appointment/cancel', async (req, res) => {
  const { reason } = parse(z.object({ reason: z.string().trim().max(500).optional() }), req.body ?? {});
  const c = await ensureCase(String(req.params.id));
  await unscheduleCode95(c.id, req.user!.id, reason ?? null);
  await audit(req, 'CODE95_APPOINTMENT_CANCELLED', c.id, {});
  res.json(await staffView(c.id));
});

adminCode95Router.post(
  '/cases/:id/code95/complete',
  single,
  withFiles(async (req, res, files) => {
    const c = await ensureCase(String(req.params.id));
    const out = await completeCode95(c.id, req.user!.id, files[0] ? uploadOf(files[0]) : null);
    await audit(req, 'CODE95_COMPLETED', c.id, { certificateDocumentId: out.certificateDocumentId });
    res.json(await staffView(c.id));
  }),
);

adminCode95Router.post('/cases/:id/code95/cancel', async (req, res) => {
  const { reason } = parse(z.object({ reason: z.string().trim().min(3).max(500) }), req.body ?? {});
  const c = await ensureCase(String(req.params.id));
  await cancelCode95(c.id, { id: req.user!.id, kind: 'STAFF' }, reason);
  await audit(req, 'CODE95_CANCELLED', c.id, { reason });
  res.json(await staffView(c.id));
});

adminCode95Router.post('/cases/:id/code95/visit/confirm', async (req, res) => {
  const c = await ensureCase(String(req.params.id));
  const out = await confirmCode95Visit(c.id);
  await audit(req, 'CODE95_VISIT_CONFIRMED', c.id, { bookingId: out.bookingId });
  res.json(await staffView(c.id));
});

adminCode95Router.post('/cases/:id/code95/visit/other', async (req, res) => {
  const { message } = parse(z.object({ message: z.string().trim().max(500).optional() }), req.body ?? {});
  const c = await ensureCase(String(req.params.id));
  const out = await proposeOtherCode95Visit(c.id, message ?? null);
  await audit(req, 'CODE95_VISIT_OTHER_TIME', c.id, { bookingId: out.bookingId });
  res.json(await staffView(c.id));
});

adminCode95Router.post('/cases/:id/code95/truck-docs/ok', async (req, res) => {
  const c = await ensureCase(String(req.params.id));
  await markTruckDocsOk(c.id, req.user!.id);
  await audit(req, 'CODE95_TRUCK_DOCS_OK', c.id, {});
  res.json(await staffView(c.id));
});

adminCode95Router.post('/cases/:id/code95/skip', async (req, res) => {
  const { reason } = parse(z.object({ reason: z.string().trim().max(500).optional() }), req.body ?? {});
  const c = await ensureCase(String(req.params.id));
  await skipCode95(c.id, req.user!.id, reason ?? null);
  await audit(req, 'CODE95_SKIPPED', c.id, { reason: reason ?? null });
  res.json(await staffView(c.id));
});

// ─── Referrer (read-only) ───────────────────────────────────────────

export const partnerCode95Router = Router();

partnerCode95Router.get('/cases/:id/code95', async (req, res) => {
  const ctx = await partnerContextOf(req);
  if (!ctx.partner.isReferrer) throw forbidden('NOT_A_REFERRER');
  requireClientList(ctx);
  requireFlag(ctx, 'caseStage');
  const c = await partnerCaseOr404(ctx.partner.id, String(req.params.id));
  const v = await code95ViewFor(c.id);
  // Status, dates and place only: no files, no money.
  const a = v.application;
  res.json({
    code95: {
      caseId: v.caseId,
      visible: v.visible,
      eligible: v.eligible,
      application: a ? { status: a.status, requestedAt: a.requestedAt, paidAt: a.paidAt, appointmentAt: a.appointmentAt, appointmentPlace: a.appointmentPlace, daysLeft: a.daysLeft, completedAt: a.completedAt, cancelledAt: a.cancelledAt } : null,
      visit: v.visit ? { startsAt: v.visit.startsAt } : null,
    },
  });
});
