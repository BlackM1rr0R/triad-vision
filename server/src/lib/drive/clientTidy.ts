import { prisma } from '../../db.js';
import { CONTRACT_FOLDER, CONTRACT_PAYMENT_FOLDER, LEGACY_FOLDERS } from './cases.js';
import { freeNameIn } from './names.js';
import { copyIntoStore, storagePath } from './storage.js';

/**
 * Lazy clean-up of ONE client folder (run when the folder syncs, lib/drive/caseFolders.syncCaseFolder):
 *  - old stage folders are merged into their successor ("Botschaftsunterlagen" → "Botschaft", "Unterschriebener Vertrag"
 *    → "Əmək müqaviləsi"; LEGACY_FOLDERS), so a client folder has ONE folder per purpose;
 *  - the signed Əmək müqaviləsi (client ↔ Triad Vision) and payment documents that ended up in "Arbeitsvertrag" move to
 *    "Əmək müqaviləsi" (payment documents: "Əmək müqaviləsi/Ödəniş"). "Arbeitsvertrag" is only for the German main
 *    contract that staff prepare and send.
 * Nothing is deleted except a legacy folder that is empty afterwards. Never throws (the caller logs).
 */

const lower = (s: string) => s.toLocaleLowerCase('en');

/** The folders in which the German main contract lives — a signed Əmək müqaviləsi does not belong there. */
export const MAIN_CONTRACT_FOLDERS = ['Arbeitsvertrag', 'Ausbildungsvertrag', 'Weiterbildungsvertrag'];
export const MAIN_CONTRACT_FOLDER_DEFAULT = 'Arbeitsvertrag';

/** Invoices / receipts of the case (file names). */
export const PAYMENT_NAME_RE = /(^|[\s_\-–.])(rechnung|invoice|quittung|zahlungsbeleg|beleg|receipt|qəbz|qebz|faktura|hesab[\s-]?faktura|ödəniş|odenis)([\s_\-–.\d]|$)/i;

/** Is this file a signed client contract / payment document that does not belong in "Arbeitsvertrag"? Pure (unit-tested). */
export const contractFolderFor = (f: { name: string; id: string; documentId: string | null }, known: { nodeIds: Set<string>; documentIds: Set<string> }): 'CONTRACT' | 'PAYMENT' | null => {
  if (known.nodeIds.has(f.id) || (f.documentId && known.documentIds.has(f.documentId)) || lower(f.name).startsWith(lower(CONTRACT_FOLDER))) return 'CONTRACT';
  if (PAYMENT_NAME_RE.test(f.name)) return 'PAYMENT';
  return null;
};

const liveFolderNamed = async (parentId: string, name: string) => {
  const rows = await prisma.driveNode.findMany({ where: { parentId, name, kind: 'FOLDER', deletedAt: null }, select: { id: true, name: true }, orderBy: { createdAt: 'asc' } });
  return rows.find((r) => lower(r.name) === lower(name)) ?? null;
};

const ensureFolder = async (parentId: string, name: string) =>
  (await liveFolderNamed(parentId, name))?.id ?? (await prisma.driveNode.create({ data: { space: 'SHARED', kind: 'FOLDER', name, parentId }, select: { id: true } })).id;

/** Moves every live child of `fromId` into `toId` (clashing names get " (2)"); the emptied folder is removed. */
export const mergeFolderInto = async (fromId: string, toId: string) => {
  if (fromId === toId) return 0;
  const children = await prisma.driveNode.findMany({ where: { parentId: fromId, deletedAt: null }, select: { id: true, name: true, kind: true } });
  let moved = 0;
  for (const ch of children) {
    // A sub-folder of the same name as one in the target merges recursively; everything else moves.
    if (ch.kind === 'FOLDER') {
      const same = await liveFolderNamed(toId, ch.name);
      if (same) {
        moved += await mergeFolderInto(ch.id, same.id);
        continue;
      }
    }
    const name = await freeNameIn(toId, ch.name, ch.kind === 'FILE');
    await prisma.driveNode.update({ where: { id: ch.id }, data: { parentId: toId, name } });
    moved++;
  }
  if ((await prisma.driveNode.count({ where: { parentId: fromId } })) === 0) await prisma.driveNode.delete({ where: { id: fromId } }).catch(() => undefined);
  else await prisma.driveNode.update({ where: { id: fromId }, data: { deletedAt: new Date() } }).catch(() => undefined);
  return moved;
};

export interface TidyResult {
  merged: number;
  moved: number;
}

export const tidyClientFolder = async (clientFolderId: string, caseId: string): Promise<TidyResult> => {
  const res: TidyResult = { merged: 0, moved: 0 };
  const subs = await prisma.driveNode.findMany({ where: { parentId: clientFolderId, kind: 'FOLDER', deletedAt: null }, select: { id: true, name: true } });
  // 1. Legacy folders → their successor.
  for (const sub of subs) {
    const target = Object.entries(LEGACY_FOLDERS).find(([from]) => lower(from) === lower(sub.name))?.[1];
    if (!target) continue;
    const to = await liveFolderNamed(clientFolderId, target);
    if (!to) {
      await prisma.driveNode.update({ where: { id: sub.id }, data: { name: target } }); // nothing to merge into: the old folder becomes it
      res.merged++;
    } else {
      await mergeFolderInto(sub.id, to.id);
      res.merged++;
    }
  }
  // 2. Signed Əmək müqaviləsi / payment documents inside the main-contract folders.
  const mainFolders = subs.filter((s) => MAIN_CONTRACT_FOLDERS.some((n) => lower(n) === lower(s.name)));
  if (mainFolders.length) {
    const requests = await prisma.signatureRequest.findMany({ where: { caseId, contractKind: { not: null } }, select: { finalDocumentId: true, driveNodeId: true } });
    const known = { nodeIds: new Set(requests.map((r) => r.driveNodeId).filter((x): x is string => !!x)), documentIds: new Set(requests.map((r) => r.finalDocumentId).filter((x): x is string => !!x)) };
    const files = await prisma.driveNode.findMany({ where: { parentId: { in: mainFolders.map((m) => m.id) }, kind: 'FILE', deletedAt: null }, select: { id: true, name: true, documentId: true } });
    for (const f of files) {
      const kind = contractFolderFor(f, known);
      if (!kind) continue;
      const contractId = await ensureFolder(clientFolderId, CONTRACT_FOLDER);
      const parentId = kind === 'PAYMENT' ? await ensureFolder(contractId, CONTRACT_PAYMENT_FOLDER) : contractId;
      await prisma.driveNode.update({ where: { id: f.id }, data: { parentId, name: await freeNameIn(parentId, f.name, true) } });
      res.moved++;
    }
  }
  return res;
};

/**
 * Files sent to the client from "Fertig" are also kept in the client's "Arbeitsvertrag" folder (main contract
 * documents) when they are not already somewhere in the client folder (same node, or a file with the same content
 * hash). Returns how many copies were made. Never throws.
 */
export const keepSentInMainContractFolder = async (clientFolderId: string | null, nodeIds: string[]): Promise<number> => {
  if (!clientFolderId || !nodeIds.length) return 0;
  try {
    const sources = await prisma.driveNode.findMany({ where: { id: { in: nodeIds }, kind: 'FILE', deletedAt: null, storageKey: { not: null } }, select: { id: true, name: true, storageKey: true, mimeType: true, size: true, contentHash: true, parentId: true } });
    if (!sources.length) return 0;
    // Everything already inside the client folder (a few levels deep).
    const inside = new Set<string>([clientFolderId]);
    const hashes = new Set<string>();
    let level = [clientFolderId];
    for (let depth = 0; depth < 5 && level.length; depth++) {
      const rows = await prisma.driveNode.findMany({ where: { parentId: { in: level }, deletedAt: null }, select: { id: true, kind: true, contentHash: true } });
      level = [];
      for (const r of rows) {
        if (r.kind === 'FOLDER') {
          inside.add(r.id);
          level.push(r.id);
        } else if (r.contentHash) hashes.add(r.contentHash);
      }
    }
    let made = 0;
    let target: string | null = null;
    for (const s of sources) {
      if ((s.parentId && inside.has(s.parentId)) || (s.contentHash && hashes.has(s.contentHash))) continue;
      target ??= await (async () => {
        const subs = await prisma.driveNode.findMany({ where: { parentId: clientFolderId, kind: 'FOLDER', deletedAt: null, name: { in: MAIN_CONTRACT_FOLDERS } }, select: { id: true, name: true } });
        for (const n of MAIN_CONTRACT_FOLDERS) {
          const hit = subs.find((x) => lower(x.name) === lower(n));
          if (hit) return hit.id;
        }
        return ensureFolder(clientFolderId, MAIN_CONTRACT_FOLDER_DEFAULT);
      })();
      const key = await copyIntoStore(storagePath(s.storageKey!));
      await prisma.driveNode.create({
        data: { space: 'SHARED', kind: 'FILE', name: await freeNameIn(target, s.name, true), parentId: target, storageKey: key, mimeType: s.mimeType, size: s.size, contentHash: s.contentHash },
      });
      made++;
    }
    return made;
  } catch (err) {
    console.error('[drive] sent documents could not be kept in the Arbeitsvertrag folder', err);
    return 0;
  }
};
