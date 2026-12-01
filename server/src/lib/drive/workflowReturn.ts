import { prisma } from '../../db.js';
import { conflict, notFound } from '../http.js';
import { invalidateMyWork } from '../myWork.js';
import { stageLabel } from '../caseProcessing/texts.js';
import { setCasePartner } from '../clientFolders/partner.js';
import { syncCaseFolder } from './caseFolders.js';
import { collectSubtree } from './items.js';
import { freeNameIn } from './names.js';
import { WORKFLOW_STAGES, ensurePath, legacyRefusedFolderId, peekWorkflowFolders } from './workflowFolders.js';
import { caseFoldersInStage } from './workflowLinks.js';

/**
 * "Geri qaytar" (return): a case leaves the workflow (Schon geschrieben / In Bearbeitung / Fertig) and its workflow
 * documents go back to the client's own folder.
 *
 * "İş axınına kopyala" COPIES (lib/drive/copy.ts: new storage keys, structure kept below the case's folder, linked by
 * DriveNode.workflowCaseId), so the originals normally still sit in the client folder. Returning therefore
 *   - removes the workflow copies (recycle bin, restorable) that the client folder already has — same content hash, or
 *     (without a hash) the same path and name;
 *   - MOVES every file the client folder does not have (written in the workflow, edited there, original deleted) back
 *     into the client folder, to the same relative path (folders are reused or created), under a free name — nothing is
 *     ever lost; "Final" files are always moved, never removed;
 *   - sends the emptied case folders in the stage folders (and the legacy "Ablehnung" folder) to the recycle bin;
 *   - puts the client folder back where it belongs ("Anträge/<Visumart>/<Kategorie>" or "Partner/<name>"): it is only
 *     moved when staff had dragged it elsewhere (e.g. into a stage folder) — syncCaseFolder never touches its files;
 *   - clears Case.processingStage / assignee, keeps the history (CaseProcessingMove toStage RETURNED + case event).
 * - detaches a German partner FIRM (ReferralPartner.isReferrer=false) from the case (setCasePartner null: PARTNER_CHANGED
 *     history; the company changed its mind) so the folder returns to Anträge; referrers stay (their clients live in Anträge anyway);
 * The UI calls this "Anträge-yə qaytar" (Schon geschrieben / In Bearbeitung / Fertig); every return is audited (CASE_WORKFLOW_RETURNED).
 * Idempotent: a case that is not in the workflow (no stage, no folders) answers 409 NOT_IN_WORKFLOW.
 */

export interface ReturnResult {
  from: string | null;
  /** Workflow copies removed because the client folder has the file already. */
  removed: number;
  /** Files moved back into the client folder. */
  moved: number;
  /** A German partner firm was detached (the company changed its mind); referrers are never detached. */
  partnerDetached: { id: string; name: string } | null;
}

interface Row {
  id: string;
  kind: 'FILE' | 'FOLDER';
  parentId: string | null;
  name: string;
  contentHash: string | null;
  finalAt: Date | null;
}

const lower = (s: string) => s.toLocaleLowerCase('en');
const select = { name: true, contentHash: true, finalAt: true } as const;

/** Relative folder path (names) of every node below the roots; roots have an empty path and are listed in `roots`. */
const relPaths = (rows: Row[], rootIds: Set<string>) => {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const memo = new Map<string, string[]>();
  const pathOf = (id: string): string[] => {
    const hit = memo.get(id);
    if (hit) return hit;
    const r = byId.get(id)!;
    const p = !r.parentId || rootIds.has(r.parentId) || !byId.has(r.parentId) ? [] : [...pathOf(r.parentId), byId.get(r.parentId)!.name];
    memo.set(id, p);
    return p;
  };
  return pathOf;
};

export const returnCaseFromWorkflow = async (caseId: string, actor: { id: string } | null, opts: { note?: string | null } = {}): Promise<ReturnResult> => {
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { id: true, status: true, processingStage: true, processingAssigneeId: true, driveFolderId: true } });
  if (!c) throw notFound('CASE_NOT_FOUND');
  const clientFolder = c.driveFolderId ? await prisma.driveNode.findFirst({ where: { id: c.driveFolderId, deletedAt: null, kind: 'FOLDER' }, select: { id: true, name: true } }) : null;

  // The case's folders in every stage folder (and the legacy Ablehnung folder).
  const wf = await peekWorkflowFolders();
  const stageIds = wf ? WORKFLOW_STAGES.map((st) => wf.stages[st]) : [];
  const refusedId = await legacyRefusedFolderId();
  if (refusedId) stageIds.push(refusedId);
  // The client folder itself is never a workflow copy (it can sit in a stage when staff dragged it there; the name
  // fallback would match it) — it is put back in its place below instead.
  const tops = (await Promise.all(stageIds.map((id) => caseFoldersInStage(id, caseId, clientFolder?.name ?? null)))).flat().filter((t) => t.id !== clientFolder?.id);
  const topIds = new Set(tops.map((t) => t.id));
  if (!c.processingStage && !tops.length) throw conflict('NOT_IN_WORKFLOW');
  if (tops.length && !clientFolder) throw conflict('CLIENT_FOLDER_MISSING'); // nowhere to put the files back

  let removed = 0;
  let moved = 0;
  const at = new Date();
  if (tops.length && clientFolder) {
    const wfRows = (await collectSubtree([...topIds], select)) as unknown as Row[];
    const clientRows = (await collectSubtree([clientFolder.id], select)) as unknown as Row[];
    const wfPath = relPaths(wfRows, topIds);
    const clientPath = relPaths(clientRows, new Set([clientFolder.id]));
    const haveHash = new Set(clientRows.filter((r) => r.kind === 'FILE' && r.contentHash).map((r) => r.contentHash!));
    const haveName = new Set(clientRows.filter((r) => r.kind === 'FILE').map((r) => [...clientPath(r.id), lower(r.name)].map(lower).join('/')));

    const keep = new Set<string>(); // moved back: not removed below
    for (const f of wfRows) {
      if (f.kind !== 'FILE' || topIds.has(f.id)) continue;
      const rel = wfPath(f.id);
      const duplicate = f.contentHash ? haveHash.has(f.contentHash) : haveName.has([...rel, f.name].map(lower).join('/'));
      if (duplicate && !f.finalAt) continue; // the original is in place: this copy goes to the recycle bin with its folder
      const parentId = rel.length ? await ensurePath(clientFolder.id, rel, actor?.id ?? null) : clientFolder.id;
      const name = await freeNameIn(parentId, f.name, true);
      await prisma.driveNode.update({ where: { id: f.id }, data: { parentId, name, space: 'SHARED' } });
      keep.add(f.id);
      moved++;
      if (f.contentHash) haveHash.add(f.contentHash);
    }
    const drop = wfRows.filter((r) => !keep.has(r.id)).map((r) => r.id);
    removed = wfRows.filter((r) => r.kind === 'FILE' && !keep.has(r.id)).length;
    for (let i = 0; i < drop.length; i += 500) {
      await prisma.driveNode.updateMany({ where: { id: { in: drop.slice(i, i + 500) }, deletedAt: null }, data: { deletedAt: at, deletedById: actor?.id ?? null } });
    }
  }

  const from = c.processingStage;
  const note = opts.note?.trim() || null;
  await prisma.$transaction([
    prisma.caseProcessingMove.create({ data: { caseId, fromStage: from, toStage: 'RETURNED', actorId: actor?.id ?? null, assigneeId: null, note, createdAt: at } }),
    prisma.case.update({ where: { id: caseId }, data: { processingStage: null, processingStageAt: at, processingStageById: actor?.id ?? null, processingAssigneeId: null } }),
    prisma.caseEvent.create({
      data: {
        caseId,
        type: 'PROCESSING_STAGE',
        note: `${stageLabel(from)} → ${stageLabel('RETURNED')}${removed + moved ? ` (${removed} Kopie(n) entfernt, ${moved} Datei(en) zurück im Kundenordner)` : ''}${note ? `: ${note}` : ''}`.slice(0, 2000),
        actorId: actor?.id ?? null,
        visibleToClient: false,
      },
    }),
  ]);
  for (const id of [actor?.id, c.processingAssigneeId]) if (id) invalidateMyWork(id);
  invalidateMyWork();
  let partnerDetached: ReturnResult['partnerDetached'] = null;
  if (actor) {
    const withPartner = await prisma.case.findUnique({ where: { id: caseId }, select: { partner: { select: { id: true, name: true, isReferrer: true } } } });
    const firm = withPartner?.partner;
    if (firm && !firm.isReferrer) {
      try {
        await setCasePartner(caseId, null, actor.id, note ?? 'Anträge-yə qaytarıldı');
        partnerDetached = { id: firm.id, name: firm.name };
      } catch {
        /* the folder sync below still runs */
      }
    }
  }
  await syncCaseFolder(caseId).catch(() => undefined); // never throws; back to Anträge (or the referrer's folder)
  return { from, removed, moved, partnerDetached };
};
