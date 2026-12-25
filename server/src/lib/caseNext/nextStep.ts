import { formatAppointment } from '../caseAppointment/tz.js';
import type { CaseStatus, DocStage, DocStatus, Locale, VisaType } from '@prisma/client';
import { prisma } from '../../db.js';
import { FINAL_STATUSES } from '../caseFlow.js';
import { checklistFor, getCaseAiSettings, STATUTORY, type ChecklistItem } from '../ai/features/caseAi/config.js';
import type { L10n } from '../ai/features/caseAi/texts.js';
import { PACKAGE_EVENT } from './embassyPackage.js';
import type { ContractTurn, StepState } from '../caseContracts/flow.js';
import { loadCasePayments, paymentDue, type CasePayment } from '../casePayment/index.js'; // office payment after the Əmək müqaviləsi
import { loadMainContractSent, MAIN_CONTRACT_STAGES } from '../caseContracts/mainContract.js'; // German documents sent from Fertig (appointment gate)
import { loadContractInfo } from '../caseContracts/turn.js'; // whose turn the contract is, old flow vs V2, İş müqaviləsi state
import { approvedWaitingIds, classifySteps, tabOfCode, type CaseTabKey, type Waiting } from './waiting.js';
import { CHANGES_NOTE, fmtDate, fmtDateTime, message, MESSAGE_TEXT, TRANSLATION_TITLE } from './texts.js';

/**
 * "Next step" of a case: 1–3 concrete recommended actions computed by deterministic rules from the case state
 * (status, documents, requirements, contract, appointment, passport, client activity, tasks, time in status).
 * Every action is a button the admin UI runs through an EXISTING endpoint (review, request documents, case
 * message, task, status transition, embassy package). The AI (lib/caseNext/ai.ts) only adds an explanation
 * and a message draft on top. Facts are loaded in batches so the cases list gets a summary per row cheaply.
 */

const DAY = 24 * 3600 * 1000;
const HOUR = 3600 * 1000;

/** Typical days in a status before it counts as slow (case manager experience; DECISION_PENDING per visa category). */
export const TYPICAL_DAYS: Record<CaseStatus, number> = {
  DOCUMENTS_PENDING: 14,
  DOCUMENTS_REVIEW: 2,
  CONTRACT_SENT: 5,
  CONTRACT_SIGNED: 2,
  EMBASSY_DOCUMENTS: 21,
  EMBASSY_REVIEW: 3,
  APPOINTMENT_SCHEDULED: 45,
  DECISION_PENDING: 56,
  APPROVED: 0,
  REJECTED: 0,
  CANCELLED: 0,
};

/** Statuses where the case waits for the client. */
const CLIENT_SIDE: CaseStatus[] = ['DOCUMENTS_PENDING', 'CONTRACT_SENT', 'EMBASSY_DOCUMENTS'];
const TRANSLATION_RE = /(übersetz|uebersetz|translat|tərcümə|tercume|перев)/i;

// ─── Facts ────────────────────────────────────────────────────────

export interface FactDoc {
  id: string;
  name: string;
  status: DocStatus;
  stage: DocStage;
  createdAt: Date;
  byClient: boolean;
  reviewNote: string | null;
}

export interface FactRequirement {
  id: string;
  key: string | null;
  stage: DocStage;
  required: boolean;
  title: L10n;
  docs: FactDoc[];
}

export interface CaseFacts {
  id: string;
  number: string;
  status: CaseStatus;
  visaType: VisaType;
  createdAt: Date;
  statusSince: Date;
  daysInStatus: number;
  typicalDays: number;
  assignedStaffId: string | null;
  client: { id: string; firstName: string; lastName: string; locale: Locale };
  passportExpiry: Date | null;
  plannedEntry: Date;
  appointmentAt: Date | null;
  /** IANA zone of the appointment place (null = Asia/Baku). */
  appointmentTz?: string | null;
  appointmentPlace: string | null;
  contract: { sentAt: Date; signedAt: Date | null } | null;
  /** CONTRACT_SENT: whose turn the case contract is (lib/caseContracts/turn); undefined = the client's. */
  contractTurn?: ContractTurn | null;
  /** The case contract follows the V2 flow (lib/caseContracts/flow): client first, then Triad Vision; then the İş müqaviləsi. */
  contractV2?: boolean;
  /** CONTRACT_SIGNED + V2: state of the İş müqaviləsi documents (undefined / null = old flow or not loaded). */
  workContract?: StepState | null;
  /** CONTRACT_SIGNED: payment state (lib/casePayment); undefined / null = not loaded (no payment rule). */
  payment?: CasePayment | null;
  /** EMBASSY_DOCUMENTS / EMBASSY_REVIEW: the main contract (German documents from Fertig) was sent; undefined = not loaded (no rule). */
  mainContractSent?: boolean;
  requirements: FactRequirement[];
  lastClientActivityAt: Date | null;
  lastClientMessageAt: Date | null;
  lastStaffMessageAt: Date | null;
  /**
   * The client has messages no staff member has opened yet (readAt null; opening the conversation = POST
   * /admin/cases/:id/messages/read). false = the team read them: the "cavab yoxdur" item is dropped. undefined = not loaded.
   */
  clientMessagesUnread?: boolean;
  openTasks: number;
  overdueTasks: number;
  packageBuiltAt: Date | null;
  translationOrdered: boolean;
  /** Any document / requirement that looks like a translation. */
  translationPresent: boolean;
  checklist: ChecklistItem[];
  purged: boolean;
}

const l10n = (v: unknown): L10n => {
  const t = (v ?? {}) as Partial<L10n>;
  const fb = t.de || t.en || t.az || t.ru || '';
  return { az: t.az || fb, de: t.de || fb, en: t.en || fb, ru: t.ru || fb };
};

const maxDate = (...ds: (Date | null | undefined)[]) => ds.reduce<Date | null>((m, d) => (d && (!m || d > m) ? d : m), null);

/** Facts of several cases with a fixed number of queries (no AI, no file reads). */
export const loadFacts = async (caseIds: string[], opts: { statusSince?: Map<string, Date>; now?: Date } = {}): Promise<CaseFacts[]> => {
  if (!caseIds.length) return [];
  const now = opts.now ?? new Date();
  const ids = [...new Set(caseIds)];
  const [cases, entered, msgs, actorEvents, tasks, packages, translations, settings] = await Promise.all([
    prisma.case.findMany({
      where: { id: { in: ids } },
      select: {
        id: true, number: true, status: true, visaType: true, createdAt: true, clientId: true, assignedStaffId: true, appointmentAt: true, appointmentPlace: true, appointmentTz: true, documentsPurgedAt: true,
        client: { select: { id: true, firstName: true, lastName: true, locale: true, passportExpiry: true } },
        contract: { select: { sentAt: true, signedAt: true, signatureRequestId: true } },
        arrivalPlan: { select: { flightDate: true } },
        visaCategory: { select: { processingMax: true } },
        requirements: {
          orderBy: [{ stage: 'asc' }, { sortOrder: 'asc' }],
          select: {
            id: true, key: true, stage: true, required: true, title: true,
            documents: { orderBy: { createdAt: 'desc' }, select: { id: true, originalName: true, status: true, stage: true, createdAt: true, uploadedById: true, reviewNote: true, expiresAt: true } },
          },
        },
        documents: { where: { requirementId: null }, select: { originalName: true } },
      },
    }),
    opts.statusSince
      ? Promise.resolve([] as { caseId: string; toStatus: CaseStatus | null; createdAt: Date }[])
      : prisma.caseEvent.findMany({ where: { caseId: { in: ids }, toStatus: { not: null } }, orderBy: { createdAt: 'desc' }, select: { caseId: true, toStatus: true, createdAt: true } }),
    prisma.caseMessage.groupBy({ by: ['caseId', 'authorId'], where: { caseId: { in: ids } }, _max: { createdAt: true } }),
    prisma.caseEvent.groupBy({ by: ['caseId', 'actorId'], where: { caseId: { in: ids } }, _max: { createdAt: true } }),
    prisma.task.findMany({ where: { caseId: { in: ids }, status: { in: ['TODO', 'IN_PROGRESS', 'REVIEW'] } }, select: { caseId: true, dueAt: true } }),
    prisma.caseEvent.groupBy({ by: ['caseId'], where: { caseId: { in: ids }, type: PACKAGE_EVENT }, _max: { createdAt: true } }),
    prisma.translationOrder.groupBy({ by: ['caseId'], where: { caseId: { in: ids }, status: { not: 'CANCELLED' } }, _count: { _all: true } }),
    getCaseAiSettings(),
  ]);

  // Cases with client messages nobody on the team has opened yet ("staff seen" = readAt on the client's messages).
  const unreadMsgs = await prisma.caseMessage.groupBy({ by: ['caseId', 'authorId'], where: { caseId: { in: ids }, readAt: null }, _count: { _all: true } });
  const contracts = await loadContractInfo(cases, now);
  const payments = await loadCasePayments(cases.filter((c) => c.status === 'CONTRACT_SIGNED').map((c) => c.id), now);
  const mainSent = await loadMainContractSent(cases.filter((c) => MAIN_CONTRACT_STAGES.includes(c.status)).map((c) => c.id));
  return cases.map((c) => {
    const since = opts.statusSince?.get(c.id) ?? entered.find((e) => e.caseId === c.id && e.toStatus === c.status)?.createdAt ?? c.createdAt;
    const clientMsg = msgs.find((m) => m.caseId === c.id && m.authorId === c.clientId)?._max.createdAt ?? null;
    const staffMsg = maxDate(...msgs.filter((m) => m.caseId === c.id && m.authorId !== c.clientId).map((m) => m._max.createdAt));
    const clientEvent = actorEvents.find((e) => e.caseId === c.id && e.actorId === c.clientId)?._max.createdAt ?? null;
    const requirements: FactRequirement[] = c.requirements.map((r) => ({
      id: r.id,
      key: r.key,
      stage: r.stage,
      required: r.required,
      title: l10n(r.title),
      docs: c.documentsPurgedAt
        ? []
        : r.documents.map((d) => ({ id: d.id, name: d.originalName, status: d.status, stage: d.stage, createdAt: d.createdAt, byClient: d.uploadedById === c.clientId, reviewNote: d.reviewNote })),
    }));
    const clientUpload = maxDate(...requirements.flatMap((r) => r.docs.filter((d) => d.byClient).map((d) => d.createdAt)));
    const passportDoc = c.requirements.find((r) => r.key === 'PASSPORT')?.documents.find((d) => d.status !== 'REJECTED' && d.expiresAt);
    const passportExpiry = c.client.passportExpiry ?? passportDoc?.expiresAt ?? null;
    const plannedEntry = c.arrivalPlan?.flightDate ?? (c.appointmentAt ? new Date(c.appointmentAt.getTime() + 28 * DAY) : new Date(now.getTime() + (c.visaCategory?.processingMax ?? 12) * 7 * DAY));
    const caseTasks = tasks.filter((t) => t.caseId === c.id);
    const typicalDays = c.status === 'DECISION_PENDING' && c.visaCategory?.processingMax ? c.visaCategory.processingMax * 7 : TYPICAL_DAYS[c.status];
    return {
      id: c.id,
      number: c.number,
      status: c.status,
      visaType: c.visaType,
      createdAt: c.createdAt,
      statusSince: since,
      daysInStatus: Math.floor((now.getTime() - since.getTime()) / DAY),
      typicalDays,
      assignedStaffId: c.assignedStaffId,
      client: { id: c.client.id, firstName: c.client.firstName, lastName: c.client.lastName, locale: c.client.locale },
      passportExpiry,
      plannedEntry,
      appointmentAt: c.appointmentAt,
      appointmentTz: c.appointmentTz,
      appointmentPlace: c.appointmentPlace,
      contract: c.contract ? { sentAt: c.contract.sentAt, signedAt: c.contract.signedAt } : null,
      contractTurn: contracts.get(c.id)?.turn ?? null,
      contractV2: contracts.get(c.id)?.v2 ?? false,
      workContract: contracts.get(c.id)?.work ?? null,
      payment: payments.get(c.id) ?? null,
      ...(MAIN_CONTRACT_STAGES.includes(c.status) ? { mainContractSent: mainSent.has(c.id) } : {}),
      requirements,
      lastClientActivityAt: maxDate(clientMsg, clientEvent, clientUpload),
      lastClientMessageAt: clientMsg,
      lastStaffMessageAt: staffMsg,
      clientMessagesUnread: unreadMsgs.some((m) => m.caseId === c.id && m.authorId === c.clientId),
      openTasks: caseTasks.length,
      overdueTasks: caseTasks.filter((t) => t.dueAt && t.dueAt < now).length,
      packageBuiltAt: packages.find((p) => p.caseId === c.id)?._max.createdAt ?? null,
      translationOrdered: translations.some((t) => t.caseId === c.id && t._count._all > 0),
      translationPresent:
        requirements.some((r) => TRANSLATION_RE.test(Object.values(r.title).join(' ')) || r.key === 'DIPLOMA_TRANSLATION' || r.docs.some((d) => d.status !== 'REJECTED' && TRANSLATION_RE.test(d.name))) ||
        c.documents.some((d) => TRANSLATION_RE.test(d.originalName)),
      checklist: checklistFor(settings, c.visaType),
      purged: !!c.documentsPurgedAt,
    };
  });
};

// ─── Steps and actions ────────────────────────────────────────────

export type RuleCode =
  | 'PASSPORT_EXPIRED'
  | 'PASSPORT_BEFORE_ENTRY'
  | 'APPOINTMENT_PASSED'
  | 'DOCS_TO_REVIEW'
  | 'APPOINTMENT_PACKAGE'
  | 'APPOINTMENT_REMIND'
  | 'UNANSWERED_MESSAGE'
  | 'CONFIRM_CONTRACT'
  | 'SEND_CONTRACT'
  | 'RETURN_FOR_CHANGES'
  | 'BOOK_APPOINTMENT'
  | 'CLIENT_IDLE'
  | 'OVERDUE_TASKS'
  | 'CONTRACT_NOT_SIGNED'
  | 'TRIAD_SIGN_CONTRACT'
  | 'TRIAD_SIGN_AFTER_CLIENT'
  | 'RESEND_CONTRACT'
  | 'SEND_WORK_CONTRACT'
  | 'AWAIT_PAYMENT'
  | 'RESEND_WORK_CONTRACT'
  | 'AWAIT_WORK_SIGNATURE'
  | 'AWAIT_CLIENT_SIGN'
  | 'AWAIT_CLIENT'
  | 'APPROVE_WORK_CONTRACT'
  | 'MISSING_DOCS'
  | 'DECISION_OVERDUE'
  | 'CHECKLIST_GAP'
  | 'TRANSLATION_MISSING'
  | 'STATUS_OVERDUE'
  | 'AWAIT_CLIENT_SUBMIT'
  | 'AWAIT_CLIENT_FIX'
  | 'AWAIT_DECISION'
  | 'VISA_APPROVED'
  | 'VISA_REFUSED'
  | 'SEND_MAIN_CONTRACT'
  | 'UNLOCK_EMBASSY_DOCS'
  | 'CONFIRM_PAYMENT_VISIT';

export type ActionId =
  | 'REVIEW_NOW'
  | 'REQUEST_DOCS'
  | 'REMIND_DOCS'
  | 'SEND_MESSAGE'
  | 'ASK_NEW_PASSPORT'
  | 'REQUEST_PASSPORT'
  | 'MARK_LODGED'
  | 'CONFIRM_CONTRACT'
  | 'RETURN_FOR_CHANGES'
  | 'OPEN_ACTIONS'
  | 'OPEN_MESSAGES'
  | 'OPEN_TASKS'
  | 'OPEN_ONBOARDING'
  | 'BUILD_PACKAGE'
  | 'CREATE_TASK'
  | 'REQUEST_TRANSLATION'
  | 'ORDER_TRANSLATION'
  | 'OPEN_DATA'
  | 'OPEN_CONTRACT'
  | 'OPEN_DRIVE_WORKFLOW'
  | 'RECORD_PAYMENT'
  | 'GO_EMBASSY_DOCS'
  | 'CONFIRM_PAYMENT_VISIT'
  | 'PROPOSE_PAYMENT_VISIT'
  | 'RECORD_APPOINTMENT';

export interface ApiCall {
  method: 'POST';
  /** Relative to /api. */
  path: string;
  body: Record<string, unknown>;
}

export type NextAction =
  | { id: ActionId; kind: 'review'; documentIds: string[] }
  | { id: ActionId; kind: 'request'; request: ApiCall; items: L10n[] }
  | { id: ActionId; kind: 'message'; request: ApiCall; draft: string; locale: Locale }
  | { id: ActionId; kind: 'task'; request: ApiCall; title: string }
  | { id: ActionId; kind: 'transition'; request: ApiCall; confirm: true; note?: string }
  | { id: ActionId; kind: 'package' }
  | { id: ActionId; kind: 'link'; href: string }
  | { id: ActionId; kind: 'scroll'; target: 'case-actions' | 'case-messages' | 'case-tasks' | 'case-onboarding' | 'case-data' | 'case-contract' };

export interface NextStep {
  code: RuleCode;
  /** 0–100, higher first. */
  priority: number;
  tone: 'urgent' | 'action' | 'info';
  params: Record<string, string | number>;
  /** Requirement titles / document names the step is about. */
  items: L10n[];
  actions: NextAction[];
}

const TASK_TEXT: Record<Locale, Record<'appointment' | 'translation' | 'decision' | 'idle' | 'overdue', (n: string) => string>> = {
  az: { appointment: (n) => `Səfirlik sənəd paketini müştəriyə ver, görüş tarixini qeyd et – ${n}`, translation: (n) => `Müştəridən diplomun təsdiqli tərcüməsini istə – ${n}`, decision: (n) => `Müştəridən səfirliyin cavabını soruş – ${n}`, idle: (n) => `Müştəriyə zəng et (cavab yoxdur) – ${n}`, overdue: (n) => `Müraciəti irəlilət – ${n}` },
  de: { appointment: (n) => `Botschaftsunterlagen an den Kunden übergeben, Termin eintragen – ${n}`, translation: (n) => `Beglaubigte Übersetzung des Diploms beim Kunden anfordern – ${n}`, decision: (n) => `Beim Kunden nach der Antwort der Botschaft fragen – ${n}`, idle: (n) => `Kunden anrufen (keine Antwort) – ${n}`, overdue: (n) => `Akte voranbringen – ${n}` },
  en: { appointment: (n) => `Hand the embassy document set to the client, record the appointment date – ${n}`, translation: (n) => `Ask the client for a certified translation of the diploma – ${n}`, decision: (n) => `Ask the client whether the embassy has replied – ${n}`, idle: (n) => `Call the client (no response) – ${n}`, overdue: (n) => `Move the case forward – ${n}` },
  ru: { appointment: (n) => `Передать клиенту пакет документов для посольства, внести дату приёма – ${n}`, translation: (n) => `Запросить у клиента заверенный перевод диплома – ${n}`, decision: (n) => `Узнать у клиента, ответило ли посольство – ${n}`, idle: (n) => `Позвонить клиенту (нет ответа) – ${n}`, overdue: (n) => `Продвинуть дело – ${n}` },
};

const casePath = (f: CaseFacts, sub: string) => `/admin/cases/${f.id}${sub}`;

const messageAction = (f: CaseFacts, id: ActionId, body: string): NextAction => {
  const draft = message(f.client.locale, f.client.firstName, body);
  return { id, kind: 'message', request: { method: 'POST', path: casePath(f, '/messages'), body: { body: draft } }, draft, locale: f.client.locale };
};

const requestAction = (f: CaseFacts, id: ActionId, items: { requirementId?: string; requirementKey?: string; title: L10n }[]): NextAction => ({
  id,
  kind: 'request',
  request: { method: 'POST', path: casePath(f, '/next-step/request-documents'), body: { items: items.map((i) => (i.requirementId ? { requirementId: i.requirementId } : { requirementKey: i.requirementKey, title: i.title })) } },
  items: items.map((i) => i.title),
});

const taskAction = (f: CaseFacts, kind: keyof (typeof TASK_TEXT)['de'], staffLocale: Locale, dueInDays = 1, now = new Date()): NextAction => {
  const title = TASK_TEXT[staffLocale][kind](`${f.number} ${f.client.firstName} ${f.client.lastName}`.trim());
  return {
    id: kind === 'translation' ? 'ORDER_TRANSLATION' : 'CREATE_TASK',
    kind: 'task',
    title,
    request: {
      method: 'POST',
      path: '/tasks',
      body: { title: title.slice(0, 200), caseId: f.id, priority: 'HIGH', dueAt: new Date(now.getTime() + dueInDays * DAY).toISOString(), assigneeIds: f.assignedStaffId ? [f.assignedStaffId] : [] },
    },
  };
};

const transition = (f: CaseFacts, id: ActionId, body: Record<string, unknown>, note?: string): NextAction => ({ id, kind: 'transition', confirm: true, request: { method: 'POST', path: casePath(f, '/actions'), body }, ...(note ? { note } : {}) });

const latest = (r: FactRequirement) => r.docs[0] ?? null;
const hasAccepted = (r: FactRequirement) => r.docs.some((d) => d.status === 'ACCEPTED');
const hasLive = (r: FactRequirement) => r.docs.some((d) => d.status !== 'REJECTED');

/** All matching rules of one case, highest priority first. */
export const computeSteps = (f: CaseFacts, opts: { now?: Date; staffLocale?: Locale } = {}): NextStep[] => {
  const now = opts.now ?? new Date();
  const staffLocale = opts.staffLocale ?? 'az';
  const L = f.client.locale;
  const T = MESSAGE_TEXT[L] ?? MESSAGE_TEXT.de;
  const steps: NextStep[] = [];
  const add = (s: Omit<NextStep, 'items' | 'params'> & { items?: L10n[]; params?: NextStep['params'] }) => steps.push({ items: [], params: {}, ...s });
  const final = FINAL_STATUSES.includes(f.status);
  const slow = f.typicalDays > 0 && f.daysInStatus > f.typicalDays;
  const daysSince = (d: Date | null) => (d ? Math.floor((now.getTime() - d.getTime()) / DAY) : null);

  if (f.status === 'CANCELLED') return [];
  if (f.status === 'APPROVED') {
    add({ code: 'VISA_APPROVED', priority: 20, tone: 'info', actions: [{ id: 'OPEN_ONBOARDING', kind: 'scroll', target: 'case-onboarding' }] });
    return steps;
  }
  if (f.status === 'REJECTED') {
    add({ code: 'VISA_REFUSED', priority: 20, tone: 'info', actions: [{ id: 'OPEN_ACTIONS', kind: 'scroll', target: 'case-actions' }] });
    return steps;
  }

  // Passport validity (before the case is lodged at the embassy).
  if (!final && f.status !== 'DECISION_PENDING' && f.passportExpiry) {
    const passportReq = f.requirements.find((r) => r.key === 'PASSPORT');
    const reqItem = passportReq ? [{ requirementId: passportReq.id, title: passportReq.title }] : [];
    const date = fmtDate(f.passportExpiry, L);
    const minValid = new Date(f.plannedEntry.getTime() + STATUTORY.passportMonthsAfterEntry * 30.44 * DAY);
    if (f.passportExpiry < now) {
      add({ code: 'PASSPORT_EXPIRED', priority: 97, tone: 'urgent', params: { date: f.passportExpiry.toISOString() }, actions: [messageAction(f, 'ASK_NEW_PASSPORT', T.passport(date)), ...(reqItem.length ? [requestAction(f, 'REQUEST_PASSPORT', reqItem)] : [])] });
    } else if (f.passportExpiry < minValid) {
      add({ code: 'PASSPORT_BEFORE_ENTRY', priority: 86, tone: 'urgent', params: { date: f.passportExpiry.toISOString(), entry: f.plannedEntry.toISOString() }, actions: [messageAction(f, 'ASK_NEW_PASSPORT', T.passport(date)), ...(reqItem.length ? [requestAction(f, 'REQUEST_PASSPORT', reqItem)] : [])] });
    }
  }

  // Appointment
  if (f.status === 'APPOINTMENT_SCHEDULED' && f.appointmentAt) {
    const ms = f.appointmentAt.getTime() - now.getTime();
    if (ms < -2 * HOUR) {
      add({ code: 'APPOINTMENT_PASSED', priority: 92, tone: 'urgent', params: { days: Math.max(0, Math.floor(-ms / DAY)), date: f.appointmentAt.toISOString() }, actions: [transition(f, 'MARK_LODGED', { action: 'MARK_LODGED' }), { id: 'OPEN_ACTIONS', kind: 'scroll', target: 'case-actions' }] });
    } else if (ms <= 7 * DAY) {
      const days = Math.max(0, Math.ceil(ms / DAY));
      const remind = messageAction(f, 'SEND_MESSAGE', T.appointment(formatAppointment(f.appointmentAt, f.appointmentTz, L), f.appointmentPlace));
      // Owner's order: no "build the embassy package" step any more (the client takes the documents; the package tool stays on the case page).
      add({ code: 'APPOINTMENT_REMIND', priority: days <= 3 ? 60 : 45, tone: 'info', params: { days, date: f.appointmentAt.toISOString() }, actions: [remind] });
    }
  }

  // Documents waiting for staff review
  const pending = f.requirements.filter((r) => r.stage === 'INITIAL' || r.stage === 'EMBASSY').flatMap((r) => r.docs.filter((d) => d.status === 'PENDING').map((d) => ({ d, r })));
  if (pending.length) {
    const reviewStatus = f.status === 'DOCUMENTS_REVIEW' || f.status === 'EMBASSY_REVIEW';
    add({
      code: 'DOCS_TO_REVIEW',
      priority: reviewStatus ? 91 : 72,
      tone: reviewStatus && slow ? 'urgent' : 'action',
      params: { count: pending.length, ...(slow && reviewStatus ? { days: f.daysInStatus, typical: f.typicalDays } : {}) },
      items: pending.slice(0, 6).map(({ r }) => r.title),
      actions: [{ id: 'REVIEW_NOW', kind: 'review', documentIds: pending.map(({ d }) => d.id) }],
    });
  }

  // Stage-specific workflow steps
  const stageOf: Partial<Record<CaseStatus, DocStage>> = { DOCUMENTS_REVIEW: 'INITIAL', EMBASSY_REVIEW: 'EMBASSY', DOCUMENTS_PENDING: 'INITIAL', EMBASSY_DOCUMENTS: 'EMBASSY' };
  const stage = stageOf[f.status];
  const stageReqs = stage ? f.requirements.filter((r) => r.stage === stage) : [];
  if ((f.status === 'DOCUMENTS_REVIEW' || f.status === 'EMBASSY_REVIEW') && !pending.length) {
    const notAccepted = stageReqs.filter((r) => r.required && !hasAccepted(r));
    if (!notAccepted.length) {
      if (f.status === 'DOCUMENTS_REVIEW') {
        add({ code: 'SEND_CONTRACT', priority: slow ? 89 : 84, tone: slow ? 'urgent' : 'action', params: { days: f.daysInStatus }, actions: [{ id: 'OPEN_ACTIONS', kind: 'scroll', target: 'case-actions' }] });
      } else if (f.mainContractSent === false) {
        // Owner's order: the appointment only after the main contract went to the client (rule SEND_MAIN_CONTRACT below).
      } else {
        // Embassy documents accepted + main contract sent: record the embassy appointment (the form in «Status əməliyyatları»).
        add({ code: 'BOOK_APPOINTMENT', priority: slow ? 89 : 84, tone: slow ? 'urgent' : 'action', params: { days: f.daysInStatus }, actions: [{ id: 'RECORD_APPOINTMENT', kind: 'scroll', target: 'case-actions' }] });
      }
    } else if (notAccepted.every((r) => latest(r)?.status === 'REJECTED')) {
      // Every open document was rejected: the client was told and can upload a replacement in this step
      // (lib/clientUploadTarget) — the ball is with the client, no "return for changes" needed.
      add({ code: 'AWAIT_CLIENT_FIX', priority: 45, tone: 'info', params: { count: notAccepted.length }, items: notAccepted.map((r) => r.title), actions: [{ id: 'OPEN_MESSAGES', kind: 'scroll', target: 'case-messages' }] });
    } else {
      const lines = notAccepted.map((r) => {
        const d = latest(r);
        const title = r.title[L] || r.title.de;
        return d?.status === 'REJECTED' && d.reviewNote ? `${title}: ${d.reviewNote}` : title;
      });
      const note = CHANGES_NOTE[L](lines).slice(0, 2000);
      add({ code: 'RETURN_FOR_CHANGES', priority: 83, tone: 'action', params: { count: notAccepted.length }, items: notAccepted.map((r) => r.title), actions: [transition(f, 'RETURN_FOR_CHANGES', { action: 'REQUEST_CHANGES', note }, note)] });
    }
  }

  // V2 (lib/caseContracts/turn): the Əmək müqaviləsi is approved by Triad Vision's signature, then the İş müqaviləsi:
  // staff upload 1–10 documents → the client signs them → staff approve the set (moves the case to the embassy
  // documents). The "Confirm contract" transition is refused while it is open, so every step opens the contracts panel.
  const openContract: NextAction = { id: 'OPEN_CONTRACT', kind: 'scroll', target: 'case-contract' };
  const workClientTurn = f.status === 'CONTRACT_SIGNED' && f.contractTurn === 'CLIENT';
  if (workClientTurn) {
    add({ code: 'AWAIT_WORK_SIGNATURE', priority: 40, tone: 'info', params: { days: f.daysInStatus }, actions: [openContract] });
    if (f.daysInStatus >= 3) add({ code: 'CONTRACT_NOT_SIGNED', priority: f.daysInStatus >= f.typicalDays ? 70 : 62, tone: 'action', params: { days: f.daysInStatus }, actions: [messageAction(f, 'SEND_MESSAGE', T.sign), openContract] });
  }
  if (f.status === 'CONTRACT_SIGNED' && f.contractTurn === 'STAFF') {
    const work = f.workContract;
    const urgent = { priority: slow ? 90 : 85, tone: (slow ? 'urgent' : 'action') as NextStep['tone'], params: { days: f.daysInStatus } };
    // Single-contract flow (owner's order): Əmək müqaviləsi approved → the client pays → staff record it ("Ödəniş alındı":
    // amount + plan, the dialog) → staff open the embassy documents ("Davam et — səfirlik sənədlərini aç") → the client
    // uploads them → accepted → the main contract from Fertig → the embassy appointment.
    const payDue = paymentDue({ status: f.status, contractTurn: f.contractTurn, work, paid: f.payment ? f.payment.paid : null });
    const unlock: NextAction = { id: 'GO_EMBASSY_DOCS', kind: 'transition', confirm: true, request: { method: 'POST', path: casePath(f, '/embassy-unlock'), body: {} } };
    const recordPay: NextAction = { id: 'RECORD_PAYMENT', kind: 'transition', confirm: true, request: { method: 'POST', path: casePath(f, '/payment'), body: {} } };
    // The client picked an office time for the payment: "Gözləyir" until staff confirm it or ask for another time.
    const pendingVisit = payDue && f.payment?.visit && f.payment.visit.confirmed === false ? f.payment.visit : null;
    if (pendingVisit) add({ code: 'CONFIRM_PAYMENT_VISIT', ...urgent, params: { days: f.daysInStatus, visit: pendingVisit.startsAt.toISOString(), ...(pendingVisit.location ? { place: pendingVisit.location } : {}) }, actions: [
      { id: 'CONFIRM_PAYMENT_VISIT', kind: 'transition', confirm: true, request: { method: 'POST', path: casePath(f, '/payment-visit/confirm'), body: {} } },
      { id: 'PROPOSE_PAYMENT_VISIT', kind: 'transition', confirm: true, request: { method: 'POST', path: casePath(f, '/payment-visit/propose'), body: {} } },
      recordPay,
    ] });
    else if (payDue) add({ code: 'AWAIT_PAYMENT', ...urgent, params: { days: f.daysInStatus, ...(f.payment?.visit ? { visit: f.payment.visit.startsAt.toISOString() } : {}), ...(f.payment?.openCents ? { amount: f.payment.openCents / 100, currency: f.payment.currency } : {}) }, actions: [recordPay] });
    else if (work === 'NOT_SENT') add({ code: 'UNLOCK_EMBASSY_DOCS', ...urgent, actions: [unlock] });
    else if (work === 'RETURNED' || work === 'DECLINED' || work === 'EXPIRED' || work === 'CANCELLED') add({ code: 'RESEND_WORK_CONTRACT', ...urgent, params: { days: f.daysInStatus, state: work }, actions: [openContract] });
    else if (work === 'SIGNED') add({ code: 'APPROVE_WORK_CONTRACT', ...urgent, actions: [openContract] });
    // Facts without the İş müqaviləsi state (older callers): staff check it in the contracts panel.
    else add({ code: 'CONFIRM_CONTRACT', ...urgent, actions: [openContract] });
  }
  if (f.status === 'CONTRACT_SIGNED' && !f.contractTurn) {
    const signedDays = f.contract?.signedAt ? Math.max(0, Math.floor((now.getTime() - f.contract.signedAt.getTime()) / DAY)) : f.daysInStatus;
    add({ code: 'CONFIRM_CONTRACT', priority: slow ? 90 : 85, tone: slow ? 'urgent' : 'action', params: { days: signedDays }, actions: [transition(f, 'CONFIRM_CONTRACT', { action: 'CONFIRM_CONTRACT' }), { id: 'OPEN_ACTIONS', kind: 'scroll', target: 'case-actions' }] });
  }

  // Əmək müqaviləsi (CONTRACT_SENT): old flow — Triad Vision signs first, the client is invited only afterwards;
  // V2 — the client signs first, then Triad Vision. Never chase the client while it is Triad Vision's turn.
  const clientContractTurn = f.status === 'CONTRACT_SENT' && (f.contractTurn === undefined || f.contractTurn === 'CLIENT' || f.contractTurn === null);
  if (f.status === 'CONTRACT_SENT' && f.contractTurn === 'TRIAD') {
    add({ code: f.contractV2 ? 'TRIAD_SIGN_AFTER_CLIENT' : 'TRIAD_SIGN_CONTRACT', priority: f.daysInStatus >= 1 ? 87 : 80, tone: f.daysInStatus >= 2 ? 'urgent' : 'action', params: { days: f.daysInStatus }, actions: [openContract] });
  }
  if (f.status === 'CONTRACT_SENT' && f.contractTurn === 'STAFF') {
    add({ code: 'RESEND_CONTRACT', priority: 86, tone: 'action', params: { days: f.daysInStatus }, actions: [openContract] });
  }
  if (clientContractTurn && f.daysInStatus >= 3) {
    add({ code: 'CONTRACT_NOT_SIGNED', priority: f.daysInStatus >= f.typicalDays ? 70 : 62, tone: 'action', params: { days: f.daysInStatus }, actions: [messageAction(f, 'SEND_MESSAGE', T.sign)] });
  }

  // The client's turn to sign the Əmək müqaviləsi: never an empty "next step" (the chase rule above only starts after 3 days).
  if (clientContractTurn) add({ code: 'AWAIT_CLIENT_SIGN', priority: 30, tone: 'info', params: { days: f.daysInStatus }, actions: [openContract] });

  // Owner's order: the main contract (German documents from Fertig) only after the embassy documents are all accepted
  // (the send is refused before — lib/casePayment mainContractBlock); the embassy appointment only after it.
  if (f.mainContractSent === false && f.status === 'EMBASSY_REVIEW' && !pending.length && !stageReqs.some((r) => r.required && !hasAccepted(r))) {
    add({ code: 'SEND_MAIN_CONTRACT', priority: slow ? 89 : 85, tone: slow ? 'urgent' : 'action', params: { days: f.daysInStatus }, actions: [{ id: 'OPEN_DRIVE_WORKFLOW', kind: 'link', href: '/workspace/drive' }] });
  }

  // Missing documents while the client uploads
  const missing = (f.status === 'DOCUMENTS_PENDING' || f.status === 'EMBASSY_DOCUMENTS') ? stageReqs.filter((r) => r.required && !hasLive(r)) : [];
  if (missing.length) {
    const titles = missing.map((r) => r.title[L] || r.title.de);
    add({
      code: 'MISSING_DOCS',
      priority: 60 + (slow ? 8 : 0),
      tone: 'action',
      params: { count: missing.length, days: f.daysInStatus },
      items: missing.map((r) => r.title),
      actions: [requestAction(f, 'REMIND_DOCS', missing.map((r) => ({ requirementId: r.id, title: r.title }))), messageAction(f, 'SEND_MESSAGE', T.docs(titles))],
    });
  } else if (f.status === 'DOCUMENTS_PENDING' || f.status === 'EMBASSY_DOCUMENTS') {
    // Everything uploaded, but the client has not pressed "submit for review" yet.
    if (stageReqs.some((r) => r.required) && f.daysInStatus >= 2) add({ code: 'AWAIT_CLIENT_SUBMIT', priority: 40, tone: 'info', params: { days: f.daysInStatus }, actions: [{ id: 'OPEN_MESSAGES', kind: 'scroll', target: 'case-messages' }] });
  }

  // Client silent while the case waits for them
  if ((CLIENT_SIDE.includes(f.status) && (f.status !== 'CONTRACT_SENT' || clientContractTurn)) || workClientTurn) {
    const idle = daysSince(f.lastClientActivityAt ?? f.statusSince);
    const staffRecent = f.lastStaffMessageAt && now.getTime() - f.lastStaffMessageAt.getTime() < 3 * DAY;
    if (idle !== null && idle >= 7 && !staffRecent) {
      const body = missing.length ? T.docs(missing.map((r) => r.title[L] || r.title.de)) : f.status === 'CONTRACT_SENT' || workClientTurn ? T.sign : T.idle;
      add({ code: 'CLIENT_IDLE', priority: 75 + Math.min(10, idle - 7), tone: idle >= 14 ? 'urgent' : 'action', params: { days: idle }, actions: [messageAction(f, 'SEND_MESSAGE', body), taskAction(f, 'idle', staffLocale, 1, now)] });
    }
  }

  // Embassy checklist items that were never requested in this case
  if (f.status === 'EMBASSY_DOCUMENTS' || f.status === 'EMBASSY_REVIEW') {
    const keys = new Set(f.requirements.map((r) => r.key).filter(Boolean));
    const gaps = f.checklist.filter((i) => i.requirementKey && !keys.has(i.requirementKey) && !(i.requirementKey === 'SIGNED_CONTRACT' && f.contract?.signedAt));
    if (gaps.length) {
      add({ code: 'CHECKLIST_GAP', priority: 55, tone: 'action', params: { count: gaps.length }, items: gaps.map((g) => g.label), actions: [requestAction(f, 'REQUEST_DOCS', gaps.map((g) => ({ requirementKey: g.requirementKey!, title: g.label })))] });
    }
  }

  // Diploma without a German translation (skilled-work / training / study visas)
  if ((f.status === 'EMBASSY_DOCUMENTS' || f.status === 'EMBASSY_REVIEW') && ['WORK', 'AUSBILDUNG', 'WEITERBILDUNG', 'STUDY', 'JOB_SEEKER'].includes(f.visaType) && !f.translationPresent && !f.translationOrdered) {
    const diploma = f.requirements.find((r) => r.key === 'DIPLOMA' && hasLive(r));
    if (diploma) {
      const title = TRANSLATION_TITLE(diploma.title);
      add({
        code: 'TRANSLATION_MISSING',
        priority: 52,
        tone: 'action',
        items: [diploma.title],
        actions: [requestAction(f, 'REQUEST_TRANSLATION', [{ requirementKey: 'DIPLOMA_TRANSLATION', title }]), taskAction(f, 'translation', staffLocale, 3, now), messageAction(f, 'SEND_MESSAGE', T.translation(diploma.title[L] || diploma.title.de))],
      });
    }
  }

  // (The "client confirms their embassy data" feature stays, but it is no next step: it never blocks anything — owner's decision.)

  if (f.overdueTasks > 0) add({ code: 'OVERDUE_TASKS', priority: 68, tone: 'action', params: { count: f.overdueTasks }, actions: [{ id: 'OPEN_TASKS', kind: 'scroll', target: 'case-tasks' }] });

  if (f.status === 'DECISION_PENDING') {
    if (slow) add({ code: 'DECISION_OVERDUE', priority: 58, tone: 'action', params: { days: f.daysInStatus, typical: f.typicalDays }, actions: [taskAction(f, 'decision', staffLocale, 1, now), { id: 'OPEN_ACTIONS', kind: 'scroll', target: 'case-actions' }] });
    else add({ code: 'AWAIT_DECISION', priority: 15, tone: 'info', params: { days: f.daysInStatus, typical: f.typicalDays }, actions: [{ id: 'OPEN_ACTIONS', kind: 'scroll', target: 'case-actions' }] });
  }

  // Slow in a staff-side status with nothing more specific to do.
  // (Not while the client signs the İş müqaviləsi: CONTRACT_SIGNED is then the client's side.)
  if (slow && !workClientTurn && !steps.some((s) => s.priority >= 80) && ['DOCUMENTS_REVIEW', 'CONTRACT_SIGNED', 'EMBASSY_REVIEW'].includes(f.status)) {
    add({ code: 'STATUS_OVERDUE', priority: 64, tone: 'action', params: { days: f.daysInStatus, typical: f.typicalDays }, actions: [taskAction(f, 'overdue', staffLocale, 1, now)] });
  }

  // A case that waits for the client with nothing more specific to say: still name the pending party.
  if (!steps.length && (CLIENT_SIDE.includes(f.status) || workClientTurn)) add({ code: 'AWAIT_CLIENT', priority: 20, tone: 'info', params: { days: f.daysInStatus }, actions: [] });

  steps.sort((a, b) => b.priority - a.priority);

  // Unanswered client message: never hides the process step — it comes right after the first one (first only when
  // there is no other step). Dropped once a staff member opened the conversation (clientMessagesUnread false).
  if (f.lastClientMessageAt && (!f.lastStaffMessageAt || f.lastClientMessageAt > f.lastStaffMessageAt) && f.clientMessagesUnread !== false) {
    const hours = Math.floor((now.getTime() - f.lastClientMessageAt.getTime()) / HOUR);
    const message: NextStep = { code: 'UNANSWERED_MESSAGE', priority: hours >= 24 ? 88 : 76, tone: hours >= 24 ? 'urgent' : 'action', params: { hours }, items: [], actions: [{ id: 'OPEN_MESSAGES', kind: 'scroll', target: 'case-messages' }] };
    steps.splice(Math.min(1, steps.length), 0, message);
  }
  return steps;
};

export interface NextStepView {
  caseId: string;
  status: CaseStatus;
  /** The top 3. */
  steps: NextStep[];
  /** Further matching rules (shown on "more"). */
  rest: NextStep[];
  total: number;
  clientLocale: Locale;
  daysInStatus: number;
  typicalDays: number;
  generatedAt: string;
}

export const nextStepView = (f: CaseFacts, opts: { now?: Date; staffLocale?: Locale } = {}): NextStepView => {
  const all = computeSteps(f, opts);
  return { caseId: f.id, status: f.status, steps: all.slice(0, 3), rest: all.slice(3), total: all.length, clientLocale: f.client.locale, daysInStatus: f.daysInStatus, typicalDays: f.typicalDays, generatedAt: (opts.now ?? new Date()).toISOString() };
};

export const nextStepFor = async (caseId: string, opts: { now?: Date; staffLocale?: Locale } = {}) => {
  const [f] = await loadFacts([caseId], { now: opts.now });
  return f ? { facts: f, view: nextStepView(f, opts) } : null;
};

/** Compact summary for list rows (rules only). */
export interface NextStepSummary {
  code: RuleCode;
  tone: NextStep['tone'];
  params: NextStep['params'];
  more: number;
  /** Who acts next (lib/caseNext/waiting): the team ("Sizdən gözlənilir"), the client (muted) or nobody. */
  waiting: Waiting;
  /** The step the team has to do when `waiting` is 'staff' (may differ from `code` when the top step waits for the client). */
  staffCode: RuleCode | null;
  staffParams: NextStep['params'];
  /** Case page tab (?tab=) where the step is done: the chip links there. */
  tab: CaseTabKey;
}

export const nextStepSummaries = async (caseIds: string[], opts: { statusSince?: Map<string, Date>; now?: Date } = {}) => {
  const facts = await loadFacts(caseIds, opts);
  const out = new Map<string, NextStepSummary | null>();
  const approvedOpen = await approvedWaitingIds(facts.filter((f) => f.status === 'APPROVED').map((f) => f.id), opts.now);
  for (const f of facts) {
    const steps = computeSteps(f, { now: opts.now });
    if (!steps[0]) {
      out.set(f.id, null);
      continue;
    }
    // APPROVED: the single "visa granted" step is the team's only while arrival / Cod 95 work is open.
    const c = f.status === 'APPROVED' ? (approvedOpen.has(f.id) ? { waiting: 'staff' as const, staffCode: steps[0].code, staffParams: steps[0].params } : { waiting: 'none' as const, staffCode: null, staffParams: {} }) : classifySteps(steps);
    out.set(f.id, { code: steps[0].code, tone: steps[0].tone, params: steps[0].params, more: steps.length - 1, waiting: c.waiting, staffCode: c.staffCode, staffParams: c.staffParams, tab: tabOfCode(c.staffCode ?? steps[0].code) });
  }
  return out;
};
