import { describe, expect, it } from 'vitest';
import type { CaseStatus } from '@prisma/client';
import { buildStatusLine, type StatusFacts } from '../../src/lib/account/statusLine.js';
import type { NextAction, NextKind } from '../../src/lib/account/nextStep.js';

/** Plain status line of the client cabinet: the stage and whether / what the client has to do. */

const NOW = new Date('2026-11-22T09:00:00Z');
const action = (kind: NextKind, detail: NextAction['detail'] = null): NextAction => ({ kind, to: `/x/${kind}`, dueAt: null, overdue: false, count: 1, detail });
const facts = (status: CaseStatus | null, over: Partial<StatusFacts> = {}): StatusFacts => ({
  now: NOW,
  primary: status ? { id: 'c1', status, appointmentAt: null } : null,
  actions: [],
  pendingDocs: 0,
  hasEmployer: false,
  ...over,
});

describe('cabinet status line', () => {
  it('documents: upload / rejected / submit are required; review needs nothing', () => {
    expect(buildStatusLine(facts('DOCUMENTS_PENDING', { actions: [action('UPLOAD_DOCS', { az: 'Pasport' })] }))).toMatchObject({ stage: 'UPLOAD_DOCS', required: true, detail: { az: 'Pasport' } });
    expect(buildStatusLine(facts('DOCUMENTS_REVIEW', { actions: [action('FIX_DOCS', { az: 'Diplom' })] }))).toMatchObject({ stage: 'FIX_DOCS', required: true, detail: { az: 'Diplom' } });
    expect(buildStatusLine(facts('DOCUMENTS_PENDING', { actions: [action('SUBMIT_DOCS')] }))).toMatchObject({ stage: 'SUBMIT_DOCS', required: true });
    expect(buildStatusLine(facts('DOCUMENTS_REVIEW', { pendingDocs: 3 }))).toMatchObject({ stage: 'DOCS_REVIEW', required: false, action: null });
  });

  it('documents accepted → the Əmək müqaviləsi is prepared (with or without an employer); Bax opens the current step', () => {
    expect(buildStatusLine(facts('DOCUMENTS_REVIEW'))).toMatchObject({ stage: 'CONTRACT_PREP', required: false, to: expect.stringMatching(/#current-step$/) });
    expect(buildStatusLine(facts('DOCUMENTS_REVIEW', { hasEmployer: true }))).toMatchObject({ stage: 'CONTRACT_PREP', required: false });
  });

  it('contracts follow whose turn it is', () => {
    expect(buildStatusLine(facts('CONTRACT_SENT', { contractTurn: 'CLIENT', actions: [action('SIGN_CONTRACT')] }))).toMatchObject({ stage: 'SIGN_LABOUR', required: true, to: '/x/SIGN_CONTRACT' });
    expect(buildStatusLine(facts('CONTRACT_SENT', { contractTurn: 'TRIAD' }))).toMatchObject({ stage: 'LABOUR_TRIAD', required: false });
    expect(buildStatusLine(facts('CONTRACT_SIGNED', { contractTurn: 'CLIENT' }))).toMatchObject({ stage: 'SIGN_WORK', required: true });
    expect(buildStatusLine(facts('CONTRACT_SIGNED', { contractTurn: 'STAFF', workSigned: true }))).toMatchObject({ stage: 'WORK_REVIEW', required: false });
    expect(buildStatusLine(facts('CONTRACT_SIGNED', { contractTurn: 'STAFF' }))).toMatchObject({ stage: 'WORK_PREP', required: false });
  });

  it('embassy stages: the note says whether the main contract is still being prepared or the appointment may be booked', () => {
    expect(buildStatusLine(facts('EMBASSY_REVIEW', { mainContract: 'PENDING' }))).toMatchObject({ stage: 'EMBASSY_REVIEW', note: 'MAIN_PREP' });
    // Owner's order: "book the appointment now" only when the main contract was sent AND every embassy document is accepted.
    expect(buildStatusLine(facts('EMBASSY_DOCUMENTS', { mainContract: 'SENT', actions: [action('UPLOAD_DOCS')] }))).toMatchObject({ stage: 'EMBASSY_UPLOAD', required: true, note: null });
    expect(buildStatusLine(facts('EMBASSY_DOCUMENTS', { mainContract: 'PENDING', actions: [action('UPLOAD_DOCS')] })).note).toBeNull();
    expect(buildStatusLine(facts('EMBASSY_REVIEW', { mainContract: 'SENT' })).note).toBe('MAIN_SENT');
    expect(buildStatusLine(facts('EMBASSY_REVIEW', { mainContract: 'SENT', embassyAccepted: false })).note).toBeNull();
    expect(buildStatusLine(facts('EMBASSY_REVIEW')).note).toBeUndefined();
    expect(buildStatusLine(facts('APPOINTMENT_SCHEDULED', { mainContract: 'SENT' })).note).toBeUndefined();
  });

  it('after "Görüşü ləğv et": a new appointment is set by the team — no upload request, no "book it yourself" note', () => {
    const s = buildStatusLine(facts('EMBASSY_REVIEW', { mainContract: 'SENT', appointmentCancelled: true }));
    expect(s).toMatchObject({ stage: 'NEW_APPOINTMENT', required: false });
    expect(s.note).toBeUndefined();
    // A file still in review: the review stage as before.
    expect(buildStatusLine(facts('EMBASSY_REVIEW', { appointmentCancelled: true, pendingDocs: 1 })).stage).toBe('EMBASSY_REVIEW');
  });

  it('another open task is named when the stage itself needs nothing', () => {
    const s = buildStatusLine(facts('EMBASSY_REVIEW', { actions: [action('SIGN_DOCUMENTS', 'Vollmacht'), action('COMPLETE_PROFILE')] }));
    expect(s).toMatchObject({ stage: 'EMBASSY_REVIEW', required: false, action: { kind: 'SIGN_DOCUMENTS', detail: 'Vollmacht' }, to: '/x/SIGN_DOCUMENTS' });
    // nudges are never "required"
    expect(buildStatusLine(facts('DECISION_PENDING', { actions: [action('COMPLETE_PROFILE')] }))).toMatchObject({ stage: 'DECISION', action: null });
  });

  it('appointment ahead is required; past appointment / decision / final states need nothing', () => {
    const at = new Date(NOW.getTime() + 3 * 86_400_000);
    expect(buildStatusLine(facts('APPOINTMENT_SCHEDULED', { primary: { id: 'c1', status: 'APPOINTMENT_SCHEDULED', appointmentAt: at } }))).toMatchObject({ stage: 'APPOINTMENT', required: true, detail: at.toISOString() });
    expect(buildStatusLine(facts('APPOINTMENT_SCHEDULED', { primary: { id: 'c1', status: 'APPOINTMENT_SCHEDULED', appointmentAt: new Date(NOW.getTime() - 86_400_000) } }))).toMatchObject({ stage: 'DECISION', required: false });
    for (const st of ['APPROVED', 'REJECTED', 'CANCELLED'] as const) expect(buildStatusLine(facts(st)).stage).toBe(st);
    expect(buildStatusLine(facts(null))).toMatchObject({ stage: 'NO_CASE', to: '/jobs' });
  });
});
