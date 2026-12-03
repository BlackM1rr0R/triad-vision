import { PDFDocument } from 'pdf-lib';
import type { Placement } from '../esign/placements.js';

/**
 * Əmək müqaviləsi of several PDFs (V2, 1–10 files): the files are merged into ONE signature request, so the client
 * signs every document at once, Triad Vision signs once and that signature approves the whole set (the existing
 * single-request flow: case contract, CONTRACT_SENT → CONTRACT_SIGNED, payment …). The request keeps where each file
 * starts (SignatureRequest.parts); after completion the signed PDF is split back into one file per document for the
 * client's drive folder (each with the certificate of completion).
 */

export interface ContractPart {
  name: string;
  /** First page of the file in the merged PDF (1-based). */
  from: number;
  pages: number;
  /** Drive copy of this file's signed part (set by saveSignedToDrive). */
  driveNodeId?: string | null;
}

/** Pure: the parts list from SignatureRequest.parts (null / malformed → []). */
export const contractParts = (raw: unknown): ContractPart[] =>
  Array.isArray(raw)
    ? raw
        .filter((p): p is ContractPart => !!p && typeof p === 'object' && typeof (p as ContractPart).name === 'string' && Number.isInteger((p as ContractPart).from) && Number.isInteger((p as ContractPart).pages))
        .map((p) => ({ name: p.name, from: p.from, pages: p.pages, driveNodeId: p.driveNodeId ?? null }))
    : [];

/** Pure: the placements of each file moved to its pages in the merged PDF (form field names dropped: the fields are removed). */
export const offsetPlacements = (files: { placements: Placement[]; pages: number }[]): { placements: Placement[]; parts: { from: number; pages: number }[] } => {
  const placements: Placement[] = [];
  const parts: { from: number; pages: number }[] = [];
  let offset = 0;
  for (const f of files) {
    parts.push({ from: offset + 1, pages: f.pages });
    for (const p of f.placements) placements.push({ role: p.role, page: p.page + offset, x: p.x, y: p.y, w: p.w, h: p.h });
    offset += f.pages;
  }
  return { placements, parts };
};

/**
 * Merges the files (placements already resolved against each file) into one PDF. Mapped form fields are removed
 * from each file first (their rectangles are kept as explicit places), so no empty widget covers a signature.
 */
export const mergeContractPdfs = async (files: { buffer: Buffer; name: string; placements: Placement[] }[]) => {
  const out = await PDFDocument.create();
  const counts: number[] = [];
  for (const f of files) {
    const src = await PDFDocument.load(f.buffer);
    const used = [...new Set(f.placements.map((p) => p.field).filter((x): x is string => !!x))];
    if (used.length) {
      try {
        const form = src.getForm();
        for (const name of used) {
          const field = form.getFieldMaybe(name);
          if (field) form.removeField(field);
        }
      } catch (err) {
        console.warn('[caseContracts] form fields not removed before merge', (err as Error).message);
      }
    }
    const pages = await out.copyPages(src, src.getPageIndices());
    for (const p of pages) out.addPage(p);
    counts.push(pages.length);
  }
  const { placements, parts } = offsetPlacements(files.map((f, i) => ({ placements: f.placements, pages: counts[i] })));
  return {
    buffer: Buffer.from(await out.save()),
    placements,
    parts: parts.map((p, i) => ({ name: files[i].name, from: p.from, pages: p.pages })) as ContractPart[],
  };
};

/**
 * One signed PDF per file: the file's pages of the final (signed) PDF + the pages after the original ones (the
 * certificate of completion). `originalPages` = page count of the merged original.
 */
export const splitSignedPdf = async (finalPdf: Buffer, parts: ContractPart[], originalPages: number): Promise<Buffer[]> => {
  const src = await PDFDocument.load(finalPdf);
  const total = src.getPageCount();
  const tail = Array.from({ length: Math.max(0, total - originalPages) }, (_, i) => originalPages + i);
  const out: Buffer[] = [];
  for (const p of parts) {
    const doc = await PDFDocument.create();
    const own = Array.from({ length: p.pages }, (_, i) => p.from - 1 + i).filter((i) => i < total);
    const pages = await doc.copyPages(src, [...own, ...tail]);
    for (const pg of pages) doc.addPage(pg);
    out.push(Buffer.from(await doc.save()));
  }
  return out;
};
