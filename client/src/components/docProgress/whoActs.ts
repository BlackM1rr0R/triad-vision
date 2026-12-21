import type { StatusLineData } from '@/components/portal/usePortalNav';

/** Who has to act now on the current stage. `also`: the stage is not the client's, but another task of theirs is open. */
export interface StageActor {
  who: 'client' | 'team' | 'embassy';
  also: boolean;
}

/**
 * Stages of the cabinet's status line (server lib/account/statusLine.ts) in which our team works. Listed one by one: a
 * stage this client does not know (newer server) gets no hint instead of a guess.
 */
const TEAM_STAGES = ['DOCS_REVIEW', 'JOB_SEARCH', 'CONTRACT_PREP', 'LABOUR_TRIAD', 'PAID_PREP', 'WORK_PREP', 'WORK_REVIEW', 'EMBASSY_REVIEW', 'NEW_APPOINTMENT'];

/**
 * Pure: who acts now, read off the status line itself, so the two can never contradict each other. null = nobody
 * (no case, closed case, unknown stage) — and also while the status line says "book the embassy appointment now"
 * (note MAIN_SENT): the timeline then repeats that sentence instead of naming a side.
 */
export const stageActor = (s: StatusLineData | null | undefined): StageActor | null => {
  if (!s || s.stage === 'NO_CASE') return null;
  if (s.required) return { who: 'client', also: false };
  if (s.note === 'MAIN_SENT') return null;
  if (s.stage === 'DECISION') return { who: 'embassy', also: !!s.action };
  if (TEAM_STAGES.includes(s.stage)) return { who: 'team', also: !!s.action };
  return null;
};
