import { describe, expect, it } from 'vitest';
import type { CaseStatus } from '@prisma/client';
import {
  buildOverview,
  stepStates,
  processingViewOf,
  countItems,
  requirementStatus,
  stageShare,
  visibleProcessingStage,
  waitingForContract,
  type OverviewInput,
  type RequirementFact,
} from '../../src/lib/docProgress/build.js';
import { PROCESSING_COPY, processingLabel } from '../../src/lib/docProgress/texts.js';

const D = (s: string) => new Date(`2026-${s}T09:00:00Z`);
const t = (s: string) => ({ az: `${s} az`, de: `${s} de`, en: `${s} en`, ru: `${s} ru` });
const req = (id: string, stage: 'INITIAL' | 'EMBASSY', docs: ('PENDING' | 'ACCEPTED' | 'REJECTED')[], over: Partial<RequirementFact> = {}): RequirementFact => ({
  id,
  stage,
  key: id.toUpperCase(),
  title: t(id),
  required: true,
  documents: docs.map((status, i) => ({ status, createdAt: D(`10-0${i + 1}`) })),
  uploadable: false,
  ...over,
});

// Forecast steps (lib/journey/forecast): the embassy documents belong to the contract step.
const STEP_FOR: Record<string, number> = { DOCUMENTS_PENDING: 0, DOCUMENTS_REVIEW: 0, CONTRACT_SENT: 1, CONTRACT_SIGNED: 1, EMBASSY_DOCUMENTS: 1, EMBASSY_REVIEW: 1, APPOINTMENT_SCHEDULED: 2, DECISION_PENDING: 3 };
const steps = (status: CaseStatus): OverviewInput['steps'] => {
  const cur = STEP_FOR[status] ?? (status === 'CANCELLED' ? -1 : 4);
  return (['DOCUMENTS', 'CONTRACT', 'APPOINTMENT', 'DECISION'] as const).map((key, i) => ({
    key,
    status: i < cur ? 'done' : i === cur ? 'current' : 'upcoming',
    enteredAt: i <= cur ? D(`09-${10 + i}`) : null,
    leftAt: i < cur ? D(`09-${11 + i}`) : null,
    expectedFrom: null,
    expectedTo: null,
  }));
};

const input = (status: CaseStatus, over: Partial<OverviewInput> = {}): OverviewInput => ({
  caseId: 'c1',
  number: 'TV-2026-0001',
  status,
  visaType: 'WORK',
  steps: steps(status),
  closedAt: null,
  decisionAt: null,
  requirements: [],
  embassyPreview: null,
  processing: { stage: null, at: null },
  ...over,
});

describe('docProgress: requirement status and counts', () => {
  it('derives one status per requirement from its files', () => {
    expect(requirementStatus([])).toBe('MISSING');
    expect(requirementStatus([{ status: 'REJECTED' }, { status: 'ACCEPTED' }])).toBe('ACCEPTED');
    expect(requirementStatus([{ status: 'REJECTED' }, { status: 'PENDING' }])).toBe('PENDING');
    expect(requirementStatus([{ status: 'REJECTED' }])).toBe('REJECTED');
  });

  it('counts per status and the required / accepted pair', () => {
    const c = countItems([
      { status: 'MISSING', required: true },
      { status: 'PENDING', required: true },
      { status: 'ACCEPTED', required: true },
      { status: 'ACCEPTED', required: false },
      { status: 'REJECTED', required: true },
    ]);
    expect(c).toEqual({ total: 5, missing: 1, pending: 1, accepted: 2, rejected: 1, required: 4, requiredAccepted: 1 });
    expect(stageShare([{ status: 'ACCEPTED', required: true }, { status: 'MISSING', required: true }, { status: 'ACCEPTED', required: false }])).toBe(0.5);
    expect(stageShare([])).toBe(0);
  });
});

describe('docProgress: overview', () => {
  it('builds steps, documents per stage and a percentage for an early case', () => {
    const o = buildOverview(
      input('DOCUMENTS_PENDING', {
        requirements: [req('passport', 'INITIAL', ['ACCEPTED'], { uploadable: true }), req('photo', 'INITIAL', [], { uploadable: true }), req('cv', 'INITIAL', ['REJECTED'], { uploadable: true })],
        embassyPreview: [{ key: 'VIDEX', title: t('videx'), required: true }],
      }),
    );
    expect(o.steps.map((s) => [s.key, s.state])).toEqual([
      ['documents', 'current'],
      ['contract', 'upcoming'],
      ['payment', 'upcoming'],
      ['embassyDocs', 'upcoming'],
      ['mainContract', 'upcoming'],
      ['appointment', 'upcoming'],
      ['decision', 'upcoming'],
      ['result', 'upcoming'],
    ]);
    expect(o.documents.map((d) => [d.stage, d.preview, d.uploadOpen])).toEqual([
      ['INITIAL', false, true],
      ['EMBASSY', true, false],
    ]);
    expect(o.documents[0].counts).toMatchObject({ total: 3, missing: 1, accepted: 1, rejected: 1 });
    expect(o.documents[0].items[0]).toMatchObject({ id: 'passport', status: 'ACCEPTED', uploadedAt: D('10-01') });
    expect(o.documents[1].items[0]).toMatchObject({ id: null, key: 'VIDEX', status: 'MISSING', uploadable: false });
    // (0.1 + 0.5 * (1 + 0 + 0.2) / 3) / 8 → 4 %
    expect(o.percent).toBe(4);
    expect(o.processing).toBeNull();
    expect(o.embassyCollection).toBeNull();
  });

  it('shows the embassy collection card while the client waits for the contract (information only before the embassy step)', () => {
    const preview = [{ key: 'VIDEX', title: t('videx'), required: true }, { key: 'ACCOMMODATION', title: t('flat'), required: false }];
    const initial = [req('passport', 'INITIAL', ['ACCEPTED'])];
    for (const status of ['CONTRACT_SENT', 'CONTRACT_SIGNED'] as const) {
      const o = buildOverview(input(status, { requirements: initial, embassyPreview: preview }));
      expect(o.embassyCollection).toMatchObject({ uploadOpen: false, preview: true, counts: { total: 2, missing: 2, required: 1 } });
    }
    // Review with all required initial documents accepted: the contract is next.
    expect(buildOverview(input('DOCUMENTS_REVIEW', { requirements: initial, embassyPreview: preview })).embassyCollection).not.toBeNull();
    // Still in review with one pending: not yet.
    expect(buildOverview(input('DOCUMENTS_REVIEW', { requirements: [...initial, req('cv', 'INITIAL', ['PENDING'])], embassyPreview: preview })).embassyCollection).toBeNull();
    // The embassy step itself has its own upload list (no "collecting" card).
    expect(buildOverview(input('EMBASSY_DOCUMENTS', { requirements: [...initial, req('videx', 'EMBASSY', [], { uploadable: true })] })).embassyCollection).toBeNull();
    // Existing EMBASSY rows (a case sent back) are used instead of the preview; a rejected one may be replaced.
    const back = buildOverview(input('CONTRACT_SIGNED', { requirements: [...initial, req('videx', 'EMBASSY', ['REJECTED'], { uploadable: true })], embassyPreview: preview }));
    expect(back.embassyCollection).toMatchObject({ uploadOpen: true, preview: false, counts: { total: 1, rejected: 1 } });
    expect(waitingForContract('DOCUMENTS_PENDING', [{ status: 'ACCEPTED', required: true }])).toBe(false);
  });

  it('percentages grow along the way and end at 100', () => {
    const p = (s: CaseStatus) => buildOverview(input(s)).percent!;
    const order: CaseStatus[] = ['DOCUMENTS_PENDING', 'DOCUMENTS_REVIEW', 'CONTRACT_SENT', 'CONTRACT_SIGNED', 'EMBASSY_DOCUMENTS', 'EMBASSY_REVIEW', 'APPOINTMENT_SCHEDULED', 'DECISION_PENDING'];
    const values = order.map(p);
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThan(values[i - 1]);
    expect(values.at(-1)).toBeLessThan(100);
    const approved = buildOverview(input('APPROVED', { decisionAt: D('11-01') }));
    expect(approved.percent).toBe(100);
    expect(approved.steps.at(-1)).toMatchObject({ key: 'result', state: 'done', enteredAt: D('11-01') });
    expect(buildOverview(input('CANCELLED')).percent).toBeNull();
  });
});

describe('docProgress: a step is green only when really done', () => {
  const none = { contractApproved: false, paid: false, embassyAccepted: false, mainContractSent: false };
  const done = (st: Record<string, string>) => Object.entries(st).filter(([, v]) => v === 'done').map(([k]) => k);
  const current = (st: Record<string, string>) => Object.entries(st).filter(([, v]) => v === 'current').map(([k]) => k);

  it('the Əmək müqaviləsi turns green only once approved (signed by the client is not enough)', () => {
    expect(current(stepStates('CONTRACT_SENT', none))).toEqual(['contract']);
    expect(done(stepStates('CONTRACT_SIGNED', none))).toEqual(['documents']);
    expect(current(stepStates('CONTRACT_SIGNED', none))).toEqual(['contract']);
    const approved = stepStates('CONTRACT_SIGNED', { ...none, contractApproved: true });
    expect(done(approved)).toEqual(['documents', 'contract']);
    expect(current(approved)).toEqual(['payment']);
  });

  it('payment → embassy documents → main contract (sent from Fertig) → appointment', () => {
    const embassy = stepStates('EMBASSY_DOCUMENTS', { ...none, contractApproved: true, paid: true });
    expect(done(embassy)).toEqual(['documents', 'contract', 'payment']);
    expect(current(embassy)).toEqual(['embassyDocs']);
    // Unlocked without a payment (ADMIN force): the payment is not green.
    expect(stepStates('EMBASSY_DOCUMENTS', { ...none, contractApproved: true }).payment).toBe('upcoming');
    const review = stepStates('EMBASSY_REVIEW', { ...none, contractApproved: true, paid: true });
    expect(current(review)).toEqual(['embassyDocs']);
    const accepted = stepStates('EMBASSY_REVIEW', { ...none, contractApproved: true, paid: true, embassyAccepted: true });
    expect(done(accepted)).toEqual(['documents', 'contract', 'payment', 'embassyDocs']);
    expect(current(accepted)).toEqual(['mainContract']);
    const sent = stepStates('EMBASSY_REVIEW', { contractApproved: true, paid: true, embassyAccepted: true, mainContractSent: true });
    expect(sent.mainContract).toBe('done');
    expect(sent.appointment).toBe('upcoming');
    const appt = stepStates('APPOINTMENT_SCHEDULED', none); // older case: past the facts → done
    expect(done(appt)).toEqual(['documents', 'contract', 'payment', 'embassyDocs', 'mainContract']);
    expect(current(appt)).toEqual(['appointment']);
    expect(Object.values(stepStates('APPROVED', none)).every((v) => v === 'done')).toBe(true);
    expect(stepStates('CANCELLED', { ...none, contractApproved: true }).contract).toBe('done');
    expect(stepStates('CANCELLED', { ...none, contractApproved: true }).payment).toBe('upcoming');
  });

  it('the overview uses the facts (main contract date = first send)', () => {
    const o = buildOverview(input('EMBASSY_REVIEW', { requirements: [req('videx', 'EMBASSY', ['ACCEPTED'])], contractApproved: true, paid: true, mainContractSentAt: D('10-05') }));
    expect(o.steps.find((s) => s.key === 'mainContract')).toMatchObject({ state: 'done', enteredAt: D('10-05') });
    expect(o.steps.find((s) => s.key === 'embassyDocs')?.state).toBe('done');
  });
});

describe('docProgress: team stage (informational)', () => {
  it('never sent to the client (owner: no internal Drive workflow in the cabinet); the mapping stays for staff', () => {
    const at = D('10-15');
    const o = buildOverview(input('EMBASSY_REVIEW', { processing: { stage: 'DONE', at } }));
    expect(o.processing).toBeNull();
    expect(processingViewOf('EMBASSY_REVIEW', 'DONE', at)).toEqual({
      stage: 'DONE',
      word: 'Fertig',
      label: processingLabel('DONE'),
      meaning: PROCESSING_COPY.DONE.meaning,
      explanation: PROCESSING_COPY.DONE.explanation,
      tone: 'success',
      at,
    });
    expect(processingLabel('DONE')).toEqual({ az: 'Fertig — hazırdır', de: 'Fertig', en: 'Fertig — ready', ru: 'Fertig — готово' });
    expect(processingLabel('WRITTEN').az).toBe('Schon geschrieben — artıq yazılıb');
    expect(processingLabel('REFUSED').az).toBe('Ablehnung — imtina');
  });

  it('a refused case shows Ablehnung, an approved one never does, unknown values are dropped', () => {
    expect(visibleProcessingStage('REJECTED', null)).toBe('REFUSED');
    expect(visibleProcessingStage('APPROVED', 'REFUSED')).toBeNull();
    expect(visibleProcessingStage('DECISION_PENDING', 'REFUSED')).toBe('REFUSED');
    expect(visibleProcessingStage('DOCUMENTS_REVIEW', 'WRITTEN')).toBe('WRITTEN');
    expect(visibleProcessingStage('DOCUMENTS_REVIEW', 'toString')).toBeNull();
    expect(visibleProcessingStage('DOCUMENTS_REVIEW', null)).toBeNull();
  });
});
