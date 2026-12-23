import { embassyDocsLocked } from '@/lib/docReplace';
import { requirementState, type RequirementState } from '@/components/portal/requirementState';
import type { CaseStatus, DocStatus, DocStage, L10n } from '@/lib/types';

/**
 * Printable "Sənəd qovluğu": the document list of one case in the order the client sees it in the case view
 * (first-stage documents, then embassy documents once they are open), numbered for the separator sheets.
 * Only data the case view already has: nothing is added. Pure.
 */
export interface FolderRequirement {
  id: string;
  stage: DocStage;
  key?: string | null;
  title: L10n;
  description: L10n | null;
  required: boolean;
  sortOrder: number;
  documents: { status: DocStatus }[];
}

export interface FolderItem {
  /** 1-based number printed on the separator sheet. */
  n: number;
  id: string;
  title: L10n;
  description: L10n | null;
  required: boolean;
  stage: 'INITIAL' | 'EMBASSY';
  state: RequirementState;
  /** Accepted by the team (checked on the list); everything else is still pending. */
  accepted: boolean;
}

const STAGE_RANK = { INITIAL: 0, EMBASSY: 1 } as const;

export const folderItems = (requirements: readonly FolderRequirement[], status: CaseStatus): FolderItem[] => {
  const showEmbassy = !embassyDocsLocked(status);
  return requirements
    .filter((r): r is FolderRequirement & { stage: 'INITIAL' | 'EMBASSY' } => r.stage === 'INITIAL' || (r.stage === 'EMBASSY' && showEmbassy))
    .map((r, i) => ({ r, i }))
    .sort((a, b) => STAGE_RANK[a.r.stage] - STAGE_RANK[b.r.stage] || a.r.sortOrder - b.r.sortOrder || a.i - b.i)
    .map(({ r }, idx) => {
      const state = requirementState(r.documents);
      return { n: idx + 1, id: r.id, title: r.title, description: r.description, required: r.required, stage: r.stage, state, accepted: state === 'accepted' };
    });
};
