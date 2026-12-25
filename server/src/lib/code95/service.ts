import fs from 'node:fs/promises';
import path from 'node:path';
import type { Code95Application, Locale } from '@prisma/client';
import { config } from '../../config.js';
import { prisma } from '../../db.js';
import { badRequest, conflict, forbidden, notFound } from '../http.js';
import { notifyStaff, notifyUser } from '../notifications.js';
import { copyDocumentToDrive } from '../drive/caseFolders.js';
import { bookOfficeVisit } from '../clientProcess/office.js';
import { fmtWhen } from '../clientProcess/texts.js';
import { CODE95_CASE_STATUSES, CODE95_VISIT_REASON, code95Transition, daysUntil, type Code95Action, type Code95Actor, type TransitionCtx } from './flow.js';
import { CODE95_APPOINTMENT_DOC_TITLE, CODE95_CERT_TITLE, CODE95_NOTES, CODE95_STAFF, type Code95Note } from './texts.js';
import { CODE95_FOLDER, TRUCK_DRIVER_REQUIREMENTS, TRUCK_REQUIREMENT_FOLDER, isTruckCase } from './truck.js';
import { afterVisaStep, TRUCK_DOC_KEYS, type TruckDocKey } from './gate.js';
import { CODE95_TZ, apptTz, formatAppointment } from '../caseAppointment/tz.js';

/**
 * "Cod 95 müraciəti" after the visa (flow: lib/code95/flow.ts). The payment is a ClientPayment of the case (method
 * CASH, note "Cod 95") so Finance and the exports list it; the office visit is a normal office booking with the
 * reason "code95" (lib/clientProcess/office). Appointment files and the certificate are case documents (stage OTHER,
 * accepted → the client sees them) with a copy in the client folder "Code 95". Every step tells the client.
 */

export const MAX_CODE95_FILES = 5;

const caseSelect = {
  id: true,
  number: true,
  status: true,
  clientId: true,
  profession: true,
  visaCategory: { select: { slug: true } },
  client: { select: { firstName: true, lastName: true, locale: true } },
  code95Application: true,
  code95SkippedAt: true,
  truckDocsOkAt: true,
} as const;

const loadCase = async (caseId: string) => {
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: caseSelect });
  if (!c) throw notFound('CASE_NOT_FOUND');
  return c;
};
type CaseRow = Awaited<ReturnType<typeof loadCase>>;

const truckOf = (c: Pick<CaseRow, 'profession' | 'visaCategory'>) => isTruckCase({ categorySlug: c.visaCategory?.slug, profession: c.profession });

/** Pure: can the case ask for Cod 95 (truck driver, visa approved)? */
export const code95Eligible = (c: { status: CaseRow['status']; profession: string | null; categorySlug?: string | null }) =>
  CODE95_CASE_STATUSES.includes(c.status) && isTruckCase({ categorySlug: c.categorySlug, profession: c.profession });

/** Runs the pure rule; maps its error codes to HTTP errors. */
const step = (c: CaseRow, action: Code95Action, ctx: Omit<TransitionCtx, 'caseStatus' | 'truck'>) => {
  const out = code95Transition(c.code95Application?.status ?? null, action, { ...ctx, caseStatus: c.status, truck: truckOf(c) });
  if (out.ok) return out.to;
  if (out.code === 'FORBIDDEN') throw forbidden('FORBIDDEN');
  if (out.code === 'CODE95_NOT_FOUND') throw notFound('CODE95_NOT_FOUND');
  if (out.code === 'APPOINTMENT_IN_PAST') throw badRequest('APPOINTMENT_IN_PAST');
  throw conflict(out.code);
};

const notify = async (c: CaseRow, note: Code95Note, ctx: { at?: Date | null; tz?: string | null; place?: string | null; reason?: string | null } = {}) => {
  const locale: Locale = c.client.locale ?? 'az';
  // The Lithuanian appointment in its own zone (Europe/Vilnius, "… (Litva vaxtı)"); office visits in Baku time.
  const when = ctx.at ? (ctx.tz ? formatAppointment(ctx.at, ctx.tz, locale) : fmtWhen(ctx.at, locale)) : undefined;
  const t = (CODE95_NOTES[locale] ?? CODE95_NOTES.az)[note]({ when, place: ctx.place ?? undefined, reason: ctx.reason ?? null });
  await notifyUser(c.clientId, { type: `CODE95_${note.toUpperCase()}`, title: t.title, body: t.body, link: `/account/cases/${c.id}#code95`, caseId: c.id }).catch(() => undefined);
};

/** Internal history line (the client is told by notifications). */
const event = (caseId: string, note: string, actorId: string) =>
  prisma.caseEvent.create({ data: { caseId, type: 'CODE95', note: note.slice(0, 2000), actorId, visibleToClient: false } });

// ─── Views ──────────────────────────────────────────────────────────

const appView = (a: Code95Application | null, now: Date) =>
  a
    ? {
        id: a.id,
        status: a.status,
        requestedAt: a.requestedAt,
        /** Opened by the system after the visa: the client cannot withdraw it (staff can). */
        mandatory: !a.requestedById,
        amountCents: a.amountCents,
        currency: a.currency,
        paidAt: a.paidAt,
        appointmentAt: a.appointmentAt,
        appointmentPlace: a.appointmentPlace,
        /** IANA zone of the place (Europe/Vilnius; lib/caseAppointment/tz). */
        appointmentTz: apptTz(a.appointmentTz, CODE95_TZ),
        appointmentNote: a.appointmentNote,
        daysLeft: a.status === 'SCHEDULED' ? daysUntil(a.appointmentAt, now) : null,
        passed: a.status === 'SCHEDULED' && !!a.appointmentAt && a.appointmentAt.getTime() <= now.getTime(),
        completedAt: a.completedAt,
        certificateDocumentId: a.certificateDocumentId,
        cancelledAt: a.cancelledAt,
        cancelReason: a.cancelReason,
      }
    : null;

const upcomingVisit = async (caseId: string, now: Date) => {
  const b = await prisma.booking.findFirst({
    where: { caseId, topic: CODE95_VISIT_REASON, status: 'BOOKED', slot: { kind: 'OFFICE', endsAt: { gt: now } } },
    orderBy: { slot: { startsAt: 'asc' } },
    select: { id: true, confirmedAt: true, slot: { select: { startsAt: true, endsAt: true, location: true } } },
  });
  // confirmed = staff confirmed the time (else "Gözləyir"), like the payment visit after the Əmək müqaviləsi.
  return b ? { id: b.id, startsAt: b.slot.startsAt, endsAt: b.slot.endsAt, location: b.slot.location, confirmed: !!b.confirmedAt } : null;
};

export const listCode95Files = (caseId: string) =>
  prisma.document.findMany({
    where: { caseId, stage: 'OTHER', originalName: { startsWith: CODE95_APPOINTMENT_DOC_TITLE } },
    select: { id: true, originalName: true, mimeType: true, size: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });

/** Client cabinet / referrer (read-only) / staff: the application of a case. Read-only (no lazy writes). */
export const code95ViewFor = async (caseId: string, now = new Date(), opts: { staff?: boolean } = {}) => {
  const c = await loadCase(caseId);
  const eligible = code95Eligible({ status: c.status, profession: c.profession, categorySlug: c.visaCategory?.slug });
  const [visit, files, truckDocs] = await Promise.all([upcomingVisit(c.id, now), c.code95Application ? listCode95Files(c.id) : Promise.resolve([]), eligible ? truckDocsOf(c.id) : Promise.resolve([])]);
  const app = appView(c.code95Application, now);
  return {
    caseId: c.id,
    eligible,
    /** Order after the visa (lib/code95/gate): CODE95 → TRUCK_DOCS → ARRIVAL. */
    step: afterVisaStep({ truck: eligible, code95Status: c.code95Application?.status ?? null, code95Skipped: !!c.code95SkippedAt, truckDocsOk: !!c.truckDocsOkAt }),
    skipped: !!c.code95SkippedAt,
    truckDocsOk: !!c.truckDocsOkAt,
    /** ADR / Taxo kartı (optional) asked after the visa; staff mark the step OK. */
    truckDocs,
    /** The section is shown: eligible, or an application exists. */
    visible: eligible || !!c.code95Application,
    application: app && !opts.staff ? { ...app, cancelReason: null } : app,
    visit,
    files: files.map((f) => ({ id: f.id, name: f.originalName, mimeType: f.mimeType, size: f.size, createdAt: f.createdAt })),
  };
};

// ─── Actions ────────────────────────────────────────────────────────

/** "Müraciət et" (client; or staff for the client). A cancelled application starts over. */
export const requestCode95 = async (caseId: string, actor: { id: string; kind: Code95Actor }, now = new Date()) => {
  const c = await loadCase(caseId);
  const to = step(c, 'REQUEST', { actor: actor.kind, now });
  const reset = { status: to, requestedAt: now, requestedById: actor.id, amountCents: null, currency: null, paymentId: null, paidAt: null, paidById: null, appointmentAt: null, appointmentPlace: null, appointmentNote: null, scheduledAt: null, completedAt: null, certificateDocumentId: null, cancelledAt: null, cancelReason: null };
  const a = await prisma.code95Application.upsert({ where: { caseId: c.id }, create: { caseId: c.id, ...reset }, update: reset });
  await event(c.id, actor.kind === 'CLIENT' ? 'Cod 95: müştəri müraciət etdi' : 'Cod 95: əməkdaş müraciət açdı', actor.id);
  await notify(c, 'requested');
  const s = CODE95_STAFF.requested(c.number, `${c.client.firstName} ${c.client.lastName}`.trim());
  await notifyStaff(s.title, s.body, { caseId: c.id, link: `/admin/cases/${c.id}#case-code95`, type: 'CODE95_REQUESTED' }).catch(() => undefined);
  return a;
};

/** The client books the office visit to pay (reason "code95") → PAYMENT_DUE. */
export const bookCode95Visit = async (clientId: string, caseId: string, slotId: string, now = new Date()) => {
  const c = await loadCase(caseId);
  if (c.clientId !== clientId) throw notFound('CASE_NOT_FOUND');
  const to = step(c, 'BOOK_VISIT', { actor: 'CLIENT', now });
  const visit = await bookOfficeVisit(clientId, { caseId: c.id, slotId, reason: CODE95_VISIT_REASON }, now);
  await prisma.code95Application.update({ where: { caseId: c.id }, data: { status: to } });
  return visit;
};

export interface Code95PaymentInput {
  amountCents: number;
  currency: 'AZN' | 'EUR';
  note?: string | null;
}

/** Staff "Ödəniş alındı": a ClientPayment of the case (Finance), the booked visit done, the client told. */
export const recordCode95Payment = async (caseId: string, actorId: string, input: Code95PaymentInput, now = new Date()) => {
  const c = await loadCase(caseId);
  const to = step(c, 'PAY', { actor: 'STAFF', now });
  if (!input.amountCents || input.amountCents <= 0) throw badRequest('AMOUNT_REQUIRED');
  const payment = await prisma.clientPayment.create({
    data: { clientId: c.clientId, caseId: c.id, amountCents: input.amountCents, currency: input.currency, method: 'CASH', paidAt: now, reference: 'CODE95', note: ['Cod 95', input.note].filter(Boolean).join(' — ').slice(0, 500), recordedById: actorId },
  });
  // Guarded update: a parallel second record finds the status moved on.
  const res = await prisma.code95Application.updateMany({
    where: { caseId: c.id, status: { in: ['REQUESTED', 'PAYMENT_DUE'] } },
    data: { status: to, amountCents: input.amountCents, currency: input.currency, paymentId: payment.id, paidAt: now, paidById: actorId },
  });
  if (!res.count) {
    await prisma.clientPayment.delete({ where: { id: payment.id } });
    throw conflict('CODE95_INVALID_TRANSITION');
  }
  await prisma.booking.updateMany({ where: { caseId: c.id, topic: CODE95_VISIT_REASON, status: 'BOOKED' }, data: { status: 'DONE' } });
  await event(c.id, `Cod 95: ödəniş alındı — ${input.amountCents / 100} ${input.currency}${input.note ? ` (${input.note})` : ''}`, actorId);
  await notify(c, 'paid');
  // The payment shows up in "Hesablaşmalar" (one source of truth for client money).
  await import('../billing/service.js').then((m) => m.afterBillingChange({ caseId: c.id })).catch(() => undefined);
  return { paymentId: payment.id, status: to };
};

export interface Code95Upload {
  filename: string;
  originalname: string;
  mimetype: string;
  size: number;
}

const fileName = (title: string, originalName: string, taken: string[]) => {
  const used = new Set(taken.map((n) => n.toLocaleLowerCase('az')));
  const ext = path.extname(originalName).toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 8);
  let name = `${title}${ext}`;
  for (let i = 2; used.has(name.toLocaleLowerCase('az')); i++) name = `${title} (${i})${ext}`;
  return name;
};

const removeDocs = async (caseId: string, ids: string[], actorId: string) => {
  if (!ids.length) return;
  const docs = await prisma.document.findMany({ where: { id: { in: ids }, caseId }, select: { id: true, storedName: true } });
  await prisma.driveNode.updateMany({ where: { documentId: { in: docs.map((d) => d.id) }, deletedAt: null }, data: { deletedAt: new Date(), deletedById: actorId } });
  await prisma.document.deleteMany({ where: { id: { in: docs.map((d) => d.id) } } });
  for (const d of docs) await fs.unlink(path.join(config.uploads.privateDir, path.basename(d.storedName))).catch(() => undefined);
};

/** Stores uploads as accepted case documents (stage OTHER) + a copy in the client folder "Code 95". */
const addDocs = async (caseId: string, actorId: string, title: string, files: Code95Upload[], requirementId?: string | null) => {
  const taken = (await prisma.document.findMany({ where: { caseId, originalName: { startsWith: title } }, select: { originalName: true } })).map((d) => d.originalName);
  const ids: string[] = [];
  for (const f of files) {
    const originalName = fileName(title, f.originalname, taken);
    taken.push(originalName);
    const req = requirementId ? await prisma.documentRequirement.findFirst({ where: { id: requirementId, caseId }, select: { id: true, stage: true } }) : null;
    const doc = await prisma.document.create({
      data: { caseId, stage: req?.stage ?? 'OTHER', requirementId: req?.id ?? null, originalName, storedName: f.filename, mimeType: f.mimetype, size: f.size, status: 'ACCEPTED', uploadedById: actorId },
    });
    ids.push(doc.id);
    await copyDocumentToDrive(doc.id, req ? {} : { folder: CODE95_FOLDER }).catch((err) => console.warn('[code95] drive copy failed', doc.id, (err as Error).message));
  }
  return ids;
};

export interface Code95ScheduleInput {
  at: Date;
  /** IANA zone of the place (default Europe/Vilnius). */
  tz?: string | null;
  place: string;
  note?: string | null;
  files?: { add: Code95Upload[]; removeIds: string[] };
}

/** Staff "Litvada görüş": first recording or a change (the client is told either way). */
export const scheduleCode95 = async (caseId: string, actorId: string, input: Code95ScheduleInput, now = new Date()) => {
  const c = await loadCase(caseId);
  const before = c.code95Application;
  const to = step(c, 'SCHEDULE', { actor: 'STAFF', now, at: input.at });
  const add = input.files?.add ?? [];
  const removeIds = [...new Set(input.files?.removeIds ?? [])];
  const current = await listCode95Files(c.id);
  if (removeIds.some((id) => !current.some((d) => d.id === id))) throw badRequest('INVALID_APPOINTMENT_FILE');
  if (current.length - removeIds.length + add.length > MAX_CODE95_FILES) throw badRequest('TOO_MANY_APPOINTMENT_FILES');
  const rescheduled = before?.status === 'SCHEDULED';
  const tz = apptTz(input.tz, CODE95_TZ);
  await prisma.code95Application.update({ where: { caseId: c.id }, data: { status: to, appointmentAt: input.at, appointmentPlace: input.place, appointmentTz: tz, appointmentNote: input.note ?? null, scheduledAt: now } });
  await removeDocs(c.id, removeIds, actorId);
  await addDocs(c.id, actorId, CODE95_APPOINTMENT_DOC_TITLE, add);
  await event(c.id, `Cod 95: Litvada görüş ${rescheduled ? 'dəyişdi' : 'yazıldı'} — ${input.at.toISOString()}, ${input.place}`, actorId);
  await notify(c, rescheduled ? 'rescheduled' : 'scheduled', { at: input.at, tz, place: input.place });
  return { status: to, rescheduled };
};

/** Staff cancel only the appointment (back to PAID; a new one can be recorded). */
export const unscheduleCode95 = async (caseId: string, actorId: string, reason?: string | null, now = new Date()) => {
  const c = await loadCase(caseId);
  const to = step(c, 'UNSCHEDULE', { actor: 'STAFF', now });
  await prisma.code95Application.update({ where: { caseId: c.id }, data: { status: to, appointmentAt: null, appointmentPlace: null, appointmentTz: null, appointmentNote: null, scheduledAt: null } });
  await event(c.id, `Cod 95: görüş ləğv edildi${reason ? ` — ${reason}` : ''}`, actorId);
  await notify(c, 'unscheduled', { reason });
  return { status: to };
};

/** Staff "Tamamlandı" after the appointment: optional certificate → the CODE95 document (or "Code 95" folder). */
export const completeCode95 = async (caseId: string, actorId: string, certificate?: Code95Upload | null, now = new Date()) => {
  const c = await loadCase(caseId);
  const to = step(c, 'COMPLETE', { actor: 'STAFF', now, appointmentAt: c.code95Application?.appointmentAt ?? null });
  let certificateDocumentId: string | null = null;
  if (certificate) {
    const req = await prisma.documentRequirement.findFirst({ where: { caseId: c.id, key: 'CODE95' }, select: { id: true } });
    [certificateDocumentId] = await addDocs(c.id, actorId, CODE95_CERT_TITLE, [certificate], req?.id);
  }
  await prisma.code95Application.update({ where: { caseId: c.id }, data: { status: to, completedAt: now, ...(certificateDocumentId ? { certificateDocumentId } : {}) } });
  await event(c.id, 'Cod 95: tamamlandı', actorId);
  await notify(c, 'completed');
  return { status: to, certificateDocumentId };
};

/** Cancel the application: the client before paying, staff any time before COMPLETED. */
export const cancelCode95 = async (caseId: string, actor: { id: string; kind: Code95Actor }, reason?: string | null, now = new Date()) => {
  const c = await loadCase(caseId);
  const to = step(c, 'CANCEL', { actor: actor.kind, now, mandatory: !!c.code95Application && !c.code95Application.requestedById });
  await prisma.code95Application.update({ where: { caseId: c.id }, data: { status: to, cancelledAt: now, cancelReason: reason?.slice(0, 500) ?? null } });
  await prisma.booking.updateMany({ where: { caseId: c.id, topic: CODE95_VISIT_REASON, status: 'BOOKED', slot: { startsAt: { gt: now } } }, data: { status: 'CANCELLED' } });
  await event(c.id, `Cod 95: ləğv edildi (${actor.kind === 'CLIENT' ? 'müştəri' : 'əməkdaş'})${reason ? ` — ${reason}` : ''}`, actor.id);
  if (actor.kind === 'STAFF') await notify(c, 'cancelled', { reason });
  return { status: to };
};


// ─── Payment visit confirmation (like the payment visit after the Əmək müqaviləsi) ───────

const loadCode95Visit = async (caseId: string, now: Date) => {
  const c = await loadCase(caseId);
  const v = await prisma.booking.findFirst({
    where: { caseId: c.id, topic: CODE95_VISIT_REASON, status: 'BOOKED', slot: { kind: 'OFFICE', endsAt: { gt: now } } },
    orderBy: { slot: { startsAt: 'asc' } },
    select: { id: true, confirmedAt: true, slot: { select: { startsAt: true, location: true } } },
  });
  if (!v) throw notFound('BOOKING_NOT_FOUND');
  return { c, v };
};

/** Staff "Təsdiqlə": the client's Cod 95 payment visit is confirmed (the client sees "Görüşünüz təsdiqləndi"). */
export const confirmCode95Visit = async (caseId: string, now = new Date()) => {
  const { c, v } = await loadCode95Visit(caseId, now);
  if (v.confirmedAt) return { bookingId: v.id, confirmed: true };
  await prisma.booking.update({ where: { id: v.id }, data: { confirmedAt: now } });
  await notify(c, 'visitConfirmed', { at: v.slot.startsAt, place: v.slot.location });
  return { bookingId: v.id, confirmed: true };
};

/** Staff "Başqa vaxt təklif et": the booked time is released, the client picks another one. */
export const proposeOtherCode95Visit = async (caseId: string, message: string | null, now = new Date()) => {
  const { c, v } = await loadCode95Visit(caseId, now);
  const res = await prisma.booking.updateMany({ where: { id: v.id, status: 'BOOKED' }, data: { status: 'CANCELLED' } });
  if (!res.count) throw conflict('BOOKING_NOT_ACTIVE');
  // Back to "asked for": the client books a new visit.
  await prisma.code95Application.updateMany({ where: { caseId: c.id, status: 'PAYMENT_DUE' }, data: { status: 'REQUESTED' } });
  await notify(c, 'visitOther', { at: v.slot.startsAt, reason: message?.trim() || null });
  return { bookingId: v.id, cancelled: true };
};

// ─── ADR / Taxo kartı after the visa, skip ─────────────────────────

type TruckDocStatus = 'MISSING' | 'PENDING' | 'ACCEPTED' | 'REJECTED';

/** The two optional truck documents with their latest file status (requirement rows of the case, any stage). */
export const truckDocsOf = async (caseId: string) => {
  const reqs = await prisma.documentRequirement.findMany({
    where: { caseId, key: { in: [...TRUCK_DOC_KEYS] } },
    select: { id: true, key: true, documents: { orderBy: { createdAt: 'desc' }, select: { id: true, originalName: true, status: true, createdAt: true } } },
  });
  return TRUCK_DOC_KEYS.map((key) => {
    const def = TRUCK_DRIVER_REQUIREMENTS.find((r) => r.key === key)!;
    const docs = reqs.filter((r) => r.key === key).flatMap((r) => r.documents);
    const status: TruckDocStatus = !docs.length ? 'MISSING' : docs.some((d) => d.status === 'ACCEPTED') ? 'ACCEPTED' : docs[0].status === 'PENDING' ? 'PENDING' : 'REJECTED';
    return { key, title: def.title, status, files: docs.map((d) => ({ id: d.id, name: d.originalName, status: d.status, createdAt: d.createdAt })) };
  });
};

/** The client uploads ADR / Taxo kartı after the visa (optional): a case document on its requirement (created when missing) + drive copy. */
export const uploadTruckDoc = async (clientId: string, caseId: string, key: TruckDocKey, file: Code95Upload) => {
  const c = await loadCase(caseId);
  if (c.clientId !== clientId) throw notFound('CASE_NOT_FOUND');
  if (!code95Eligible({ status: c.status, profession: c.profession, categorySlug: c.visaCategory?.slug })) throw conflict('CODE95_NOT_AVAILABLE');
  const def = TRUCK_DRIVER_REQUIREMENTS.find((r) => r.key === key)!;
  let req = await prisma.documentRequirement.findFirst({ where: { caseId: c.id, key }, select: { id: true, stage: true } });
  if (!req) {
    const last = await prisma.documentRequirement.findFirst({ where: { caseId: c.id, stage: 'INITIAL' }, orderBy: { sortOrder: 'desc' }, select: { sortOrder: true } });
    req = await prisma.documentRequirement.create({
      data: { caseId: c.id, stage: 'INITIAL', key, title: def.title, description: def.description, required: false, sortOrder: (last?.sortOrder ?? 0) + 1 },
      select: { id: true, stage: true },
    });
  }
  const doc = await prisma.document.create({
    data: { caseId: c.id, stage: req.stage, requirementId: req.id, originalName: file.originalname.slice(0, 250), storedName: file.filename, mimeType: file.mimetype, size: file.size, status: 'PENDING', uploadedById: clientId },
  });
  await copyDocumentToDrive(doc.id).catch((err) => console.warn('[code95] drive copy failed', doc.id, (err as Error).message, TRUCK_REQUIREMENT_FOLDER[key]));
  await notifyStaff(`${c.number}: ${def.title.az}`, `${c.client.firstName} ${c.client.lastName} ${def.title.az} yüklədi. Yoxlayın və «ADR / Taxo kartı: OK» qeyd edin.`, {
    caseId: c.id,
    link: `/admin/cases/${c.id}#case-code95`,
    type: 'CODE95_TRUCK_DOC',
  }).catch(() => undefined);
  return { documentId: doc.id };
};

/** Staff "ADR / Taxo kartı: OK" (or skip it): the arrival plan opens (lib/code95/gate). */
export const markTruckDocsOk = async (caseId: string, actorId: string, now = new Date()) => {
  const c = await loadCase(caseId);
  if (c.truckDocsOkAt) return { ok: true };
  await prisma.case.update({ where: { id: c.id }, data: { truckDocsOkAt: now } });
  await event(c.id, 'ADR / Taxo kartı: OK', actorId);
  await notify(c, 'truckDocsOk');
  return { ok: true };
};

/** Staff skip the Cod 95 step after the visa (the client does not need it): ADR / Taxo kartı, then the arrival plan. */
export const skipCode95 = async (caseId: string, actorId: string, reason: string | null, now = new Date()) => {
  const c = await loadCase(caseId);
  if (!c.code95SkippedAt) await prisma.case.update({ where: { id: c.id }, data: { code95SkippedAt: now } });
  await event(c.id, `Cod 95: addım keçildi${reason ? ` — ${reason}` : ''}`, actorId);
  return { skipped: true };
};
