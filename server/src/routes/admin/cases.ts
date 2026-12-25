import { appointmentInstant, isAppointmentAt, isAppointmentTz, tzForPlace } from '../../lib/caseAppointment/tz.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Router, type Request, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import { Prisma, type Role } from '@prisma/client';
import { PDFDocument } from 'pdf-lib';
import { config } from '../../config.js';
import { prisma } from '../../db.js';
import { appointmentUpload, decodeOriginalName, documentUpload, verifyUploadedFile } from '../../middleware/upload.js';
import {
  staffCancel,
  staffConfirmContract,
  staffDecide,
  staffMarkLodged,
  staffCancelAppointment,
  staffRejectSignature,
  staffReopen,
  staffRequestChanges,
  staffScheduleAppointment,
  staffSendContract,
  FINAL_STATUSES,
} from '../../lib/caseFlow.js';
import { caseStats, loadCaseDetail } from '../../lib/caseView.js';
import { caseStagesForStaff } from '../../lib/docProgress/service.js'; // the client's eight stages
import { badRequest, conflict, HttpError, notFound, parse } from '../../lib/http.js';
import { notifyClient } from '../../lib/notifications.js';
import { createCaseMessage, listMessages, markMessagesRead, publishTyping, sendMessageSchema } from '../../lib/messaging/caseMessages.js';
import { discardMessageDraft, messageFileUploadHandlers } from '../../lib/messagingPlus/files.js'; // files in the chat
import { invalidateMyWork } from '../../lib/myWork.js';
import { deleteCaseDocument } from '../../lib/caseDocDelete.js';
import { softDeleteCase } from '../../lib/caseArchive/service.js'; // «Müraciəti sil» (SUPER_ADMIN, soft delete)
import { copyDocumentToDrive, removeDocumentCopy, syncCaseFolder, trashRejectedCopy } from '../../lib/drive/caseFolders.js';
import { caseParentFor, checkTargetFolder, folderInfos, vacancyProfession } from '../../lib/drive/vacancyFolders.js'; // vacancy folders
import { hasMinRole, requireMinRole } from '../../middleware/auth.js';
import { hasMissing, translateMany } from '../../lib/ai/translate.js';
import { prepareCaseDocument, publicQuality, scheduleUploadAnalysis } from '../../lib/uploadAi/index.js';
import { checkDocumentPhoto, photoCheckOnUpload } from '../../lib/photoCheck/index.js'; // biometric photo rules
import { TYPICAL_DAYS, nextStepSummaries } from '../../lib/caseNext/nextStep.js';
import { staffActionCaseIds } from '../../lib/caseNext/waiting.js'; // "Sizdən gözlənilir" / "Mənim etməli olduqlarım"
import { markSeen, readSeenSince } from '../../lib/staffSeen.js';
import { attentionOfBall, casesNavWhere } from '../../lib/staffAttention.js'; // "waits for staff action" badge + sidebar count

import { emitAutomationEvent } from '../../lib/automation/events.js';
import { onLanguageCertAccepted } from '../../lib/german/progress.js';
import { ballInCourtMany } from '../../lib/clientProcess/ballInCourt.js';
import { marksForStatus, reviewMarksSchema } from '../../lib/review/marks.js'; // marks on a rejected scan
import { PROCESSING_STAGES, processingSummaries, stageCounts, stageWhere } from '../../lib/caseProcessing/index.js'; // Schon geschrieben → Fertig
import { FINAL_PROCESS_STATUSES } from '../../lib/recognition/rules.js';
import { caseScopeWhere, withCaseScope } from '../../lib/access/index.js'; // case scope (ALL = every case, the default)
import { ensureEarlyEmbassyRequirements } from '../../lib/earlyEmbassy/service.js'; // embassy list while waiting for the contract
import { linkCaseRequirements, linkUploadedDocument, syncLinkedReview } from '../../lib/docLink/service.js'; // one upload for the initial and the embassy list
import { casesOfPartner } from '../../lib/partners/caseLink.js'; // firm or referrer link of a case
export const adminCasesRouter = Router();

const l10n = z.object({ az: z.string(), de: z.string(), en: z.string(), ru: z.string() });
/** Requirement key (document type) as in the requirement templates (admin/requirements.ts): PASSPORT, PHOTO, CV … */
const requirementKey = z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9_]{1,39}$/);
const VISA_TYPES = ['WORK', 'AUSBILDUNG', 'WEITERBILDUNG', 'JOB_SEEKER', 'STUDY', 'FAMILY', 'TOURIST'] as const;
const STATUSES = [
  'DOCUMENTS_PENDING', 'DOCUMENTS_REVIEW', 'CONTRACT_SENT', 'CONTRACT_SIGNED', 'EMBASSY_DOCUMENTS',
  'EMBASSY_REVIEW', 'APPOINTMENT_SCHEDULED', 'DECISION_PENDING', 'APPROVED', 'REJECTED', 'CANCELLED',
] as const;

/** Filters of the cases list; shared with the bulk actions ("all matching", routes/admin/bulk.ts). */
export const caseListQuery = z.object({
  status: z.enum(STATUSES).optional(),
  search: z.string().trim().max(120).optional(),
  mine: z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1').optional(),
  page: z.coerce.number().int().min(1).default(1),
  // Referral partner who brought the client ('none' = cases without a partner).
  partnerId: z.string().trim().min(1).max(40).optional(),
  // Referrer of the client (Case.referrerId, lib/partners/caseLink.ts; 'none' = cases without a referrer).
  referrerId: z.string().trim().min(1).max(40).optional(),
  // Team document workflow stage (lib/caseProcessing) and its next assignee ('me' = the viewer).
  processing: z.enum(PROCESSING_STAGES).optional(),
  processingAssignee: z.string().trim().min(1).max(40).optional(),
  // "3+ gün eyni statusda" chip: the current status was entered at least OVERDUE_DAYS days ago.
  overdue: z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1').optional(),
  // Responsible staff member: 'me', 'none' (unassigned) or a staff id.
  assignee: z.string().trim().min(1).max(40).optional(),
  // Open (not approved / rejected / cancelled) or closed cases.
  scope: z.enum(['open', 'closed']).optional(),
  visaType: z.enum(VISA_TYPES).optional(),
  // Date range (YYYY-MM-DD, Baku days, inclusive) on the creation date, the last change or the embassy appointment.
  dateBy: z.enum(['created', 'updated', 'appointment']).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  // Embassy appointment this calendar week (Baku time, Monday to Sunday) or any upcoming one.
  appointment: z.enum(['week', 'upcoming']).optional(),
  // Recognition (Anerkennung) procedure with a passed deadline / any open procedure.
  recognition: z.enum(['overdue', 'open']).optional(),
  // "Mənim etməli olduqlarım": cases waiting for staff action (assigned to the viewer; ADMIN+ also unassigned), inside the case scope.
  needsMe: z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1').optional(),
  // Uploads waiting for review.
  pendingDocs: z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1').optional(),
});

export type CaseListQuery = z.infer<typeof caseListQuery>;

const DAY_MS = 24 * 60 * 60 * 1000;
/** Azerbaijan has no daylight saving time: UTC+4 all year. */
const BAKU_OFFSET_MS = 4 * 60 * 60 * 1000;
/** Start of a Baku calendar day given as YYYY-MM-DD. */
const bakuDayStart = (day: string) => new Date(Date.parse(`${day}T00:00:00.000Z`) - BAKU_OFFSET_MS);
/** Monday 00:00 up to the next Monday 00:00 (Baku time) of the week containing `now`. */
export const bakuWeek = (now = new Date()) => {
  const local = new Date(now.getTime() + BAKU_OFFSET_MS);
  const dow = (local.getUTCDay() + 6) % 7;
  const start = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - dow) - BAKU_OFFSET_MS;
  return { gte: new Date(start), lt: new Date(start + 7 * DAY_MS) };
};

/** The delay rule lives in lib/caseDelay (also used by the workload board and the Monday report). */
export { OVERDUE_DAYS, overdueWhere } from '../../lib/caseDelay.js';
import { overdueWhere } from '../../lib/caseDelay.js';

/**
 * Prisma filter of the cases list. `recognitionCaseIds` = the cases matching the recognition filter (the
 * procedures have no relation to Case; resolveCaseListWhere looks them up).
 */
export const caseListWhere = (q: CaseListQuery, viewerId: string, recognitionCaseIds?: string[]): Prisma.CaseWhereInput => {
  const and: Prisma.CaseWhereInput[] = [];
  if (q.processing) and.push(stageWhere(q.processing));
  if (q.overdue) and.push(overdueWhere());
  if (q.search) and.push(...searchWhere(q.search));
  if (q.mine) and.push({ assignedStaffId: viewerId });
  if (q.assignee) and.push({ assignedStaffId: q.assignee === 'none' ? null : q.assignee === 'me' ? viewerId : q.assignee });
  if (q.scope) and.push({ status: q.scope === 'open' ? { notIn: FINAL_STATUSES } : { in: FINAL_STATUSES } });
  if (q.visaType) and.push({ visaType: q.visaType });
  if (q.from || q.to) {
    const range: Prisma.DateTimeFilter = {
      ...(q.from ? { gte: bakuDayStart(q.from) } : {}),
      ...(q.to ? { lt: new Date(bakuDayStart(q.to).getTime() + DAY_MS) } : {}),
    };
    const by = q.dateBy ?? 'created';
    and.push(by === 'appointment' ? { appointmentAt: range } : by === 'updated' ? { updatedAt: range } : { createdAt: range });
  }
  if (q.appointment === 'week') and.push({ appointmentAt: bakuWeek() });
  if (q.appointment === 'upcoming') and.push({ appointmentAt: { gte: new Date() } });
  if (q.recognition) and.push({ id: { in: recognitionCaseIds ?? [] } });
  if (q.pendingDocs) and.push({ documents: { some: { status: 'PENDING', stage: { in: ['INITIAL', 'EMBASSY'] } } } });
  // A partner id matches the firm or the referrer link (a referrer picked in the partner filter keeps working).
  if (q.partnerId && q.partnerId !== 'none') and.push(casesOfPartner(q.partnerId));
  if (q.referrerId) and.push({ referrerId: q.referrerId === 'none' ? null : q.referrerId });
  return {
    ...(q.status ? { status: q.status } : {}),
    ...(and.length ? { AND: and } : {}),
    ...(q.processingAssignee ? { processingAssigneeId: q.processingAssignee === 'me' ? viewerId : q.processingAssignee } : {}),
    ...(q.partnerId === 'none' ? { partnerId: null } : {}),
  };
};

/** Case ids with an open recognition procedure (`open`) or one whose next deadline has passed (`overdue`). */
export const recognitionCaseIds = async (kind: 'overdue' | 'open', now = new Date()) => {
  const open = { status: { notIn: [...FINAL_PROCESS_STATUSES] } };
  const where: Prisma.RecognitionProcessWhereInput =
    kind === 'open' ? open : { ...open, OR: [{ nextDeadline: { lt: now } }, { status: 'ADAPTATION', nextDeadline: null, adaptationUntil: { lt: now } }] };
  const rows = await prisma.recognitionProcess.findMany({ where, select: { caseId: true }, distinct: ['caseId'], take: 5000 });
  return rows.map((r) => r.caseId);
};

/**
 * caseListWhere with the lookups it needs (list, summary, bulk "all matching"). `scope` = the viewer's case
 * scope (lib/access caseScopeWhere; {} = every case, the default).
 */
export const resolveCaseListWhere = async (q: CaseListQuery, viewerId: string, scope: Prisma.CaseWhereInput = {}, viewer?: { id: string; role: Role }) => {
  const base = caseListWhere(q, viewerId, q.recognition ? await recognitionCaseIds(q.recognition) : undefined);
  const needs: Prisma.CaseWhereInput[] = q.needsMe ? [{ id: { in: viewer ? await staffActionCaseIds(viewer, scope) : [] } }] : [];
  return withCaseScope(needs.length ? { AND: [base, ...needs] } : base, scope);
};

/** One OR over the searchable fields per word: "Ali Aliyev" finds the client whose first and last name match. */
const searchWhere = (search: string): Prisma.CaseWhereInput[] => {
  const words = search.split(/\s+/).filter(Boolean).slice(0, 5);
  const one = (w: string): Prisma.CaseWhereInput => ({
    OR: [
      { number: { contains: w } },
      { profession: { contains: w } },
      { client: { email: { contains: w } } },
      { client: { firstName: { contains: w } } },
      { client: { lastName: { contains: w } } },
    ],
  });
  return (words.length ? words : [search]).map(one);
};

adminCasesRouter.get('/', async (req, res) => {
  const q = parse(caseListQuery, req.query);
  const scope = await caseScopeWhere(req.user);
  const where: Prisma.CaseWhereInput = await resolveCaseListWhere(q, req.user!.id, scope, req.user!);
  const pageSize = 25;
  const [items, total, byStatus, processingCounts] = await Promise.all([
    prisma.case.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      skip: (q.page - 1) * pageSize,
      take: pageSize,
      include: {
        client: { select: { id: true, firstName: true, lastName: true, email: true, phone: true, avatarUpdatedAt: true } },
        assignedStaff: { select: { firstName: true, lastName: true } },
        visaCategory: { select: { title: true, visaLabel: true } },
        partner: { select: { id: true, name: true, isReferrer: true } },
        referrer: { select: { id: true, name: true } },
        events: { orderBy: { createdAt: 'desc' }, take: 1, select: { type: true, createdAt: true, actor: { select: { role: true } } } },
        _count: { select: { messages: true, documents: { where: { status: 'PENDING', stage: { in: ['INITIAL', 'EMBASSY'] } } } } },
      },
    }),
    prisma.case.count({ where }),
    // The status / workflow counts cover the viewer's case scope only (no totals of cases they cannot see).
    prisma.case.groupBy({ by: ['status'], where: withCaseScope({}, scope), _count: { _all: true } }),
    stageCounts(withCaseScope({}, scope)),
  ]);
  // When the current status was entered (first status-changing event into it, newest first).
  const entered = items.length
    ? await prisma.caseEvent.findMany({
        where: { caseId: { in: items.map((c) => c.id) }, toStatus: { not: null } },
        orderBy: { createdAt: 'desc' },
        select: { caseId: true, toStatus: true, createdAt: true },
      })
    : [];
  const statusSince = new Map<string, Date>();
  for (const c of items) {
    const e = entered.find((x) => x.caseId === c.id && x.toStatus === c.status);
    statusSince.set(c.id, e?.createdAt ?? c.createdAt);
  }
  const DAY = 24 * 60 * 60 * 1000;
  // "Next step" chip per row: deterministic rules only (lib/caseNext), a fixed number of batched queries.
  // "Top kimdÉ™dir?" column: who acts next, batched (lib/clientProcess/ballInCourt). The three decorations are
  // independent reads: run side by side instead of one after the other.
  const [nextSteps, balls, processing] = await Promise.all([
    nextStepSummaries(items.map((c) => c.id), { statusSince }),
    ballInCourtMany(items.map((c) => c.id)).catch(() => new Map()),
    processingSummaries(items),
  ]);
  res.json({
    items: items.map(({ events, _count, ...c }) => ({
      ...c,
      processing: processing.get(c.id) ?? null,
      nextStep: nextSteps.get(c.id) ?? null,
      ballInCourt: balls.get(c.id) ?? null,
      staffAttention: attentionOfBall(balls.get(c.id)),
      lastEvent: events[0] ?? null,
      messagesCount: _count.messages,
      pendingDocs: _count.documents,
      statusSince: statusSince.get(c.id),
      daysInStatus: Math.floor((Date.now() - (statusSince.get(c.id) ?? c.createdAt).getTime()) / DAY),
      // Usual days of the status (lib/caseNext TYPICAL_DAYS): the list colours "N days in status" against it.
      typicalDays: TYPICAL_DAYS[c.status],
      ageDays: Math.floor((Date.now() - c.createdAt.getTime()) / DAY),
    })),
    total,
    pageSize,
    counts: Object.fromEntries(byStatus.map((b) => [b.status, b._count._all])),
    processingCounts,
  });
});

/**
 * Key counts of the cases list header. Each count uses exactly the list filter its tile links to (the
 * `params`), so a click shows the same number of cases.
 */
export const CASE_SUMMARY_TILES = {
  open: { scope: 'open' },
  mine: { scope: 'open', assignee: 'me' },
  unassigned: { scope: 'open', assignee: 'none' },
  stuck: { scope: 'open', overdue: '1' },
  embassyWeek: { appointment: 'week' },
  recognitionOverdue: { recognition: 'overdue' },
  myAction: { needsMe: '1' },
} as const satisfies Record<string, Record<string, string>>;

adminCasesRouter.get('/summary', async (req, res) => {
  const viewer = req.user!.id;
  const scope = await caseScopeWhere(req.user);
  const entries = await Promise.all(
    Object.entries(CASE_SUMMARY_TILES).map(async ([key, params]) => {
      const where = await resolveCaseListWhere(parse(caseListQuery, params), viewer, scope, req.user!);
      return [key, { count: await prisma.case.count({ where }), params }] as const;
    }),
  );
  res.json({ tiles: Object.fromEntries(entries) });
});

/**
 * Count on the sidebar item "Müraciətlər": open cases of the viewer's case scope that wait for staff action
 * (lib/staffAttention) plus new cases not yet seen by this staff member (opening the list posts /seen).
 */
adminCasesRouter.get('/attention-count', async (req, res) => {
  const scope = await caseScopeWhere(req.user);
  const since = await readSeenSince(req.user!.id, 'cases');
  res.json({ count: await prisma.case.count({ where: withCaseScope(casesNavWhere(since), scope) }) });
});

/** The cases list was opened: everything created so far counts as seen (explicit POST, not inside a GET). */
adminCasesRouter.post('/seen', async (req, res) => {
  await markSeen(req.user!.id, 'cases');
  res.json({ ok: true });
});

adminCasesRouter.get('/:id', async (req, res) => {
  const detail = await loadCaseDetail(req.params.id, { forStaff: true });
  // Referral partner who brought the client (shown and edited in the case header).
  // Firm (Case.partnerId) and referrer (Case.referrerId) are separate links (lib/partners/caseLink.ts).
  const links = await prisma.case.findUnique({ where: { id: detail.id }, select: { partner: { select: { id: true, name: true, isReferrer: true } }, referrer: { select: { id: true, name: true } }, client: { select: { homeCountry: true } } } });
  const partner = links?.partner ?? null;
  const referrer = links?.referrer ?? null;
  // The client folder in the drive and the folder chosen for it (vacancy folder / override), with their paths.
  const folders = await folderInfos([detail.driveFolderId, detail.driveParentId]);
  const driveFolders = { folder: (detail.driveFolderId && folders.get(detail.driveFolderId)) || null, parent: (detail.driveParentId && folders.get(detail.driveParentId)) || null };
  // Sign-up passport country (lib/countries): the appointment form suggests that country's German missions first.
  const clientHomeCountry = links?.client?.homeCountry ?? null;
  // The stages the client sees (single source: lib/docProgress); a failure there must not break the case page.
  const stages = await caseStagesForStaff(detail.id).catch(() => null);
  res.json({ case: { ...detail, partner, referrer, driveFolders, clientHomeCountry }, stats: { ...caseStats(detail), typicalDays: TYPICAL_DAYS[detail.status], stages } });
});

adminCasesRouter.patch('/:id', async (req, res) => {
  const body = parse(
    z.object({
      profession: z.string().trim().min(2).max(120).optional(),
      visaCategoryId: z.string().nullable().optional(),
      assignedStaffId: z.string().nullable().optional(),
      // Employer / vacancy this candidate is placed with (company portal "our workers").
      companyId: z.string().max(40).nullable().optional(),
      vacancyId: z.string().max(40).nullable().optional(),
      // Drive folder the client folder lives in (default: the vacancy's folder); null = the usual place.
      driveParentId: z.string().max(40).nullable().optional(),
    }),
    req.body,
  );
  const current = await prisma.case.findUnique({ where: { id: req.params.id }, select: { id: true, clientId: true, vacancyId: true, driveFolderId: true, driveParentId: true } });
  if (!current) throw notFound('CASE_NOT_FOUND');
  if (body.driveParentId) body.driveParentId = await checkTargetFolder(req.user!, body.driveParentId, current.driveFolderId);
  if (body.assignedStaffId) {
    // Same rule as the Kanban and the bulk assignment: an active team member (not an agent / employer / client).
    const staff = await prisma.user.findUnique({ where: { id: body.assignedStaffId }, select: { role: true, isActive: true } });
    if (!staff || !staff.isActive || !hasMinRole(staff.role, 'STAFF')) throw badRequest('INVALID_STAFF');
  }
  if (body.visaCategoryId && !(await prisma.visaCategory.count({ where: { id: body.visaCategoryId } }))) {
    throw badRequest('INVALID_VISA_CATEGORY');
  }
  if (body.companyId && !(await prisma.company.count({ where: { id: body.companyId } }))) throw badRequest('INVALID_COMPANY');
  if (body.vacancyId) {
    const vacancy = await prisma.vacancy.findUnique({ where: { id: body.vacancyId }, select: { companyId: true, profession: true, title: true } });
    if (!vacancy) throw badRequest('INVALID_VACANCY');
    if (body.vacancyId !== current.vacancyId) {
      // The target job is one of our vacancies: the profession follows it, the client folder goes to its folder.
      if (body.profession === undefined) body.profession = vacancyProfession(vacancy);
      if (body.driveParentId === undefined) {
        const parent = await caseParentFor({ vacancyId: body.vacancyId, userId: current.clientId });
        if (parent && parent !== current.driveParentId) body.driveParentId = await checkTargetFolder(req.user!, parent, current.driveFolderId).catch(() => undefined);
      }
    }
    if (body.companyId === undefined) {
      // Linking a vacancy implies its employer.
      if (vacancy.companyId) body.companyId = vacancy.companyId;
    } else if (vacancy.companyId && vacancy.companyId !== body.companyId) {
      throw badRequest('VACANCY_COMPANY_MISMATCH');
    }
  }
  const updated = await prisma.case.update({ where: { id: req.params.id }, data: body });
  if (body.visaCategoryId !== undefined || (body.driveParentId !== undefined && body.driveParentId !== current.driveParentId)) void syncCaseFolder(updated.id); // client folder follows the category / chosen folder
  await prisma.caseEvent.create({
    data: { caseId: updated.id, type: 'CASE_UPDATED', actorId: req.user!.id, visibleToClient: false },
  });
  res.json({ case: updated });
});

// ─── Requirements (which documents the client must upload) ─────────────

adminCasesRouter.post('/:id/requirements', async (req, res) => {
  const body = parse(
    z.object({
      stage: z.enum(['INITIAL', 'EMBASSY']),
      title: l10n,
      description: l10n.optional(),
      required: z.boolean().default(true),
      // Document type (template key: PASSPORT, PHOTO, CV …): the same document of the other list is linked in (lib/docLink).
      key: requirementKey.nullable().optional(),
    }),
    req.body,
  );
  const c = await prisma.case.findUnique({ where: { id: req.params.id } });
  if (!c) throw notFound('CASE_NOT_FOUND');
  if (!Object.values(body.title).some((s) => s.trim())) throw badRequest('TITLE_REQUIRED');
  const max = await prisma.documentRequirement.aggregate({
    where: { caseId: c.id, stage: body.stage },
    _max: { sortOrder: true },
  });
  // A requirement typed in one language reaches the client in theirs: the empty languages are translated (AI, ≤ 8 s;
  // without the AI the source text is copied).
  const description = body.description && Object.values(body.description).some((s) => s.trim()) ? body.description : undefined;
  const fields: Record<string, typeof body.title> = { title: body.title, ...(description ? { description } : {}) };
  const tx = hasMissing(body.title) || (description && hasMissing(description))
    ? await translateMany(fields, { userId: req.user!.id, context: 'title / description of a document a client must upload for a German visa application' })
    : null;
  const requirement = await prisma.documentRequirement.create({
    data: {
      caseId: c.id,
      stage: body.stage,
      key: body.key ?? null,
      required: body.required,
      title: tx?.values.title ?? body.title,
      ...(description ? { description: tx?.values.description ?? description } : {}),
      sortOrder: (max._max.sortOrder ?? -1) + 1,
    },
  });
  // The same document already uploaded for the other list is attached right away (lib/docLink; never throws).
  const linked = requirement.key ? await linkCaseRequirements(c.id, { actorId: req.user!.id }) : 0;
  res.status(201).json({ requirement, linked, translation: tx ? { autoTranslated: tx.autoTranslated, reason: tx.reason ?? null } : null });
});

adminCasesRouter.patch('/:id/requirements/:reqId', async (req, res) => {
  const body = parse(
    z.object({ title: l10n.optional(), description: l10n.nullable().optional(), required: z.boolean().optional(), key: requirementKey.nullable().optional() }),
    req.body,
  );
  const r = await prisma.documentRequirement.findUnique({ where: { id: req.params.reqId } });
  if (!r || r.caseId !== req.params.id) throw notFound();
  if (body.title && !Object.values(body.title).some((s) => s.trim())) throw badRequest('TITLE_REQUIRED');
  const requirement = await prisma.documentRequirement.update({
    where: { id: r.id },
    data: { ...body, description: body.description === null ? Prisma.DbNull : body.description },
  });
  // A document type set now: the matching document of the other list is linked in (never throws).
  const linked = body.key && body.key !== r.key ? await linkCaseRequirements(r.caseId, { actorId: req.user!.id }) : 0;
  res.json({ requirement, linked });
});

adminCasesRouter.delete('/:id/requirements/:reqId', async (req, res) => {
  const r = await prisma.documentRequirement.findUnique({
    where: { id: req.params.reqId },
    include: { documents: { select: { id: true, storedName: true, linkedFromId: true } } },
  });
  if (!r || r.caseId !== req.params.id) throw notFound();
  // Only copies added automatically from the other list (lib/docLink) do not block the removal: they go with it
  // (their own files; the source document stays in its list).
  if (r.documents.some((d) => !d.linkedFromId)) throw conflict('REQUIREMENT_HAS_DOCUMENTS');
  if (r.documents.length) {
    for (const d of r.documents) await removeDocumentCopy(d.id).catch(() => 0);
    await prisma.document.deleteMany({ where: { id: { in: r.documents.map((d) => d.id) } } });
    for (const d of r.documents) await fs.unlink(path.join(config.uploads.privateDir, path.basename(d.storedName))).catch(() => undefined);
  }
  await prisma.documentRequirement.delete({ where: { id: r.id } });
  res.json({ ok: true });
});

/**
 * DELETE /api/admin/cases/:id — «Müraciəti sil», SUPER_ADMIN only: soft delete (lib/caseArchive). The case disappears
 * from every list / queue / portal, the client may apply again, the data stays for the audit trail.
 */
adminCasesRouter.delete('/:id', requireMinRole('SUPER_ADMIN'), async (req, res) => {
  res.json({ ok: true, ...(await softDeleteCase(req, String(req.params.id))) });
});

// ─── Documents ─────────────────────────────────────────────────────────

/** DELETE /api/admin/cases/:id/documents/:docId — permanent removal, super admin only. */
adminCasesRouter.delete('/:id/documents/:docId', requireMinRole('SUPER_ADMIN'), async (req, res) => {
  const doc = await prisma.document.findFirst({ where: { id: String(req.params.docId), caseId: String(req.params.id) }, select: { id: true } });
  if (!doc) throw notFound('DOCUMENT_NOT_FOUND');
  res.json({ ok: true, ...(await deleteCaseDocument(req, doc.id)) });
});

/** On-demand biometric photo check of a case document (stored on Document.photoCheck). */
adminCasesRouter.post('/:id/documents/:docId/photo-check', async (req, res) => {
  const doc = await prisma.document.findUnique({ where: { id: String(req.params.docId) }, select: { id: true, caseId: true } });
  if (!doc || doc.caseId !== req.params.id) throw notFound('DOCUMENT_NOT_FOUND');
  const photoCheck = await checkDocumentPhoto(doc.id);
  if (!photoCheck) throw notFound('FILE_MISSING_ON_DISK');
  res.json({ photoCheck });
});

adminCasesRouter.post('/:id/documents/:docId/review', async (req, res) => {
  const body = parse(
    // reviewMarks: staff marks on the rejected scan (lib/review/marks.ts); kept only with REJECTED.
    z.object({ status: z.enum(['ACCEPTED', 'REJECTED', 'PENDING']), note: z.string().trim().max(1000).optional(), reviewMarks: reviewMarksSchema.optional() }),
    req.body,
  );
  if (body.status === 'REJECTED' && !body.note) throw badRequest('NOTE_REQUIRED');
  const doc = await prisma.document.findUnique({ where: { id: req.params.docId }, include: { requirement: true } });
  if (!doc || doc.caseId !== req.params.id) throw notFound('DOCUMENT_NOT_FOUND');

  const updated = await prisma.document.update({
    where: { id: doc.id },
    data: { status: body.status, reviewNote: body.status === 'REJECTED' ? body.note : null, reviewMarks: marksForStatus(body.status, body.reviewMarks) },
  });
  if (body.status === 'ACCEPTED') void copyDocumentToDrive(doc.id); // a copy in the client's drive folder
  if (body.status === 'REJECTED') await trashRejectedCopy(doc.id); // the incoming copy leaves the client folder (bin; back on accept)
  if (body.status === 'ACCEPTED') await onLanguageCertAccepted(doc.id, req.user!.id); // language certificate → profile German level (never throws)
  // Linked copies in the other list follow this review; a linked copy reviewed here keeps its own (lib/docLink; never throws).
  const followed = await syncLinkedReview(doc.id);
  if (body.status === 'REJECTED') for (const id of followed) await trashRejectedCopy(id);
  // Last required initial document accepted in DOCUMENTS_REVIEW: the case waits for the contract → embassy list early (never throws).
  if (body.status === 'ACCEPTED' && doc.stage === 'INITIAL') await ensureEarlyEmbassyRequirements(doc.caseId);
  await prisma.caseEvent.create({
    data: {
      caseId: doc.caseId,
      type: `DOCUMENT_${body.status}`,
      note: body.status === 'REJECTED' ? `${doc.originalName}: ${body.note}` : doc.originalName,
      actorId: req.user!.id,
    },
  });
  if (body.status !== 'PENDING') void emitAutomationEvent({ type: body.status === 'ACCEPTED' ? 'DOCUMENT_ACCEPTED' : 'DOCUMENT_REJECTED', entityType: 'document', entityId: doc.id, caseId: doc.caseId }); // automation hook
  if (body.status !== 'PENDING') {
    const client = await prisma.user.findFirstOrThrow({ where: { cases: { some: { id: doc.caseId } } } });
    const title = (doc.requirement?.title as Record<string, string> | null)?.[client.locale] ?? doc.originalName;
    await notifyClient(doc.caseId, body.status === 'ACCEPTED' ? 'DOCUMENT_ACCEPTED' : 'DOCUMENT_REJECTED', {
      doc: title,
      note: body.note,
    });
  }
  res.json({ document: updated });
});

/**
 * Staff upload. stage=CONTRACT also sends the contract to the client (moves the case to CONTRACT_SENT).
 * stage=INITIAL/EMBASSY uploads on behalf of the client (auto-accepted). VISA/OTHER attach files for the client.
 */
adminCasesRouter.post('/:id/documents', documentUpload.single('file'), async (req, res) => {
  const file = req.file;
  if (!file) throw badRequest('FILE_REQUIRED');
  try {
    const body = parse(
      z.object({
        stage: z.enum(['INITIAL', 'EMBASSY', 'CONTRACT', 'VISA', 'OTHER']),
        requirementId: z.string().optional(),
      }),
      req.body,
    );
    const c = await prisma.case.findUnique({ where: { id: String(req.params.id) } });
    if (!c) throw notFound('CASE_NOT_FOUND');
    await verifyUploadedFile(file);
    if (body.stage === 'CONTRACT') {
      if (file.mimetype !== 'application/pdf') throw badRequest('CONTRACT_MUST_BE_PDF');
      // The client signs by appending a page with pdf-lib; an encrypted or broken PDF would fail at that moment.
      try {
        await PDFDocument.load(await fs.readFile(file.path));
      } catch {
        throw badRequest('INVALID_PDF', 'The contract must be an unencrypted, well-formed PDF');
      }
    }
    if (body.requirementId) {
      const r = await prisma.documentRequirement.findUnique({ where: { id: body.requirementId } });
      if (!r || r.caseId !== c.id || r.stage !== body.stage) throw badRequest('INVALID_REQUIREMENT');
    } else if (body.stage === 'INITIAL' || body.stage === 'EMBASSY') {
      throw badRequest('REQUIREMENT_REQUIRED');
    }

    const doc = await prisma.document.create({
      data: {
        caseId: c.id,
        requirementId: body.requirementId ?? null,
        stage: body.stage,
        originalName: decodeOriginalName(file.originalname).slice(0, 200),
        storedName: file.filename,
        mimeType: file.mimetype,
        size: file.size,
        status: body.stage === 'CONTRACT' ? 'PENDING' : 'ACCEPTED',
        uploadedById: req.user!.id,
      },
    });
    if (doc.status === 'ACCEPTED') void copyDocumentToDrive(doc.id); // a copy in the client's drive folder
    if (doc.status === 'ACCEPTED') await onLanguageCertAccepted(doc.id, req.user!.id); // staff-uploaded certificate → German level
    // Also attached to the matching requirement of the other list (initial ↔ embassy; never throws).
    if (body.stage === 'INITIAL' || body.stage === 'EMBASSY') await linkUploadedDocument(doc.id, { actorId: req.user!.id });

    if (body.stage === 'CONTRACT') {
      try {
        await staffSendContract(c.id, req.user!.id, doc.id);
      } catch (err) {
        await prisma.document.delete({ where: { id: doc.id } });
        throw err;
      }
    } else {
      await prisma.caseEvent.create({
        data: {
          caseId: c.id,
          type: 'STAFF_DOCUMENT_UPLOADED',
          note: doc.originalName,
          actorId: req.user!.id,
          visibleToClient: body.stage === 'VISA' || body.stage === 'OTHER',
        },
      });
      void emitAutomationEvent({ type: 'DOCUMENT_UPLOADED', entityType: 'document', entityId: doc.id, caseId: c.id }); // automation hook
    }
    // Smart uploads (not for contracts the agency sends): scan quality now, recognition in the background.
    const quality = body.stage === 'CONTRACT' ? null : publicQuality(await prepareCaseDocument(doc.id));
    const photoCheck = body.stage === 'CONTRACT' ? null : await photoCheckOnUpload(doc.id); // biometric photo checklist (never throws)
    res.status(201).json({ document: { ...doc, photoCheck }, quality, photoCheck });
    if (body.stage !== 'CONTRACT') scheduleUploadAnalysis({ documentId: doc.id });
  } catch (err) {
    await fs.unlink(path.join(config.uploads.privateDir, file.filename)).catch(() => undefined);
    throw err;
  }
});

// ─── Workflow actions ──────────────────────────────────────────────────

/** Multipart fields arrive as strings: "id1" / ["id1","id2"] / '["id1","id2"]' → string[]. */
const listOfIds = (v: unknown) => {
  if (typeof v === 'string') {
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
  }
  return v;
};

/** The action endpoint stays JSON; only a multipart request (appointment with confirmation files) is parsed by multer. */
const actionBody: RequestHandler = (req, res, next) => (req.is('multipart/form-data') ? appointmentUpload.array('files', 5)(req, res, next) : next());

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('REQUEST_CHANGES'), note: z.string().trim().min(3).max(2000) }),
  z.object({ action: z.literal('REJECT_SIGNATURE'), note: z.string().trim().min(3).max(2000) }),
  z.object({ action: z.literal('CONFIRM_CONTRACT') }),
  z.object({
    action: z.literal('SCHEDULE_APPOINTMENT'),
    /** Wall time at the place "YYYY-MM-DDTHH:mm" (read in `tz`), or an ISO instant (older clients). */
    at: z.string().trim().min(10).max(40).refine(isAppointmentAt, 'INVALID_DATE'),
    /** IANA zone of the place (lib/caseAppointment/tz); missing → derived from the place (free text → Asia/Baku). */
    tz: z.string().trim().max(40).optional(),
    place: z.string().trim().min(3).max(300),
    note: z.string().trim().max(2000).optional(),
    /** Confirmation files to remove when the appointment is edited (ids of its appointment documents). JSON array or repeated field in multipart. */
    removeDocumentIds: z.preprocess(listOfIds, z.array(z.string().min(1).max(40)).max(20).optional()),
  }),
  z.object({ action: z.literal('MARK_LODGED') }),
  /** "Görüşü ləğv et": only the embassy appointment is cancelled (back to EMBASSY_REVIEW), not the application. */
  z.object({ action: z.literal('CANCEL_APPOINTMENT'), note: z.string().trim().max(2000).optional() }),
  z.object({
    action: z.literal('DECIDE'),
    decision: z.enum(['APPROVED', 'REJECTED']),
    reason: z.string().trim().max(2000).optional(),
    validFrom: z.coerce.date().optional(),
    validTo: z.coerce.date().optional(),
  }),
  z.object({ action: z.literal('CANCEL'), reason: z.string().trim().min(3).max(2000) }),
  z.object({
    action: z.literal('REOPEN'),
    to: z.enum(['DOCUMENTS_PENDING', 'EMBASSY_DOCUMENTS']),
    note: z.string().trim().max(2000).optional(),
  }),
]);

adminCasesRouter.post('/:id/actions', actionBody, async (req, res) => {
  const uploaded = (Array.isArray(req.files) ? req.files : []) as Express.Multer.File[];
  try {
    await runAction(req, res, uploaded);
  } catch (err) {
    // The files were not taken over by a case document: remove them from the disk.
    await Promise.all(uploaded.map((f) => fs.unlink(f.path).catch(() => undefined)));
    throw err;
  }
});

const runAction = async (req: Request, res: Response, uploaded: Express.Multer.File[]) => {
  const a = parse(actionSchema, req.body);
  const id = String(req.params.id);
  const actor = req.user!.id;
  if (uploaded.length && a.action !== 'SCHEDULE_APPOINTMENT') throw badRequest('FILES_NOT_ALLOWED');
  switch (a.action) {
    case 'REQUEST_CHANGES':
      await staffRequestChanges(id, actor, a.note);
      break;
    case 'REJECT_SIGNATURE':
      await staffRejectSignature(id, actor, a.note);
      break;
    case 'CONFIRM_CONTRACT':
      await staffConfirmContract(id, actor);
      break;
    case 'SCHEDULE_APPOINTMENT':
      for (const f of uploaded) await verifyUploadedFile(f); // same checks as case documents (type, signature, HEIC → JPEG)
      const tz = isAppointmentTz(a.tz) ? a.tz : tzForPlace(a.place);
      const at = appointmentInstant(a.at, tz);
      if (!at) throw badRequest('INVALID_DATE');
      await staffScheduleAppointment(id, actor, {
        at,
        tz,
        place: a.place,
        note: a.note,
        files: { add: uploaded.map((f) => ({ filename: f.filename, originalname: decodeOriginalName(f.originalname), mimetype: f.mimetype, size: f.size })), removeIds: a.removeDocumentIds ?? [] },
      });
      break;
    case 'MARK_LODGED':
      await staffMarkLodged(id, actor);
      break;
    case 'CANCEL_APPOINTMENT':
      await staffCancelAppointment(id, actor, a.note);
      break;
    case 'DECIDE':
      if (a.validFrom && a.validTo && a.validTo < a.validFrom) throw badRequest('VALID_TO_BEFORE_VALID_FROM');
      await staffDecide(id, actor, a);
      break;
    case 'CANCEL':
      await staffCancel(id, actor, a.reason);
      break;
    case 'REOPEN':
      await staffReopen(id, actor, a.to, a.note);
      break;
  }
  res.json({ case: await loadCaseDetail(id, { forStaff: true }) });
};

// ─── Messages & internal notes ─────────────────────────────────────────

const caseOr404 = async (id: string) => {
  const c = await prisma.case.findUnique({ where: { id }, select: { id: true, clientId: true, number: true } });
  if (!c) throw notFound('CASE_NOT_FOUND');
  return c;
};

adminCasesRouter.get('/:id/messages', async (req, res) => {
  const c = await caseOr404(req.params.id);
  res.json({ messages: await listMessages(c.id) });
});

adminCasesRouter.post('/:id/messages', async (req, res) => {
  const { body, fileIds } = parse(sendMessageSchema, req.body);
  const c = await caseOr404(req.params.id);
  const message = await createCaseMessage({ caseId: c.id, authorId: req.user!.id, body, side: 'staff', fileIds });
  res.status(201).json({ message });
});

/** A photo / document for the next message (multipart "file"), stored unsent; the case scope is checked by staffAccessGuard. */
adminCasesRouter.post('/:id/messages/files', ...messageFileUploadHandlers((req) => caseOr404(String(req.params.id))));

/** Takes an own unsent file out of the composer again. */
adminCasesRouter.delete('/:id/messages/files/:fileId', async (req, res) => {
  const c = await caseOr404(req.params.id);
  await discardMessageDraft(c.id, req.user!.id, req.params.fileId);
  res.json({ ok: true });
});

/**
 * Marks every client message of the case as read (the client sees two blue ticks). This is the conversation's
 * "staff seen" marker: the thread leaves "Cavab gözləyənlər" / "Oxunmamış", the today queue and the case's
 * "Müştəri … yazıb, cavab yoxdur" next step until the client writes again. Called by the UI when a staff member
 * opens the conversation (never from a GET).
 */
adminCasesRouter.post('/:id/messages/read', async (req, res) => {
  const c = await caseOr404(req.params.id);
  const { messageIds, readAt } = await markMessagesRead(c, 'staff');
  if (messageIds.length) invalidateMyWork(); // every viewer's cached queue may list this thread
  res.json({ messageIds, readAt });
});

/** "… is typing" for the client; at most one event per 2 s per user (429 when faster). */
adminCasesRouter.post('/:id/typing', async (req, res) => {
  const c = await caseOr404(req.params.id);
  const sent = await publishTyping(c, req.user!, 'staff');
  if (!sent) throw new HttpError(429, 'TOO_MANY_REQUESTS');
  res.json({ ok: true });
});

adminCasesRouter.post('/:id/notes', async (req, res) => {
  const { note } = parse(z.object({ note: z.string().trim().min(1).max(4000) }), req.body);
  if (!(await prisma.case.count({ where: { id: req.params.id } }))) throw notFound('CASE_NOT_FOUND');
  const event = await prisma.caseEvent.create({
    data: { caseId: req.params.id, type: 'INTERNAL_NOTE', note, actorId: req.user!.id, visibleToClient: false },
  });
  res.status(201).json({ event });
});

