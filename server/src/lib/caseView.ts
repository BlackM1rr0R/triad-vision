import { prisma } from '../db.js';
import { notFound } from './http.js';
import { ballInCourtFor } from './clientProcess/ballInCourt.js'; // "who acts next" (client process)
import { caseUsesV2Contract, loadContractTurns } from './caseContracts/turn.js'; // V2 Əmək müqaviləsi (no signature check step)
import { mainContractSentAt } from './caseContracts/mainContract.js'; // German documents sent from Fertig (appointment gate)
import { clientHiddenContractDocs } from './caseContracts/clientVisibility.js'; // withdrawn contract files: not for the client
import { clientVisibleRequirements } from './earlyEmbassy/rules.js'; // embassy documents locked until "Davam et"
import { MESSAGE_FILES } from './messagingPlus/files.js'; // files sent in the chat
import { partnerUploadersOf } from './partnerPortal/uploaders.js'; // staff label "Referal yüklədi: …"

type DetailForStats = {
  status: string;
  createdAt: Date;
  decisionAt: Date | null;
  clientId: string;
  events: { type: string; toStatus: string | null; createdAt: Date; actor: { role: string } | null }[];
  messages: { authorId: string; createdAt: Date; readAt?: Date | null }[];
  requirements: { stage: string; required: boolean; documents: { status: string; createdAt: Date; size: number }[] }[];
  otherDocuments: { size: number }[];
};

const DAY = 24 * 60 * 60 * 1000;

/**
 * Figures derived from a loaded case (never stored): how long each step took, document and message
 * balance, who acted last. Used by the admin case page and the super-admin oversight views.
 */
export const caseStats = (c: DetailForStats) => {
  const now = Date.now();
  // Status history oldest → newest from status-changing events, then durations between them.
  const changes = [...c.events].filter((e) => e.toStatus).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const statusHistory = changes.map((e, i) => {
    const end = i + 1 < changes.length ? changes[i + 1].createdAt.getTime() : now;
    return { status: e.toStatus as string, enteredAt: e.createdAt, days: Math.round(((end - e.createdAt.getTime()) / DAY) * 10) / 10, current: i + 1 === changes.length };
  });
  const docs = c.requirements.flatMap((r) => r.documents);
  const requiredReqs = c.requirements.filter((r) => r.required);
  const clientMsgs = c.messages.filter((m) => m.authorId === c.clientId);
  const staffMsgs = c.messages.filter((m) => m.authorId !== c.clientId);
  const lastClientMsg = clientMsgs.at(-1)?.createdAt ?? null;
  const lastStaffMsg = staffMsgs.at(-1)?.createdAt ?? null;
  const lastEvent = c.events.reduce<DetailForStats['events'][number] | null>((m, e) => (!m || e.createdAt > m.createdAt ? e : m), null);
  const currentSince = statusHistory.at(-1)?.enteredAt ?? c.createdAt;
  return {
    ageDays: Math.floor((now - c.createdAt.getTime()) / DAY),
    daysInStatus: Math.floor((now - currentSince.getTime()) / DAY),
    statusSince: currentSince,
    statusHistory,
    statusChanges: changes.length,
    daysToDecision: c.decisionAt ? Math.round(((c.decisionAt.getTime() - c.createdAt.getTime()) / DAY) * 10) / 10 : null,
    documents: {
      total: docs.length + c.otherDocuments.length,
      pending: docs.filter((d) => d.status === 'PENDING').length,
      accepted: docs.filter((d) => d.status === 'ACCEPTED').length,
      rejected: docs.filter((d) => d.status === 'REJECTED').length,
      bytes: docs.reduce((a, d) => a + d.size, 0) + c.otherDocuments.reduce((a, d) => a + d.size, 0),
      requiredTotal: requiredReqs.length,
      requiredAccepted: requiredReqs.filter((r) => r.documents.some((d) => d.status === 'ACCEPTED')).length,
      lastUploadAt: docs.reduce<Date | null>((m, d) => (!m || d.createdAt > m ? d.createdAt : m), null),
    },
    messages: {
      total: c.messages.length,
      fromClient: clientMsgs.length,
      fromStaff: staffMsgs.length,
      lastClientAt: lastClientMsg,
      lastStaffAt: lastStaffMsg,
      // a staff member opening the conversation (readAt on the client's messages) counts as handled
      awaitingStaffReply: !!lastClientMsg && (!lastStaffMsg || lastClientMsg > lastStaffMsg) && !clientMsgs.at(-1)?.readAt,
    },
    lastActivity: lastEvent ? { type: lastEvent.type, at: lastEvent.createdAt, byRole: lastEvent.actor?.role ?? null } : null,
    eventsTotal: c.events.length,
  };
};

/**
 * Case columns that are internal to the team and never go to the client portal: the client register's
 * extra columns + internal note (registerData._note), the team document workflow and the drive placement.
 * Used as a Prisma `omit` for every client-facing read of whole Case rows.
 */
export const CLIENT_HIDDEN_CASE_FIELDS = {
  registerData: true,
  processingStage: true,
  processingStageAt: true,
  processingStageById: true,
  processingAssigneeId: true,
  driveParentId: true,
} as const;

/** Full case detail used by both the client portal and the admin panel. */
export const loadCaseDetail = async (caseId: string, opts: { forStaff: boolean }) => {
  const c = await prisma.case.findUnique({
    where: { id: caseId },
    omit: opts.forStaff ? undefined : CLIENT_HIDDEN_CASE_FIELDS,
    include: {
      // The home address only for staff (ADDRESS group: masked by policy, revealed with a reason in the case aside).
      client: { select: { id: true, firstName: true, lastName: true, email: true, phone: true, locale: true, address: opts.forStaff, avatarUpdatedAt: opts.forStaff } },
      assignedStaff: { select: { id: true, firstName: true, lastName: true } },
      visaCategory: { select: { id: true, slug: true, title: true, visaLabel: true } },
      requirements: {
        orderBy: [{ stage: 'asc' }, { sortOrder: 'asc' }],
        include: { documents: { orderBy: { createdAt: 'desc' } } },
      },
      documents: { where: { requirementId: null }, orderBy: { createdAt: 'desc' } },
      contract: true,
      events: {
        where: opts.forStaff ? {} : { visibleToClient: true },
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: { firstName: true, lastName: true, role: true } } },
      },
      messages: {
        orderBy: { createdAt: 'asc' },
        // voice: messaging plus (voice messages); the audio itself is served by /api/messaging-plus/voice/:id
        include: { author: { select: { id: true, firstName: true, lastName: true, role: true } }, voice: { select: { id: true, mimeType: true, durationMs: true, transcriptStatus: true, transcript: true, transcriptLang: true } }, files: MESSAGE_FILES },
      },
    },
  });
  if (!c) throw notFound('CASE_NOT_FOUND');

  const docIds = [c.contract?.fileDocumentId, c.contract?.signedDocumentId].filter(Boolean) as string[];
  const contractDocs = docIds.length ? await prisma.document.findMany({ where: { id: { in: docIds } } }) : [];
  const byId = new Map(contractDocs.map((d) => [d.id, d]));
  // Client: contract files of a withdrawn / superseded / expired request are not shown (staff keep the history).
  const hidden = opts.forStaff ? new Set<string>() : await clientHiddenContractDocs(c.id, [...c.documents, ...contractDocs]);
  // Staff: documents a partner / referrer uploaded on the client's behalf carry who it was ("Referal yüklədi: …").
  const uploaders = opts.forStaff ? await partnerUploadersOf(c.requirements.flatMap((r) => r.documents.map((d) => d.uploadedById))) : null;
  const requirements = uploaders?.size
    ? c.requirements.map((r) => ({
        ...r,
        documents: r.documents.map((d) => {
          const u = d.uploadedById ? uploaders.get(d.uploadedById) : undefined;
          return u ? { ...d, uploadedByPartner: { name: u.name, referrer: u.referrer } } : d;
        }),
      }))
    : c.requirements;

  return {
    ...c,
    // Client: the embassy documents stay hidden until "Davam et — səfirlik sənədlərini aç" (lib/earlyEmbassy/rules).
    requirements: opts.forStaff ? requirements : clientVisibleRequirements(c.status, requirements),
    // Internal drive placement (vacancy folder): staff only.
    driveParentId: opts.forStaff ? (c as { driveParentId?: string | null }).driveParentId : undefined,
    contract: c.contract && {
      ...c.contract,
      file: hidden.has(c.contract.fileDocumentId) ? null : (byId.get(c.contract.fileDocumentId) ?? null),
      signedFile: c.contract.signedDocumentId && !hidden.has(c.contract.signedDocumentId) ? (byId.get(c.contract.signedDocumentId) ?? null) : null,
      signerIp: opts.forStaff ? c.contract.signerIp : undefined,
      signerUserAgent: opts.forStaff ? c.contract.signerUserAgent : undefined,
    },
    // Documents not tied to a requirement (contract, visa scan, other files uploaded by staff, embassy packages)
    // The client also gets every signed copy / contract version not shown in the contract card (İş müqaviləsi
    // documents, other signed requests, earlier versions): all their documents can be opened (/api/files/:id).
    otherDocuments: c.documents.filter(
      (d) =>
        d.stage === 'VISA' ||
        d.stage === 'OTHER' ||
        d.stage === 'EMBASSY' ||
        (!opts.forStaff && (d.stage === 'CONTRACT' || d.stage === 'CONTRACT_SIGNED') && !docIds.includes(d.id) && !hidden.has(d.id)),
    ),
    documents: undefined,
    // "Top kimdÉ™dir?": who must act next, ETA, time per side (lib/clientProcess/ballInCourt)
    ballInCourt: await ballInCourtFor(c.id),
    // Main contract (German documents from "Fertig") sent: the embassy appointment may be recorded (lib/caseContracts/mainContract).
    mainContractSentAt: await mainContractSentAt(c.id),
    // The Əmək müqaviləsi is a V2 contract (Triad Vision's signature approves it): no old "check the signature" step.
    contractV2: await caseUsesV2Contract(c.id),
    // CONTRACT_SENT, but the contract request was returned / expired / declined / voided: staff send a new version.
    contractResend: c.status === 'CONTRACT_SENT' && (await loadContractTurns([{ id: c.id, status: c.status, contract: c.contract }])).get(c.id) === 'STAFF',
  };
};
