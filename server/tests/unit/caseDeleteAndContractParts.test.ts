import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { withoutDeletedCases } from '../../src/lib/caseArchive/filter.js';
import { contractParts, mergeContractPdfs, offsetPlacements, splitSignedPdf } from '../../src/lib/caseContracts/merge.js';
import { sendBlockReason, stepState, type StepState } from '../../src/lib/caseContracts/flow.js';
import type { Placement } from '../../src/lib/esign/placements.js';

const pdf = async (label: string, pages: number) => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) doc.addPage([595, 842]).drawText(`${label} ${i + 1}`, { x: 50, y: 700, size: 18, font });
  return Buffer.from(await doc.save());
};

describe('soft-deleted cases: read filter (lib/caseArchive/filter)', () => {
  it('adds deletedAt: null to every Case read', () => {
    for (const op of ['findMany', 'findFirst', 'findFirstOrThrow', 'findUnique', 'findUniqueOrThrow', 'count', 'groupBy', 'aggregate']) {
      expect(withoutDeletedCases(op, { where: { clientId: 'u1' } })).toEqual({ where: { clientId: 'u1', deletedAt: null } });
    }
    expect(withoutDeletedCases('count', undefined)).toEqual({ where: { deletedAt: null } });
    expect(withoutDeletedCases('findMany', { select: { id: true } })).toEqual({ select: { id: true }, where: { deletedAt: null } });
  });

  it('leaves writes and queries that name deletedAt alone', () => {
    const update = { where: { id: 'c1' }, data: { status: 'CANCELLED' } };
    expect(withoutDeletedCases('update', update)).toBe(update);
    expect(withoutDeletedCases('updateMany', update)).toBe(update);
    const deleted = { where: { deletedAt: { not: null } } };
    expect(withoutDeletedCases('findMany', deleted)).toBe(deleted);
    const all = { where: { id: 'c1', deletedAt: undefined } };
    expect(withoutDeletedCases('findFirst', all)).toBe(all);
  });
});

describe('Əmək müqaviləsi of several PDFs (lib/caseContracts/merge)', () => {
  const box = (role: Placement['role'], page: number, field?: string): Placement => ({ role, page, x: 60, y: 100, w: 200, h: 50, ...(field ? { field } : {}) });

  it('moves the places of each file to its pages in the merged PDF and drops field names', () => {
    const out = offsetPlacements([
      { placements: [box('CANDIDATE', 1), box('STAFF', 2, 'sig')], pages: 2 },
      { placements: [box('CANDIDATE', 3)], pages: 3 },
    ]);
    expect(out.parts).toEqual([
      { from: 1, pages: 2 },
      { from: 3, pages: 3 },
    ]);
    expect(out.placements.map((p) => [p.role, p.page, p.field])).toEqual([
      ['CANDIDATE', 1, undefined],
      ['STAFF', 2, undefined],
      ['CANDIDATE', 5, undefined],
    ]);
  });

  it('merges the files into one PDF and splits the signed copy back per file (with the trailing certificate pages)', async () => {
    const merged = await mergeContractPdfs([
      { buffer: await pdf('A', 2), name: 'emek.pdf', placements: [box('CANDIDATE', 1), box('STAFF', 2)] },
      { buffer: await pdf('B', 1), name: 'elave.pdf', placements: [box('CANDIDATE', 1)] },
    ]);
    expect((await PDFDocument.load(merged.buffer)).getPageCount()).toBe(3);
    expect(merged.parts).toEqual([
      { name: 'emek.pdf', from: 1, pages: 2 },
      { name: 'elave.pdf', from: 3, pages: 1 },
    ]);
    expect(merged.placements.map((p) => p.page)).toEqual([1, 2, 3]);

    // "Signed" = the merged pages + one certificate page.
    const signed = await PDFDocument.load(merged.buffer);
    signed.addPage([595, 842]);
    const files = await splitSignedPdf(Buffer.from(await signed.save()), merged.parts, 3);
    expect(await Promise.all(files.map(async (f) => (await PDFDocument.load(f)).getPageCount()))).toEqual([3, 2]);
  });

  it('reads stored parts defensively', () => {
    expect(contractParts(null)).toEqual([]);
    expect(contractParts([{ name: 'a.pdf', from: 1, pages: 2 }, { bad: true }])).toEqual([{ name: 'a.pdf', from: 1, pages: 2, driveNodeId: null }]);
  });
});

describe('Əmək müqaviləsi returned → can be sent again', () => {
  const states = (labour: StepState): Record<'LABOUR' | 'WORK', StepState> => ({ LABOUR: labour, WORK: 'NOT_SENT' });
  it('a returned / cancelled / expired contract does not block a new version', () => {
    const returned = stepState({ status: 'CANCELLED', returnedAt: new Date(), createdAt: new Date(), approvedAt: null, expiresAt: null, signers: [] });
    expect(returned).toBe('RETURNED');
    for (const s of ['RETURNED', 'CANCELLED', 'EXPIRED', 'DECLINED'] as StepState[]) {
      expect(sendBlockReason('LABOUR', states(s), 'CONTRACT_SENT')).toBeNull();
      expect(sendBlockReason('LABOUR', states(s), 'DOCUMENTS_REVIEW')).toBeNull();
    }
  });
});
