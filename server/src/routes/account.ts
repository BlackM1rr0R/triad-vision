import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import type { CaseStatus, DocStage, DocStatus, User } from '@prisma/client';
import { prisma } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { FINAL_STATUSES } from '../lib/caseFlow.js';
import { badRequest, HttpError, limiter, parse } from '../lib/http.js';
import { notifyStaff } from '../lib/notifications.js';
import { publicUser } from './auth.js';
import { sendSelfServiceExport } from '../lib/privacy/selfExport.js'; // records + notifies like /privacy/export
import { OPEN_STATUSES, dueFrom } from '../lib/privacy/requests.js';
import { loadNextStep } from '../lib/account/nextStep.js';
import type { ContractTurn } from '../lib/caseContracts/flow.js';
import { loadContractTurns } from '../lib/caseContracts/turn.js'; // whose turn the case contract is (Triad Vision signs first)
import { MESSAGE_FILE_NAMES, messageText } from '../lib/messagingPlus/files.js';
import { loadPortalStage } from '../lib/account/portalStage.js';

export const accountRouter = Router();
accountRouter.use(requireAuth);

// ─── Profile completeness ──────────────────────────────────────────────

/** Profile fields that help staff match a candidate (name and email are always present). */
export const PROFILE_FIELDS = [
  'phone',
  'birthDate',
  'nationality',
  'city',
  'address',
  'profession',
  'experienceYears',
  'germanLevel',
  'education',
  'about',
] as const satisfies readonly (keyof User)[];

export const profileCompleteness = (u: User) => {
  const missing = PROFILE_FIELDS.filter((f) => {
    const v = u[f];
    return v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
  });
  const percent = Math.round(((PROFILE_FIELDS.length - missing.length) / PROFILE_FIELDS.length) * 100);
  return { percent, missing: [...missing] };
};

// ─── Case journey ──────────────────────────────────────────────────────

/** 0..5 = documents, contract, embassy documents, appointment, decision, result; -1 = cancelled. */
export const STATUS_STEP: Record<CaseStatus, number> = {
  DOCUMENTS_PENDING: 0,
  DOCUMENTS_REVIEW: 0,
  CONTRACT_SENT: 1,
  CONTRACT_SIGNED: 1,
  EMBASSY_DOCUMENTS: 2,
  EMBASSY_REVIEW: 2,
  APPOINTMENT_SCHEDULED: 3,
  DECISION_PENDING: 4,
  APPROVED: 5,
  REJECTED: 5,
  CANCELLED: -1,
};
export const STEP_COUNT = 6;

const CLIENT_TURN: CaseStatus[] = ['DOCUMENTS_PENDING', 'CONTRACT_SENT', 'EMBASSY_DOCUMENTS'];
const STAFF_TURN: CaseStatus[] = ['DOCUMENTS_REVIEW', 'CONTRACT_SIGNED', 'EMBASSY_REVIEW', 'APPOINTMENT_SCHEDULED', 'DECISION_PENDING'];

type ReqWithDocs = {
  id: string;
  stage: DocStage;
  title: unknown;
  required: boolean;
  sortOrder: number;
  documents: { status: DocStatus; reviewNote: string | null; createdAt: Date }[];
};

type ItemState = 'missing' | 'pending' | 'accepted' | 'rejected';

/** Same rules as the workflow: a requirement counts as uploaded while it has a non-rejected file. */
const requirementState = (r: ReqWithDocs): ItemState => {
  if (r.documents.some((d) => d.status === 'ACCEPTED')) return 'accepted';
  if (r.documents.some((d) => d.status === 'PENDING')) return 'pending';
  if (r.documents.length > 0) return 'rejected';
  return 'missing';
};

/** Which document stage the dashboard summarises for a status. */
const summaryStage = (status: CaseStatus, hasEmbassy: boolean): 'INITIAL' | 'EMBASSY' => {
  if (status === 'DOCUMENTS_PENDING' || status === 'DOCUMENTS_REVIEW' || status === 'CONTRACT_SENT' || status === 'CONTRACT_SIGNED') {
    return 'INITIAL';
  }
  return hasEmbassy ? 'EMBASSY' : 'INITIAL';
};

export const documentSummary = (requirements: ReqWithDocs[], stage: 'INITIAL' | 'EMBASSY') => {
  const reqs = requirements.filter((r) => r.stage === stage).sort((a, b) => a.sortOrder - b.sortOrder);
  const items = reqs.map((r) => {
    const state = requirementState(r);
    const latest = [...r.documents].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    return {
      id: r.id,
      title: r.title,
      required: r.required,
      state,
      note: state === 'rejected' ? latest?.reviewNote ?? null : null,
    };
  });
  const required = items.filter((i) => i.required);
  return {
    stage,
    total: items.length,
    required: required.length,
    uploaded: items.filter((i) => i.state === 'pending' || i.state === 'accepted').length,
    requiredUploaded: required.filter((i) => i.state === 'pending' || i.state === 'accepted').length,
    accepted: items.filter((i) => i.state === 'accepted').length,
    rejected: items.filter((i) => i.state === 'rejected').length,
    missingRequired: required.filter((i) => i.state === 'missing' || i.state === 'rejected').length,
    items,
  };
};

export type NextActionKind =
  | 'UPLOAD_DOCUMENTS'
  | 'FIX_DOCUMENTS'
  | 'SUBMIT_DOCUMENTS'
  | 'SIGN_CONTRACT'
  | 'PREPARE_APPOINTMENT'
  | 'WAIT_REVIEW'
  | 'WAIT_DECISION'
  | 'VIEW_RESULT'
  | 'CONTACT_MANAGER';

/** The single next thing the client should do, with the case-page anchor it deep-links to. */
export const nextAction = (
  status: CaseStatus,
  docs: ReturnType<typeof documentSummary>,
  /** Whose turn the case contract is (lib/caseContracts/turn); undefined = the client's. */
  contractTurn?: ContractTurn | null,
): { kind: NextActionKind; owner: 'client' | 'staff' | null; anchor: string | null } => {
  const docsAnchor = `#docs-${docs.stage.toLowerCase()}`;
  switch (status) {
    case 'DOCUMENTS_PENDING':
    case 'EMBASSY_DOCUMENTS':
      if (docs.rejected > 0) return { kind: 'FIX_DOCUMENTS', owner: 'client', anchor: docsAnchor };
      if (docs.missingRequired === 0) return { kind: 'SUBMIT_DOCUMENTS', owner: 'client', anchor: docsAnchor };
      return { kind: 'UPLOAD_DOCUMENTS', owner: 'client', anchor: docsAnchor };
    case 'CONTRACT_SENT':
      // Triad Vision signs first (or a new version is being prepared): nothing to sign for the client yet.
      if (contractTurn === 'TRIAD' || contractTurn === 'STAFF') return { kind: 'WAIT_REVIEW', owner: 'staff', anchor: '#contract' };
      return { kind: 'SIGN_CONTRACT', owner: 'client', anchor: '#contract' };
    case 'DOCUMENTS_REVIEW':
    case 'EMBASSY_REVIEW':
      return { kind: 'WAIT_REVIEW', owner: 'staff', anchor: docsAnchor };
    case 'CONTRACT_SIGNED':
      // V2: the Əmək müqaviləsi is done and the İş müqaviləsi documents wait for the client's signature.
      if (contractTurn === 'CLIENT') return { kind: 'SIGN_CONTRACT', owner: 'client', anchor: '#contract' };
      return { kind: 'WAIT_REVIEW', owner: 'staff', anchor: '#contract' };
    case 'APPOINTMENT_SCHEDULED':
      return { kind: 'PREPARE_APPOINTMENT', owner: 'client', anchor: '#appointment' };
    case 'DECISION_PENDING':
      return { kind: 'WAIT_DECISION', owner: 'staff', anchor: null };
    case 'APPROVED':
    case 'REJECTED':
      return { kind: 'VIEW_RESULT', owner: null, anchor: '#decision' };
    case 'CANCELLED':
      return { kind: 'CONTACT_MANAGER', owner: null, anchor: '#messages' };
  }
};

/** Overall progress 0..100: completed steps plus a share of the current one. */
export const progressPercent = (status: CaseStatus, docs: ReturnType<typeof documentSummary>) => {
  if (status === 'CANCELLED') return 0;
  if (status === 'APPROVED' || status === 'REJECTED') return 100;
  const step = STATUS_STEP[status];
  let inStep = 0.5;
  if (status === 'DOCUMENTS_PENDING' || status === 'EMBASSY_DOCUMENTS') {
    inStep = docs.required ? 0.5 * ((docs.required - docs.missingRequired) / docs.required) : 0;
  } else if (status === 'CONTRACT_SENT') inStep = 0.25;
  else if (status === 'CONTRACT_SIGNED') inStep = 0.75;
  return Math.round(((step + inStep) / STEP_COUNT) * 100);
};

const caseSummarySelect = {
  id: true,
  number: true,
  profession: true,
  visaType: true,
  relation: true,
  parentCaseId: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  decisionAt: true,
  visaCategory: { select: { id: true, slug: true, title: true, visaLabel: true } },
} as const;

// ─── Routes ────────────────────────────────────────────────────────────

/** Everything the client dashboard needs, in one request. */
accountRouter.get('/overview', async (req, res) => {
  const userId = req.user!.id;
  // Family switcher (?case=<id>): the portal is about that case of the client (own cases only, else ignored).
  const pick = typeof req.query.case === 'string' && req.query.case.length <= 40 ? req.query.case : null;
  const picked = pick ? await prisma.case.findFirst({ where: { id: pick, clientId: userId }, select: { id: true } }) : null;
  const [user, cases, unread, notifications, lastMessage] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId } }),
    prisma.case.findMany({ where: { clientId: userId }, orderBy: { createdAt: 'desc' }, select: caseSummarySelect }),
    prisma.notification.count({ where: { userId, readAt: null } }),
    prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 5 }),
    prisma.caseMessage.findFirst({
      where: picked ? { caseId: picked.id } : { case: { clientId: userId } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: { author: { select: { id: true, firstName: true, lastName: true, role: true } }, case: { select: { number: true } }, files: MESSAGE_FILE_NAMES },
    }),
  ]);

  // Default: the open main application before open family-member cases (same order as the next-step card).
  const activeRow =
    (picked && cases.find((c) => c.id === picked.id)) ||
    cases.find((c) => !FINAL_STATUSES.includes(c.status) && !c.parentCaseId) ||
    cases.find((c) => !FINAL_STATUSES.includes(c.status));
  let activeCase = null;
  if (activeRow) {
    const c = await prisma.case.findUniqueOrThrow({
      where: { id: activeRow.id },
      include: {
        assignedStaff: { select: { firstName: true, lastName: true } },
        contract: { select: { version: true, sentAt: true, signedAt: true, signatureRequestId: true } },
        requirements: { include: { documents: { select: { status: true, reviewNote: true, createdAt: true } } } },
        _count: { select: { messages: true, events: { where: { visibleToClient: true } } } },
      },
    });
    const DAY = 24 * 60 * 60 * 1000;
    const lastStatusEvent = await prisma.caseEvent.findFirst({
      where: { caseId: c.id, toStatus: c.status },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    const hasEmbassy = c.requirements.some((r) => r.stage === 'EMBASSY');
    const docs = documentSummary(c.requirements, summaryStage(c.status, hasEmbassy));
    const contractTurn = (await loadContractTurns([c])).get(c.id);
    const teamContract = contractTurn === 'TRIAD' || contractTurn === 'STAFF';
    activeCase = {
      ...activeRow,
      step: STATUS_STEP[c.status],
      stepCount: STEP_COUNT,
      percent: progressPercent(c.status, docs),
      turn: teamContract ? 'staff' : c.status === 'CONTRACT_SIGNED' && contractTurn === 'CLIENT' ? 'client' : CLIENT_TURN.includes(c.status) ? 'client' : STAFF_TURN.includes(c.status) ? 'staff' : null,
      nextAction: nextAction(c.status, docs, contractTurn),
      staffNote: c.staffNote,
      documents: docs,
      appointment: c.appointmentAt ? { at: c.appointmentAt, place: c.appointmentPlace } : null,
      manager: c.assignedStaff ? { firstName: c.assignedStaff.firstName, lastName: c.assignedStaff.lastName } : null,
      contract: c.contract ? { version: c.contract.version, sentAt: c.contract.sentAt, signedAt: c.contract.signedAt } : null,
      stats: {
        ageDays: Math.floor((Date.now() - c.createdAt.getTime()) / DAY),
        daysInStatus: Math.floor((Date.now() - (lastStatusEvent?.createdAt ?? c.createdAt).getTime()) / DAY),
        messages: c._count.messages,
        events: c._count.events,
        uploads: c.requirements.reduce((a, r) => a + r.documents.length, 0),
      },
    };
  }

  res.json({
    user: publicUser(user),
    profile: profileCompleteness(user),
    activeCase,
    cases,
    notifications: { unread, items: notifications },
    lastMessage: lastMessage && {
      id: lastMessage.id,
      caseId: lastMessage.caseId,
      caseNumber: lastMessage.case.number,
      body: lastMessage.body.length > 240 ? `${lastMessage.body.slice(0, 240)}…` : messageText(lastMessage),
      createdAt: lastMessage.createdAt,
      fromTeam: lastMessage.author.id !== userId,
      author: { firstName: lastMessage.author.firstName, lastName: lastMessage.author.lastName },
    },
  });
});

/**
 * Portal home "next step": the single most important action now (+ up to 2 secondary actions), the
 * progress of the case, the next expected date and the badge counters of the portal sections.
 */
accountRouter.get('/next-step', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  // ?case=<id>: the family switcher's case (own cases only; lib/account/nextStep.ts ignores anything else).
  const pick = typeof req.query.case === 'string' && req.query.case.length <= 40 ? req.query.case : undefined;
  res.json(await loadNextStep(req.user!.id, new Date(), { caseId: pick }));
});

/**
 * Stage-based portal: the client's stage (EXPLORING · APPLYING · DEPARTURE · IN_GERMANY · CLOSED), the finer
 * phase and the 4–7 tools the portal features now (lib/account/portalStage). Read-only, so staff viewing as
 * the client get the client's stage.
 */
accountRouter.get('/stage', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(await loadPortalStage(req.user!.id));
});

/**
 * GDPR export: everything stored about the user, as a JSON download (file metadata only, no contents). The same as
 * GET /api/privacy/export: recorded as a completed EXPORT request, audited and the user is notified.
 */
accountRouter.get('/export', sendSelfServiceExport);

const deleteLimiter = limiter({ windowMs: 60 * 60 * 1000, limit: 3, keyGenerator: (req) => req.user?.id ?? 'anonymous' });

/** Asks staff to delete the account. Nothing is deleted automatically. */
accountRouter.post('/delete-request', deleteLimiter, async (req, res) => {
  const { reason, currentPassword } = parse(
    z.object({ reason: z.string().trim().max(1000).optional(), currentPassword: z.string().max(200).optional() }),
    req.body ?? {},
  );
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  // Same as the privacy centre's deletion request (POST /api/privacy/requests): the password confirms it is the owner.
  if (!currentPassword) throw badRequest('PASSWORD_REQUIRED');
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) throw new HttpError(400, 'WRONG_PASSWORD');
  const activeCases = await prisma.case.findMany({
    where: { clientId: user.id, status: { notIn: FINAL_STATUSES } },
    select: { number: true },
  });
  const lines = [
    `Müştəri hesabının silinməsini istəyir.`,
    `Ad: ${user.firstName} ${user.lastName}\nE-poçt: ${user.email}\nTelefon: ${user.phone ?? '—'}\nİstifadəçi ID: ${user.id}`,
    activeCases.length ? `Aktiv müraciətlər: ${activeCases.map((c) => c.number).join(', ')}` : 'Aktiv müraciət yoxdur.',
    reason ? `Səbəb: ${reason}` : 'Səbəb göstərilməyib.',
  ];
  // The request is also tracked as a DSGVO deletion request (deadline, decision, proof of completion).
  const open = await prisma.privacyRequest.findFirst({ where: { userId: user.id, type: 'DELETION', status: { in: [...OPEN_STATUSES] } }, select: { id: true } });
  const request =
    open ?? (await prisma.privacyRequest.create({ data: { userId: user.id, email: user.email, type: 'DELETION', message: reason ?? null, dueAt: dueFrom() }, select: { id: true } }));
  await notifyStaff(`Hesabın silinməsi sorğusu: ${user.email}`, lines.join('\n\n'), {
    link: `/admin/privacy-requests/${request.id}`,
    type: 'ACCOUNT_DELETE_REQUEST',
  });
  res.json({ ok: true, requestId: request.id });
});

// ─── Passport validity (for the passport-expiry reminder) ──────────────

accountRouter.get('/passport', async (req, res) => {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id }, select: { passportExpiry: true } });
  res.json({ passportExpiry: u.passportExpiry ? u.passportExpiry.toISOString().slice(0, 10) : null });
});

accountRouter.patch('/passport', async (req, res) => {
  const { passportExpiry } = parse(
    z.object({
      passportExpiry: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .refine((s) => {
          const d = new Date(`${s}T00:00:00Z`);
          return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s && s >= '2000-01-01' && d.getTime() < Date.now() + 20 * 365 * 24 * 60 * 60 * 1000;
        }, 'INVALID_DATE')
        .nullable(),
    }),
    req.body ?? {},
  );
  const u = await prisma.user.update({
    where: { id: req.user!.id },
    data: { passportExpiry: passportExpiry ? new Date(`${passportExpiry}T00:00:00Z`) : null },
    select: { passportExpiry: true },
  });
  res.json({ passportExpiry: u.passportExpiry ? u.passportExpiry.toISOString().slice(0, 10) : null });
});
