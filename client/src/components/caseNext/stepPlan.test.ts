import { describe, expect, it } from 'vitest';
import type { NextAction } from './api';
import { planActions, turnOf } from './stepPlan';

const contract: NextAction = { id: 'OPEN_CONTRACT', kind: 'scroll', target: 'case-contract' };
const pay: NextAction = { id: 'RECORD_PAYMENT', kind: 'transition', confirm: true, request: { method: 'POST', path: '/x', body: {} } };
const remind: NextAction = { id: 'REMIND_DOCS', kind: 'request', request: { method: 'POST', path: '/x', body: {} }, items: [] };
const write: NextAction = { id: 'SEND_MESSAGE', kind: 'message', request: { method: 'POST', path: '/x', body: {} }, draft: '', locale: 'az' };

describe('next step plan', () => {
  it('names whose turn it is', () => {
    expect(['MISSING_DOCS', 'AWAIT_CLIENT_SIGN', 'AWAIT_PAYMENT'].map(turnOf)).toEqual(['CLIENT', 'CLIENT', 'CLIENT']);
    expect(turnOf('AWAIT_DECISION')).toBe('EMBASSY');
    expect(['DOCS_TO_REVIEW', 'TRIAD_SIGN_AFTER_CLIENT', 'UNLOCK_EMBASSY_DOCS', 'SOMETHING_NEW'].map(turnOf)).toEqual(['STAFF', 'STAFF', 'STAFF', 'STAFF']);
  });

  it('keeps the first server action as the one primary button and every other one as secondary', () => {
    expect(planActions({ code: 'MISSING_DOCS', actions: [remind, write] })).toEqual({ primary: remind, secondary: [write] });
    expect(planActions({ code: 'AWAIT_PAYMENT', actions: [pay] })).toEqual({ primary: pay, secondary: [] });
    expect(planActions({ code: 'TRIAD_SIGN_AFTER_CLIENT', actions: [contract] })).toEqual({ primary: contract, secondary: [] });
  });

  it('waiting for the client: writing to them comes first, nothing gets lost', () => {
    const p = planActions({ code: 'AWAIT_CLIENT_SIGN', actions: [contract] });
    expect(p.primary).toMatchObject({ kind: 'scroll', target: 'case-messages' });
    expect(p.secondary).toEqual([contract]);
    expect(planActions({ code: 'AWAIT_CLIENT', actions: [] }).primary).toMatchObject({ id: 'OPEN_MESSAGES' });
  });
});
