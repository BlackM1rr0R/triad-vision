import { describe, expect, it, vi } from 'vitest';
import type { CaseStatus, DocStage, DocStatus } from '@prisma/client';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { clientVisibleRequirements, EARLY_EMBASSY_STATUSES, earlyEmbassyOpen, embassyDocsLocked, initialDocsAccepted } from '../../src/lib/earlyEmbassy/rules.js';

vi.mock('../../src/db.js', () => ({ prisma: {} }));

const { clientUploadStageFor } = await import('../../src/lib/clientUploadTarget.js');

const initial = (required: boolean, ...statuses: DocStatus[]) => ({ required, documents: statuses.map((status) => ({ status })) });
const req = (stage: DocStage, ...statuses: DocStatus[]) => ({ stage, documents: statuses.map((status) => ({ status })) });

describe('embassy documents: locked until "Davam et" (early uploads switched off)', () => {
  it('earlyEmbassyOpen is never open any more; the waiting statuses are kept for the callers', () => {
    for (const s of ['DOCUMENTS_PENDING', 'DOCUMENTS_REVIEW', 'CONTRACT_SENT', 'CONTRACT_SIGNED', 'EMBASSY_DOCUMENTS', 'APPROVED'] as CaseStatus[]) {
      expect(earlyEmbassyOpen(s, [initial(true, 'ACCEPTED')])).toBe(false);
    }
    expect(initialDocsAccepted([])).toBe(false);
    expect(EARLY_EMBASSY_STATUSES).toEqual(['DOCUMENTS_REVIEW', 'CONTRACT_SENT', 'CONTRACT_SIGNED']);
  });

  it('locked before EMBASSY_DOCUMENTS: rows hidden from the client', () => {
    for (const s of ['DOCUMENTS_PENDING', 'DOCUMENTS_REVIEW', 'CONTRACT_SENT', 'CONTRACT_SIGNED'] as CaseStatus[]) expect(embassyDocsLocked(s)).toBe(true);
    for (const s of ['EMBASSY_DOCUMENTS', 'EMBASSY_REVIEW', 'APPOINTMENT_SCHEDULED', 'APPROVED'] as CaseStatus[]) expect(embassyDocsLocked(s)).toBe(false);
    const rows = [{ stage: 'INITIAL', id: 'a' }, { stage: 'EMBASSY', id: 'b' }];
    expect(clientVisibleRequirements('CONTRACT_SIGNED', rows).map((r) => r.id)).toEqual(['a']);
    expect(clientVisibleRequirements('EMBASSY_DOCUMENTS', rows).map((r) => r.id)).toEqual(['a', 'b']);
  });
});

describe('clientUploadStageFor: no embassy upload before the unlock', () => {
  it('EMBASSY requirements are not uploadable (not even as a replacement) before EMBASSY_DOCUMENTS', () => {
    for (const s of ['DOCUMENTS_REVIEW', 'CONTRACT_SENT', 'CONTRACT_SIGNED'] as CaseStatus[]) {
      expect(clientUploadStageFor(s, req('EMBASSY'), { earlyEmbassy: true })).toBeNull();
      expect(clientUploadStageFor(s, req('EMBASSY', 'REJECTED'))).toBeNull();
    }
  });

  it('the open step and INITIAL replacements are unchanged', () => {
    expect(clientUploadStageFor('CONTRACT_SENT', req('INITIAL'), { earlyEmbassy: true })).toBeNull();
    expect(clientUploadStageFor('EMBASSY_REVIEW', req('EMBASSY'), { earlyEmbassy: true })).toBeNull();
    expect(clientUploadStageFor('EMBASSY_REVIEW', req('EMBASSY', 'REJECTED'))).toEqual({ stage: 'EMBASSY', replacement: true });
    expect(clientUploadStageFor('CANCELLED', req('EMBASSY'), { earlyEmbassy: true })).toBeNull();
    expect(clientUploadStageFor('EMBASSY_DOCUMENTS', req('EMBASSY'), { earlyEmbassy: true })).toEqual({ stage: 'EMBASSY', replacement: false });
    expect(clientUploadStageFor('CONTRACT_SENT', req('INITIAL', 'REJECTED'), { earlyEmbassy: true })).toEqual({ stage: 'INITIAL', replacement: true });
  });

  it('the portal mirrors the rule (client/src/lib/docReplace.ts)', async () => {
    const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../client/src/lib/docReplace.ts');
    if (!fs.existsSync(file)) return; // server-only checkout
    const mod = (await import(/* @vite-ignore */ pathToFileURL(file).href)) as {
      clientUploadMode: (status: string, r: { stage: string; documents: { status: string }[] }, ctx?: { earlyEmbassy?: boolean }) => string | null;
      embassyUploadsEarly: (status: string, reqs: { stage: string; required?: boolean; documents: { status: string }[] }[]) => boolean;
    };
    const statuses: CaseStatus[] = ['DOCUMENTS_PENDING', 'DOCUMENTS_REVIEW', 'CONTRACT_SENT', 'CONTRACT_SIGNED', 'EMBASSY_DOCUMENTS', 'EMBASSY_REVIEW', 'APPROVED'];
    const lists = [[initial(true, 'ACCEPTED')], [initial(true, 'PENDING')], [initial(false, 'ACCEPTED')]];
    for (const s of statuses) {
      for (const list of lists) {
        const early = earlyEmbassyOpen(s, list);
        expect(mod.embassyUploadsEarly(s, list.map((r) => ({ ...r, stage: 'INITIAL' })))).toBe(early);
        for (const r of [req('EMBASSY'), req('EMBASSY', 'REJECTED'), req('INITIAL')]) {
          const server = clientUploadStageFor(s, r, { earlyEmbassy: early });
          const expected = server ? (server.early ? 'early' : server.replacement ? 'replace' : 'open') : null;
          expect(mod.clientUploadMode(s, r, { earlyEmbassy: early }), `${s} ${JSON.stringify(r)}`).toBe(expected);
        }
      }
    }
  });
});
