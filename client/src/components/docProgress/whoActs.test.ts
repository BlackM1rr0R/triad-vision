import { describe, expect, it } from 'vitest';
import type { StatusLineData } from '@/components/portal/usePortalNav';
import { pagesStatusLine } from '@/i18n/pagesStatusLine';
import { stageActor } from './whoActs';

const line = (o: Partial<StatusLineData>): StatusLineData => ({ stage: 'DOCS_REVIEW', required: false, detail: null, to: null, action: null, ...o });

describe('who acts now (stage path)', () => {
  it('the client whenever the status line asks them for something', () => {
    for (const stage of ['UPLOAD_DOCS', 'EMBASSY_FIX', 'SIGN_LABOUR', 'PAY', 'APPOINTMENT']) {
      expect(stageActor(line({ stage, required: true }))).toEqual({ who: 'client', also: false });
    }
  });

  it('team and embassy stages, with a note when another task of the client is open', () => {
    expect(stageActor(line({ stage: 'EMBASSY_REVIEW', note: 'MAIN_PREP' }))).toEqual({ who: 'team', also: false });
    expect(stageActor(line({ stage: 'DECISION' }))).toEqual({ who: 'embassy', also: false });
    expect(stageActor(line({ stage: 'DOCS_REVIEW', action: { kind: 'FILL_FORM', detail: null, to: '/x' } }))).toEqual({ who: 'team', also: true });
  });

  it('never guesses: no status line, closed case, unknown stage, "book the appointment now"', () => {
    expect(stageActor(undefined)).toBeNull();
    for (const stage of ['NO_CASE', 'APPROVED', 'REJECTED', 'CANCELLED', 'SOMETHING_NEW']) expect(stageActor(line({ stage }))).toBeNull();
    expect(stageActor(line({ stage: 'EMBASSY_REVIEW', note: 'MAIN_SENT' }))).toBeNull();
  });

  it('covers every open stage of the status line copy', () => {
    const closed = ['NO_CASE', 'APPROVED', 'REJECTED', 'CANCELLED'];
    const client = ['FIX_DOCS', 'UPLOAD_DOCS', 'SUBMIT_DOCS', 'SIGN_LABOUR', 'PAY', 'SIGN_WORK', 'EMBASSY_UPLOAD', 'EMBASSY_FIX', 'EMBASSY_SUBMIT', 'APPOINTMENT'];
    for (const stage of Object.keys(pagesStatusLine.az.pstatus.stage).filter((k) => !k.endsWith('_detail') && !closed.includes(k))) {
      expect(stageActor(line({ stage, required: client.includes(stage) })), stage).not.toBeNull();
    }
  });
});
