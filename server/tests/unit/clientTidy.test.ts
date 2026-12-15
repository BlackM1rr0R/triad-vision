import { describe, expect, it } from 'vitest';
import { CONTRACT_FOLDER, LEGACY_FOLDERS, STAGE_FOLDER } from '../../src/lib/drive/cases.js';
import { contractFolderFor, MAIN_CONTRACT_FOLDERS, PAYMENT_NAME_RE } from '../../src/lib/drive/clientTidy.js';
import { DEFAULT_TEMPLATES } from '../../src/lib/drive/org/templates.js';
import { TYPE_FOLDERS } from '../../src/lib/drive/typeFolders.js';

/** Client folder routing: one "Botschaft" folder, the signed Əmək müqaviləsi never in "Arbeitsvertrag". */

const none = { nodeIds: new Set<string>(), documentIds: new Set<string>() };

describe('client folder names', () => {
  it('embassy documents have ONE folder: Botschaft (the old name is merged into it)', () => {
    expect(STAGE_FOLDER.EMBASSY).toBe('Botschaft');
    expect(LEGACY_FOLDERS.Botschaftsunterlagen).toBe('Botschaft');
    for (const t of DEFAULT_TEMPLATES) {
      expect(t.folders).toContain('Botschaft');
      expect(t.folders).not.toContain('Botschaftsunterlagen');
    }
  });

  it('the signed contract stage folder is Əmək müqaviləsi, and the German main contract keeps Arbeitsvertrag', () => {
    expect(STAGE_FOLDER.CONTRACT_SIGNED).toBe(CONTRACT_FOLDER);
    expect(LEGACY_FOLDERS['Unterschriebener Vertrag']).toBe(CONTRACT_FOLDER);
    expect(MAIN_CONTRACT_FOLDERS).toContain('Arbeitsvertrag');
    expect(TYPE_FOLDERS.EMPLOYMENT_CONTRACT).toContain('Arbeitsvertrag');
  });
});

describe('contractFolderFor: what leaves "Arbeitsvertrag"', () => {
  it('the signed Əmək müqaviləsi goes to Əmək müqaviləsi (by name, by node id, by document id)', () => {
    expect(contractFolderFor({ id: 'n1', name: 'Əmək müqaviləsi – Test – TV-2026-0001 (imzalanmış).pdf', documentId: null }, none)).toBe('CONTRACT');
    expect(contractFolderFor({ id: 'n2', name: 'x.pdf', documentId: null }, { nodeIds: new Set(['n2']), documentIds: new Set() })).toBe('CONTRACT');
    expect(contractFolderFor({ id: 'n3', name: 'TV-1-Erklärung-signed.pdf', documentId: 'd1' }, { nodeIds: new Set(), documentIds: new Set(['d1']) })).toBe('CONTRACT');
  });

  it('payment documents go to the payment sub-folder', () => {
    expect(contractFolderFor({ id: 'n4', name: 'Rechnung RE-2026-0012.pdf', documentId: null }, none)).toBe('PAYMENT');
    expect(contractFolderFor({ id: 'n5', name: 'invoice-12.pdf', documentId: null }, none)).toBe('PAYMENT');
    expect(PAYMENT_NAME_RE.test('Quittung 2026.pdf')).toBe(true);
  });

  it('the German main contract stays where it is', () => {
    expect(contractFolderFor({ id: 'n6', name: 'Arbeitsvertrag Mustermann.pdf', documentId: null }, none)).toBeNull();
    expect(contractFolderFor({ id: 'n7', name: 'Vertrag.pdf', documentId: 'd9' }, none)).toBeNull();
  });
});
