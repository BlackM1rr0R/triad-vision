import { describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { DEFAULT_LABOUR_TEXT, fillContractText, normalizeContractText, renderTextContract, textPlaceholders } from '../../src/lib/caseContracts/textContract.js';
import { hiddenContractDocIds, requestStands } from '../../src/lib/caseContracts/clientVisibility.js';
import { mergeContractPdfs } from '../../src/lib/caseContracts/merge.js';
import { BLANK } from '../../src/lib/contracts/render.js';
import { stampSignatures } from '../../src/lib/esign/placements.js';

vi.mock('../../src/db.js', () => ({ prisma: {} }));

const values = {
  'triad.name': 'Triad Vision GmbH',
  'triad.address': 'Musterstraße 1, 10115 Berlin',
  'client.fullName': 'Əli Məmmədov',
  'client.passportNumber': 'C1234567',
  'client.birthDate': '01.02.1990',
  'case.number': 'TV-2026-0042',
  today: '03.12.2026',
};

describe('Əmək müqaviləsi text mode: placeholders', () => {
  it('fills Triad Vision, client, passport, birth date, case number and date', () => {
    const out = fillContractText(DEFAULT_LABOUR_TEXT, values);
    for (const v of Object.values(values)) expect(out.text).toContain(v);
    expect(out.text).not.toMatch(/\{\{/);
    expect(out.missing).toEqual([]);
  });

  it('reports missing values as blanks and drops editor notes', () => {
    const out = fillContractText('// note for staff\nAd: {{client.fullName}}, pasport {{client.passportNumber}}', { 'client.fullName': 'Aysel' });
    expect(out.text).toBe(`Ad: Aysel, pasport ${BLANK}`);
    expect(out.missing).toEqual(['client.passportNumber']);
  });

  it('normalizes the Markdown subset (### → ##, * → -, bold markers dropped)', () => {
    expect(normalizeContractText('### Başlıq\r\n* bir\n+ iki\n**qalın** və __qalın__')).toBe('## Başlıq\n- bir\n- iki\nqalın və qalın');
    expect(textPlaceholders('{{client.fullName}} {{ today }} {{client.fullName}}')).toEqual(['client.fullName', 'today']);
  });
});

describe('Əmək müqaviləsi text mode: PDF with signature places', () => {
  const longText = `# Əmək müqaviləsi\n\n${Array.from({ length: 120 }, (_, i) => `- Bənd ${i + 1}: şərtlər, öhdəliklər və çə ğ ı ö ü ş`).join('\n')}`;

  it('puts one Triad Vision and one client place on the last page, inside the page', async () => {
    const out = await renderTextContract({ title: 'Əmək müqaviləsi', text: fillContractText(longText, values).text, language: 'az', parties: ['Triad Vision GmbH', 'Əli Məmmədov'] });
    const doc = await PDFDocument.load(out.buffer);
    const pages = doc.getPageCount();
    expect(pages).toBeGreaterThan(1);
    expect(out.placements.map((p) => p.role).sort()).toEqual(['CANDIDATE', 'STAFF']);
    const { width, height } = doc.getPage(pages - 1).getSize();
    for (const p of out.placements) {
      expect(p.page).toBe(pages);
      expect(p.w).toBeGreaterThanOrEqual(8);
      expect(p.h).toBeGreaterThanOrEqual(8);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x + p.w).toBeLessThanOrEqual(width);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y + p.h).toBeLessThanOrEqual(height);
    }
    const [staff, client] = [out.placements.find((p) => p.role === 'STAFF')!, out.placements.find((p) => p.role === 'CANDIDATE')!];
    expect(staff.x).toBeLessThan(client.x); // Triad Vision left, the client right
  });

  it('merges with an added PDF without places and stamps both signatures', async () => {
    const text = await renderTextContract({ title: 'Əmək müqaviləsi', text: 'Qısa mətn', language: 'az', parties: ['Triad Vision', 'Aysel'] });
    const extra = await PDFDocument.create();
    extra.addPage([595, 842]);
    extra.addPage([595, 842]);
    const merged = await mergeContractPdfs([
      { buffer: text.buffer, name: 'Əmək müqaviləsi.pdf', placements: text.placements },
      { buffer: Buffer.from(await extra.save()), name: 'Əlavə.pdf', placements: [] },
    ]);
    expect(merged.parts.map((p) => [p.from, p.pages])).toEqual([
      [1, 1],
      [2, 2],
    ]);
    expect(merged.placements).toHaveLength(2);
    const doc = await PDFDocument.load(merged.buffer);
    await stampSignatures(doc, [
      { role: 'CANDIDATE', name: 'Aysel', signedAt: new Date(), typedName: 'Aysel' },
      { role: 'STAFF', name: 'Triad Vision', signedAt: new Date(), typedName: 'Triad Vision' },
    ], merged.placements);
    expect((await doc.save()).length).toBeGreaterThan(0);
  });
});

describe('client visibility of contract files', () => {
  const now = new Date('2026-12-03T10:00:00Z');
  const docs = [
    { id: 'old', stage: 'CONTRACT' },
    { id: 'cur', stage: 'CONTRACT' },
    { id: 'signed', stage: 'CONTRACT_SIGNED', status: 'PENDING' },
    { id: 'returned', stage: 'CONTRACT_SIGNED', status: 'PENDING' },
    { id: 'other', stage: 'OTHER' },
  ];
  const contract = { fileDocumentId: 'cur', signatureRequestId: 'r2', signedAt: null };
  const req = (status: string, expiresAt: Date | null = null, finalDocumentId: string | null = null) => ({ id: 'r2', status, expiresAt, finalDocumentId });

  it('shows only the current contract file while its request runs', () => {
    expect([...hiddenContractDocIds({ docs, contract, requests: [req('SENT', new Date('2026-12-10'))], now })]).toEqual(['old']);
  });

  it('hides the file of a withdrawn, expired or declined request', () => {
    for (const r of [req('CANCELLED'), req('EXPIRED'), req('DECLINED'), req('SENT', new Date('2026-12-01'))]) {
      expect(hiddenContractDocIds({ docs, contract, requests: [r], now }).has('cur')).toBe(true);
    }
  });

  it('keeps a legacy upload and a signed contract; hides a signed copy that was sent back', () => {
    expect(hiddenContractDocIds({ docs, contract: { fileDocumentId: 'cur', signatureRequestId: null }, requests: [], now }).has('cur')).toBe(false);
    expect(hiddenContractDocIds({ docs, contract: { ...contract, signedAt: now }, requests: [req('CANCELLED')], now }).has('cur')).toBe(false);
    const hidden = hiddenContractDocIds({ docs, contract, requests: [req('COMPLETED', null, 'signed'), { id: 'w1', status: 'CANCELLED', expiresAt: null, finalDocumentId: 'returned' }], now });
    expect([...hidden].sort()).toEqual(['old', 'returned']);
    expect(hiddenContractDocIds({ docs: [{ id: 'x', stage: 'CONTRACT_SIGNED', status: 'REJECTED' }], contract: null, requests: [], now }).has('x')).toBe(true);
  });

  it('requestStands', () => {
    expect(requestStands({ status: 'COMPLETED', expiresAt: null }, now)).toBe(true);
    expect(requestStands({ status: 'SENT', expiresAt: new Date('2026-12-02') }, now)).toBe(false);
  });
});
