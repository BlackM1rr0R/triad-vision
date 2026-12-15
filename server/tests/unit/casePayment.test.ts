import { describe, expect, it } from 'vitest';
import type { CaseStatus } from '@prisma/client';
import { mainContractBlockOf, paymentDue, planInstallments, type CasePayment } from '../../src/lib/casePayment/index.js';
import { computeBall } from '../../src/lib/clientProcess/ballInCourt.js';
import { DEFAULT_ETA } from '../../src/lib/clientProcess/settings.js';
import { computeSteps, TYPICAL_DAYS, type CaseFacts } from '../../src/lib/caseNext/nextStep.js';
import { DEFAULT_CHECKLISTS } from '../../src/lib/ai/features/caseAi/config.js';
import { buildStatusLine, type StatusFacts } from '../../src/lib/account/statusLine.js';
import { collectActions, type NextStepFacts } from '../../src/lib/account/nextStep.js';

/** Payment step after the Əmək müqaviləsi (CONTRACT_SIGNED, single-contract flow): the client pays in the office first. */

const NOW = new Date('2026-11-22T09:00:00Z');
const DAY = 86_400_000;
const pay = (over: Partial<CasePayment> = {}): CasePayment => ({ paid: false, paidAt: null, openCents: 0, currency: 'EUR', invoiceNumber: null, visit: null, waived: false, ...over });

describe('paymentDue (pure)', () => {
  const base = { status: 'CONTRACT_SIGNED' as CaseStatus, contractTurn: 'STAFF' as const, work: 'NOT_SENT' as const, paid: false };
  it('due only after the Əmək müqaviləsi, with nothing sent after it, while unpaid', () => {
    expect(paymentDue(base)).toBe(true);
    expect(paymentDue({ ...base, paid: true })).toBe(false);
    expect(paymentDue({ ...base, paid: null })).toBe(false); // unknown (facts without payment)
    expect(paymentDue({ ...base, work: 'CLIENT_TO_SIGN' })).toBe(false); // old cases that already have an İş müqaviləsi
    expect(paymentDue({ ...base, work: 'SIGNED' })).toBe(false);
    expect(paymentDue({ ...base, contractTurn: 'CLIENT' })).toBe(false);
    expect(paymentDue({ ...base, status: 'CONTRACT_SENT' })).toBe(false);
    expect(paymentDue({ ...base, status: 'EMBASSY_DOCUMENTS' })).toBe(false);
  });
});

describe('payment plan → instalments (pure)', () => {
  it('all now / half now + half after the visa / all after the visa', () => {
    expect(planInstallments(200_000, 'NOW', '2026-12-03')).toEqual([{ label: 'Ödəniş (indi)', trigger: 'DATE', dueDate: '2026-12-03', amountCents: 200_000, payNow: true }]);
    const half = planInstallments(200_001, 'HALF', '2026-12-03');
    expect(half.map((i) => [i.trigger, i.amountCents, i.payNow])).toEqual([['DATE', 100_001, true], ['CASE_STATUS:APPROVED', 100_000, false]]);
    expect(planInstallments(200_000, 'AFTER_VISA', '2026-12-03')).toEqual([{ label: 'Ödəniş (vizadan sonra)', trigger: 'CASE_STATUS:APPROVED', dueDate: null, amountCents: 200_000, payNow: false }]);
  });
});

describe('main contract gate (pure)', () => {
  it('refused unpaid or before every embassy document is accepted; later stages pass', () => {
    expect(mainContractBlockOf({ status: 'CONTRACT_SIGNED', paid: false, embassyAccepted: false })).toBe('PAYMENT');
    expect(mainContractBlockOf({ status: 'CONTRACT_SIGNED', paid: true, embassyAccepted: true })).toBe('EMBASSY_DOCS');
    expect(mainContractBlockOf({ status: 'EMBASSY_DOCUMENTS', paid: true, embassyAccepted: false })).toBe('EMBASSY_DOCS');
    expect(mainContractBlockOf({ status: 'EMBASSY_REVIEW', paid: false, embassyAccepted: true })).toBe('PAYMENT');
    expect(mainContractBlockOf({ status: 'EMBASSY_REVIEW', paid: true, embassyAccepted: false })).toBe('EMBASSY_DOCS');
    expect(mainContractBlockOf({ status: 'EMBASSY_REVIEW', paid: true, embassyAccepted: true })).toBeNull();
    expect(mainContractBlockOf({ status: 'APPOINTMENT_SCHEDULED', paid: false, embassyAccepted: false })).toBeNull();
  });
});

describe('ball in court: the client pays first', () => {
  const settings = { eta: DEFAULT_ETA, useCategoryProcessing: true };
  const f = (over: Record<string, unknown> = {}) => ({
    id: 'c1',
    status: 'CONTRACT_SIGNED' as CaseStatus,
    createdAt: new Date(NOW.getTime() - 10 * DAY),
    appointmentAt: null,
    processing: { min: null, max: null },
    contract: { signedAt: NOW, signatureRequestId: 'r1' },
    contractTurn: 'STAFF' as const,
    workContract: 'NOT_SENT' as const,
    uploadReqs: [],
    pendingDocs: 0,
    tasks: [],
    pendingSignatures: 0,
    lastClientMsg: null,
    lastStaffMsg: null,
    statusEvents: [],
    ...over,
  });
  it('unpaid → CLIENT / PAY_OFFICE (no team item); paid → the team prepares the German documents', () => {
    const due = computeBall(f({ paymentDue: true }), settings, NOW);
    expect(due).toMatchObject({ side: 'CLIENT', reason: 'PAY_OFFICE' });
    expect(due.items.some((i) => i.side === 'TEAM')).toBe(false);
    expect(computeBall(f({ paymentDue: false }), settings, NOW)).toMatchObject({ side: 'TEAM', reason: 'SEND_WORK_CONTRACT' });
    expect(computeBall(f(), settings, NOW)).toMatchObject({ side: 'TEAM', reason: 'SEND_WORK_CONTRACT' });
  });

  it('embassy documents first: the team sends the main contract only after reviewing them; once sent, the old reasons', () => {
    const review = computeBall(f({ status: 'EMBASSY_REVIEW', contractTurn: null, workContract: null, mainContractSent: false }), settings, NOW);
    expect(review).toMatchObject({ side: 'TEAM', reason: 'SEND_MAIN_CONTRACT' });
    const reviewing = computeBall(f({ status: 'EMBASSY_REVIEW', contractTurn: null, workContract: null, mainContractSent: false, pendingDocs: 2 }), settings, NOW);
    expect(reviewing.items.map((i) => i.reason)).toEqual(['REVIEW_DOCS']);
    const uploading = computeBall(f({ status: 'EMBASSY_DOCUMENTS', contractTurn: null, workContract: null, mainContractSent: false, uploadReqs: [{ docs: [] }] }), settings, NOW);
    expect(uploading).toMatchObject({ side: 'CLIENT', reason: 'UPLOAD_DOCS' });
    expect(uploading.items.some((i) => i.reason === 'SEND_MAIN_CONTRACT')).toBe(false);
    expect(computeBall(f({ status: 'EMBASSY_REVIEW', contractTurn: null, workContract: null, mainContractSent: true }), settings, NOW)).toMatchObject({ side: 'TEAM', reason: 'BOOK_APPOINTMENT' }); // e.g. after "Görüşü ləğv et": no new review
  });
});

describe('staff next step', () => {
  const facts = (over: Partial<CaseFacts> = {}): CaseFacts => ({
    id: 'case1',
    number: 'TV-2026-0001',
    status: 'CONTRACT_SIGNED',
    visaType: 'WORK',
    createdAt: new Date(NOW.getTime() - 40 * DAY),
    statusSince: NOW,
    daysInStatus: 0,
    typicalDays: TYPICAL_DAYS.CONTRACT_SIGNED,
    assignedStaffId: 'staff1',
    client: { id: 'client1', firstName: 'Elvin', lastName: 'Mammadov', locale: 'az' },
    passportExpiry: new Date(NOW.getTime() + 1000 * DAY),
    plannedEntry: new Date(NOW.getTime() + 60 * DAY),
    appointmentAt: null,
    appointmentPlace: null,
    contract: { sentAt: new Date(NOW.getTime() - 4 * DAY), signedAt: NOW },
    contractTurn: 'STAFF',
    contractV2: true,
    workContract: 'NOT_SENT',
    requirements: [],
    lastClientActivityAt: NOW,
    lastClientMessageAt: null,
    lastStaffMessageAt: null,
    openTasks: 0,
    overdueTasks: 0,
    packageBuiltAt: null,
    translationOrdered: false,
    translationPresent: false,
    checklist: DEFAULT_CHECKLISTS.WORK,
    purged: false,
    ...over,
  });
  const top = (f: CaseFacts) => computeSteps(f, { now: NOW })[0];

  it('unpaid: "waiting for the client\'s payment" with "Ödəniş alındı" (and the booked office visit)', () => {
    const visit = { id: 'b1', startsAt: new Date(NOW.getTime() + 2 * DAY), endsAt: new Date(NOW.getTime() + 2 * DAY + 1800_000), location: 'Bakı', confirmed: true };
    const step = top(facts({ payment: pay({ visit, openCents: 150_000 }) }));
    expect(step).toMatchObject({ code: 'AWAIT_PAYMENT', params: { visit: visit.startsAt.toISOString(), amount: 1500, currency: 'EUR' } });
    expect(step.actions.map((a) => a.id)).toEqual(['RECORD_PAYMENT']); // the client UI opens the amount / plan dialog
    expect(step.actions[0]).toMatchObject({ kind: 'transition', confirm: true, request: { method: 'POST', path: '/admin/cases/case1/payment' } });
    expect(computeSteps(facts({ payment: pay() }), { now: NOW }).map((s) => s.code)).not.toContain('UNLOCK_EMBASSY_DOCS');
  });

  it('a booked payment visit not confirmed yet: "Təsdiqlə" / "Başqa vaxt təklif et" (and "Ödəniş alındı")', () => {
    const visit = { id: 'b1', startsAt: new Date(NOW.getTime() + 2 * DAY), endsAt: new Date(NOW.getTime() + 2 * DAY + 1800_000), location: 'Bakı', confirmed: false };
    const step = top(facts({ payment: pay({ visit }) }));
    expect(step).toMatchObject({ code: 'CONFIRM_PAYMENT_VISIT', params: { visit: visit.startsAt.toISOString(), place: 'Bakı' } });
    expect(step.actions.map((a) => a.id)).toEqual(['CONFIRM_PAYMENT_VISIT', 'PROPOSE_PAYMENT_VISIT', 'RECORD_PAYMENT']);
    expect(step.actions[0]).toMatchObject({ request: { path: '/admin/cases/case1/payment-visit/confirm' } });
    expect(step.actions[1]).toMatchObject({ request: { path: '/admin/cases/case1/payment-visit/propose' } });
    expect(computeSteps(facts({ payment: pay({ visit }) }), { now: NOW }).map((s) => s.code)).not.toContain('AWAIT_PAYMENT');
  });

  it('paid (or no payment info) → explicit unlock "Davam et — səfirlik sənədlərini aç" (recording the payment moves nothing)', () => {
    for (const payment of [pay({ paid: true, paidAt: NOW }), null, undefined]) {
      const step = top(facts({ payment }));
      expect(step.code).toBe('UNLOCK_EMBASSY_DOCS');
      expect(step.actions).toEqual([{ id: 'GO_EMBASSY_DOCS', kind: 'transition', confirm: true, request: { method: 'POST', path: '/admin/cases/case1/embassy-unlock', body: {} } }]);
    }
  });
});

describe('client cabinet', () => {
  const sf = (over: Partial<StatusFacts> = {}): StatusFacts => ({ now: NOW, primary: { id: 'c1', status: 'CONTRACT_SIGNED', appointmentAt: null }, actions: [], pendingDocs: 0, hasEmployer: false, contractTurn: 'STAFF', ...over });
  it('status line: payment due → required "PAY"; paid → "PAID_PREP"; nothing known → WORK_PREP', () => {
    const act = { kind: 'PAY_CASE' as const, to: '/account/cases/c1#payment', dueAt: null, overdue: false, count: 1, detail: null };
    expect(buildStatusLine(sf({ payment: 'DUE', actions: [act] }))).toMatchObject({ stage: 'PAY', required: true, to: '/account/cases/c1#payment' });
    expect(buildStatusLine(sf({ payment: 'PAID' }))).toMatchObject({ stage: 'PAID_PREP', required: false });
    expect(buildStatusLine(sf())).toMatchObject({ stage: 'WORK_PREP', required: false });
  });

  it('next-step card: a PAY_OFFICE ball item becomes the PAY_CASE action pointing to the payment card', () => {
    const facts = {
      now: NOW,
      pendingLegal: 0,
      hasCases: true,
      hasApproved: false,
      primary: { id: 'c1', status: 'CONTRACT_SIGNED' as CaseStatus, appointmentAt: null, appointmentPlace: null },
      ball: { side: 'CLIENT' as const, items: [{ side: 'CLIENT' as const, reason: 'PAY_OFFICE' as const, count: 1, dueAt: null, overdue: false }], eta: null },
      firstMissingDoc: null,
      firstRejectedDoc: null,
      confirmation: null,
      forms: [],
      signatures: [],
      tasks: [],
      checkIns: [],
      arrival: null,
      arrived: false,
      onboarding: null,
      residence: null,
      passportExpiry: null,
      profilePercent: 100,
    } satisfies NextStepFacts;
    expect(collectActions(facts)[0]).toMatchObject({ kind: 'PAY_CASE', to: '/account/cases/c1#payment' });
  });
});
