import type { WorkItem, WorkKind } from './api';
import { AGENDA_KINDS, localDay, startOf } from './myDay';

/**
 * "Bu gün" as three columns: what is late, who waits for our answer, today's appointments. Same queue and buttons as
 * the full list (GET /api/admin/my-work); a row appears in one column only, everything else is counted in `rest`.
 */
export const TODAY_COLUMNS = ['overdue', 'waiting', 'agenda'] as const;
export type TodayColumn = (typeof TODAY_COLUMNS)[number];

/** A client, employer, partner or applicant waits for something from us. */
const WAITING_KINDS = new Set<WorkKind>([
  'client_message',
  'doc_review',
  'case_waiting',
  'embassy_review',
  'arrival_plan',
  'arrival_issue',
  'contract_triad',
  'contract_approve',
  'countersign',
  'sign_mine',
  'inquiry',
  'application',
  'candidate_request',
  'vacancy_request',
  'mail_unread',
  'mail_triage',
  'privacy',
]);

export const buildTodayColumns = (items: WorkItem[], now = Date.now()): Record<TodayColumn, WorkItem[]> & { rest: number } => {
  const today = localDay(now);
  const out: Record<TodayColumn, WorkItem[]> & { rest: number } = { overdue: [], waiting: [], agenda: [], rest: 0 };
  for (const i of items) {
    const at = AGENDA_KINDS.has(i.kind) ? startOf(i) : null;
    const day = at ? localDay(at) : null;
    if (day === today) out.agenda.push(i);
    else if (i.overdue || i.bucket === 'overdue' || (day && day < today)) out.overdue.push(i);
    else if (WAITING_KINDS.has(i.kind)) out.waiting.push(i);
    else out.rest++;
  }
  out.agenda.sort((a, b) => Date.parse(startOf(a)!) - Date.parse(startOf(b)!));
  return out;
};
