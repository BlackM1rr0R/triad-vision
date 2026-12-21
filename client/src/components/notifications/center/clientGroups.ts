import type { NextAction, NextKind, NextStep } from '@/components/portal/usePortalNav';

/**
 * Notification groups of the client cabinet: "Sizdən cavab gözləyir" first, then today, this week and older.
 * What waits for an answer is never guessed from a text: a notification belongs there only while the matching open
 * action exists in the next-step data (GET /api/account/next-step), and only as many (the newest) as are open.
 */

/** Open action → the notification types that announce it (server: notify(..., type)). */
const ACTION_TYPES: Partial<Record<NextKind, readonly string[]>> = {
  FIX_DOCS: ['DOCUMENT_REJECTED', 'DOCS_CHANGES_REQUESTED', 'EMBASSY_CHANGES_REQUESTED'],
  UPLOAD_DOCS: ['MISSING_DOCUMENTS_REMINDER', 'EMBASSY_DOCS_REQUESTED', 'DOCUMENT_REQUESTED', 'DOCUMENT_UPLOAD_LINK'],
  SIGN_CONTRACT: ['CONTRACT_SENT', 'CONTRACT_RESIGN_REQUESTED', 'CONTRACT_SIGN_REMINDER', 'CASE_CONTRACT_RETURNED', 'SIGNATURE_REQUEST'],
  SIGN_DOCUMENTS: ['SIGNATURE_REQUEST'],
  ANSWER_MESSAGE: ['NEW_MESSAGE', 'STAFF_MESSAGE'],
  FILL_FORM: ['CASE_FORM_SENT', 'CASE_FORM_REOPENED', 'CASE_FORM_REMINDER'],
  CLIENT_TASK: ['CLIENT_TASK_NEW', 'CLIENT_TASK_DUE_SOON', 'CLIENT_TASK_DUE_TODAY', 'CLIENT_TASK_OVERDUE'],
  ANSWER_CHECKIN: ['CHECKIN'],
  BOOK_INTERVIEW: ['INTERVIEW_INVITED', 'INTERVIEW_INVITE_NUDGE'],
  PAY_INVOICE: ['CLIENT_INVOICE_SENT', 'CLIENT_INVOICE_REMINDER1', 'CLIENT_INVOICE_REMINDER2'],
  RENEW_RESIDENCE: ['RENEWAL_OPENED', 'PERMIT_EXPIRY'],
};

export type OpenAction = Pick<NextAction, 'kind' | 'count'>;

/** Every open action of the client (undefined while the next step is not loaded: only the time groups are shown). */
export const openActions = (next: Pick<NextStep, 'primary' | 'secondary' | 'more'> | undefined): OpenAction[] => (next ? [next.primary, ...next.secondary, ...(next.more ?? [])].filter((a) => !!a) : []);

const matches = (kind: NextKind, type: string) => !!ACTION_TYPES[kind]?.includes(type);

export type ClientGroupKey = 'action' | 'today' | 'week' | 'older';

/** Items newest first (as the feed sends them); empty groups are left out. The week starts on Monday (local time). */
export const groupForClient = <T extends { type: string; createdAt: string }>(items: T[], actions: OpenAction[], now = new Date()) => {
  const waiting = new Set<T>();
  for (const a of actions) {
    items
      .filter((n) => !waiting.has(n) && matches(a.kind, n.type))
      .slice(0, Math.max(1, a.count))
      .forEach((n) => waiting.add(n));
  }
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const monday = new Date(today);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const groups: Record<ClientGroupKey, T[]> = { action: [], today: [], week: [], older: [] };
  for (const n of items) {
    const at = new Date(n.createdAt);
    groups[waiting.has(n) ? 'action' : at >= today ? 'today' : at >= monday ? 'week' : 'older'].push(n);
  }
  return (['action', 'today', 'week', 'older'] as const).filter((k) => groups[k].length > 0).map((key) => ({ key, items: groups[key] }));
};
