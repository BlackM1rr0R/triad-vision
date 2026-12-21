import { prisma } from '../../db.js';
import { notFound } from '../http.js';
import { clientUploadStageFor } from '../clientUploadTarget.js';
import { forecastForCase } from '../journey/forecast.js';
import { requirementsFor } from '../docsIntel/requirementTemplates.js';
import { familyRequirementsFor } from '../family/requirements.js';
import { stripAiFlag } from '../ai/translate.js';
import { buildOverview, type DocProgressOverview } from './build.js';
import { clientVisibleRequirements, earlyEmbassyOpen, embassyDocsLocked } from '../earlyEmbassy/rules.js';
import { ensureEarlyEmbassyRequirements } from '../earlyEmbassy/service.js'; // embassy rows while waiting for the contract
import { loadCasePayments } from '../casePayment/index.js';
import { mainContractSentAt } from '../caseContracts/mainContract.js';

/**
 * Loads one case of the client and builds the process overview (lib/docProgress/build.ts). Only the client's own
 * case (404 otherwise). Reads the team stage (Case.processingStage / processingStageAt) but returns nothing else of
 * the team workflow: no staff, no notes, no history, no review notes.
 */
export const docProgressForClient = async (caseId: string, userId: string) => {
  const owner = await prisma.case.findUnique({ where: { id: caseId }, select: { clientId: true } });
  if (!owner || owner.clientId !== userId) throw notFound('CASE_NOT_FOUND');
  // A case already waiting for the contract gets its embassy list now (idempotent; lib/earlyEmbassy).
  await ensureEarlyEmbassyRequirements(caseId);
  return loadOverview(caseId, { forStaff: false });
};

/**
 * The same eight stages for the admin panel (case page, quick preview): same facts and same buildOverview as the
 * client's page, so staff and client always see the same current stage. Read-only (no lazy embassy rows) and only
 * the steps; the caller has already checked the access to the case (admin routes, case scope).
 */
export type CaseStages = Pick<DocProgressOverview, 'percent' | 'steps'>;
export const caseStagesForStaff = async (caseId: string): Promise<CaseStages> => {
  const { percent, steps } = await loadOverview(caseId, { forStaff: true });
  return { percent, steps };
};

const loadOverview = async (caseId: string, opts: { forStaff: boolean }) => {
  const c = await prisma.case.findUnique({
    where: { id: caseId },
    select: {
      id: true,
      number: true,
      status: true,
      visaType: true,
      visaCategoryId: true,
      closedAt: true,
      decisionAt: true,
      processingStage: true,
      processingStageAt: true,
      requirements: {
        orderBy: [{ stage: 'asc' }, { sortOrder: 'asc' }],
        select: { id: true, stage: true, key: true, title: true, required: true, sortOrder: true, documents: { select: { status: true, createdAt: true } } },
      },
    },
  });
  if (!c) throw notFound('CASE_NOT_FOUND');

  const forecast = await forecastForCase(c.id);
  // Facts of the steps that turn green only when really done (lib/docProgress/build stepStates).
  const [approvedContract, payments, mainSentAt] = await Promise.all([
    prisma.signatureRequest.count({ where: { caseId: c.id, isCaseContract: true, contractKind: 'LABOUR', approvedAt: { not: null } } }),
    loadCasePayments([c.id]),
    mainContractSentAt(c.id),
  ]);
  // Early embassy uploads (lib/earlyEmbassy): the case waits for the work contract.
  const earlyEmbassy = earlyEmbassyOpen(c.status, c.requirements.filter((r) => r.stage === 'INITIAL'));
  const hasEmbassy = c.requirements.some((r) => r.stage === 'EMBASSY');
  // Embassy rows of a case before "Davam et" (created early): not listed, only the locked preview (lib/earlyEmbassy/rules).
  const locked = embassyDocsLocked(c.status);
  const lockedRows = locked && hasEmbassy ? c.requirements.filter((r) => r.stage === 'EMBASSY').map((r) => ({ key: r.key ?? null, title: stripAiFlag(r.title), required: r.required })) : null;
  // Before the embassy step the case has no EMBASSY rows yet: show the list it will get (same source as createRequirements).
  // Staff only read the steps; the preview list never changes them.
  const preview = lockedRows ??
    (opts.forStaff || hasEmbassy || !['DOCUMENTS_PENDING', 'DOCUMENTS_REVIEW', 'CONTRACT_SENT', 'CONTRACT_SIGNED'].includes(c.status)
      ? null
      : ((await familyRequirementsFor(prisma, c.id, 'EMBASSY')) ?? (await requirementsFor(prisma, 'EMBASSY', c.visaCategoryId))).map((r) => ({
          key: r.key ?? null,
          title: stripAiFlag(r.title),
          required: r.required,
        })));

  return buildOverview({
    caseId: c.id,
    number: c.number,
    status: c.status,
    visaType: c.visaType,
    steps: forecast.steps,
    closedAt: c.closedAt,
    decisionAt: c.decisionAt,
    requirements: clientVisibleRequirements(c.status, c.requirements).map((r) => ({ ...r, title: stripAiFlag(r.title), uploadable: !!clientUploadStageFor(c.status, r, { earlyEmbassy }) })),
    embassyPreview: preview,
    processing: { stage: c.processingStage, at: c.processingStageAt },
    contractApproved: approvedContract > 0,
    paid: !!payments.get(c.id)?.paid,
    mainContractSentAt: mainSentAt,
  });
};
