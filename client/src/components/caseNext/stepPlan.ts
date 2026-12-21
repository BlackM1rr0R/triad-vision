import type { NextAction, NextStep } from './api';

/**
 * Pure presentation rules of the "Növbəti addım" card (tests: stepPlan.test.ts): whose turn a step is, and which one
 * action becomes the card's single primary button. The steps and actions themselves come from the server
 * (lib/caseNext computeSteps); nothing here adds a workflow transition.
 */
export type StepTurn = 'STAFF' | 'CLIENT' | 'EMBASSY';

const CLIENT_CODES = new Set(['AWAIT_CLIENT', 'AWAIT_CLIENT_SIGN', 'AWAIT_WORK_SIGNATURE', 'AWAIT_CLIENT_SUBMIT', 'AWAIT_CLIENT_FIX', 'AWAIT_PAYMENT', 'CONTRACT_NOT_SIGNED', 'CLIENT_IDLE', 'MISSING_DOCS']);
const EMBASSY_CODES = new Set(['AWAIT_DECISION', 'DECISION_OVERDUE']);

export const turnOf = (code: string): StepTurn => (CLIENT_CODES.has(code) ? 'CLIENT' : EMBASSY_CODES.has(code) ? 'EMBASSY' : 'STAFF');

/** Only a jump to the messages of the case (the composer is there); used when the client is awaited without a ready action. */
const WRITE: NextAction = { id: 'OPEN_MESSAGES', kind: 'scroll', target: 'case-messages' };
/** Steps whose only server action opens a panel in which staff can do nothing until the client acts. */
const WRITE_FIRST = new Set(['AWAIT_CLIENT', 'AWAIT_CLIENT_SIGN', 'AWAIT_WORK_SIGNATURE']);

export const planActions = (step: Pick<NextStep, 'code' | 'actions'>): { primary: NextAction | null; secondary: NextAction[] } => {
  const list = WRITE_FIRST.has(step.code) && !step.actions.some((a) => a.id === WRITE.id) ? [WRITE, ...step.actions] : step.actions;
  return { primary: list[0] ?? null, secondary: list.slice(1) };
};
