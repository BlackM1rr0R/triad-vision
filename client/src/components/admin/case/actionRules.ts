import type { CaseDetail, CaseStatus } from '@/lib/types';

/** Staff actions of the case page's «Status əməliyyatları» panel (ActionPanel), per case status. */
export type ActionKey = 'SEND_CONTRACT' | 'REQUEST_CHANGES' | 'CONFIRM_CONTRACT' | 'REJECT_SIGNATURE' | 'SCHEDULE' | 'CANCEL_APPOINTMENT' | 'MARK_LODGED' | 'DECIDE' | 'REOPEN';

export const AVAILABLE: Record<CaseStatus, ActionKey[]> = {
  DOCUMENTS_PENDING: [],
  DOCUMENTS_REVIEW: ['SEND_CONTRACT', 'REQUEST_CHANGES'],
  CONTRACT_SENT: [],
  CONTRACT_SIGNED: ['CONFIRM_CONTRACT', 'REJECT_SIGNATURE'],
  EMBASSY_DOCUMENTS: [],
  EMBASSY_REVIEW: ['SCHEDULE', 'REQUEST_CHANGES'],
  APPOINTMENT_SCHEDULED: ['MARK_LODGED', 'SCHEDULE', 'CANCEL_APPOINTMENT'],
  DECISION_PENDING: ['DECIDE'],
  APPROVED: [],
  REJECTED: ['REOPEN'],
  CANCELLED: ['REOPEN'],
};

/**
 * Actions of the case right now. Case contracts V2: Triad Vision's signature already approved the Əmək müqaviləsi, so
 * CONTRACT_SIGNED has no old "check / reject the signature" step (the client pays next); a returned / expired contract
 * in CONTRACT_SENT can be sent again.
 */
export const actionsFor = (c: Pick<CaseDetail, 'status' | 'contractV2' | 'contractResend'>): ActionKey[] => {
  if (c.status === 'CONTRACT_SIGNED' && c.contractV2) return [];
  if (c.status === 'CONTRACT_SENT' && c.contractResend) return ['SEND_CONTRACT'];
  return AVAILABLE[c.status];
};

/** Situation text key: the V2 / resend variants of the contract statuses. */
export const situationKey = (c: Pick<CaseDetail, 'status' | 'contractV2' | 'contractResend'>) =>
  c.status === 'CONTRACT_SIGNED' && c.contractV2 ? 'CONTRACT_SIGNED_V2' : c.status === 'CONTRACT_SENT' && c.contractResend ? 'CONTRACT_RESEND' : c.status;

