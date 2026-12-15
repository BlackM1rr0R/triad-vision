import { describe, expect, it } from 'vitest';
import {
  VISA_EXPORT_HEADERS,
  isVisaDocName,
  validRangeOk,
  visaDocName,
  visaExportRows,
  visaListWhere,
  visaValidity,
} from '../../src/lib/visaScan/logic.js';
import { kindOfDoc, groupReceived, type RawDoc } from '../../src/lib/receivedDocs/logic.js';

/** Visa scan of an approved case + the "Vizalar" list (lib/visaScan/logic.ts). */

describe('visa scan names', () => {
  it('names the scan after the case number, numbered when taken, keeps a clean extension', () => {
    expect(visaDocName('TV-2026-0001', 'scan.PDF', [])).toBe('Viza — TV-2026-0001.pdf');
    expect(visaDocName('TV-2026-0001', 'x.pdf', ['viza — tv-2026-0001.pdf'])).toBe('Viza — TV-2026-0001 (2).pdf');
    expect(visaDocName('TV-1', 'a.jp"g', ['Viza — TV-1.jpg'])).toBe('Viza — TV-1 (2).jpg');
    expect(visaDocName('TV-1', 'noext', [])).toBe('Viza — TV-1');
  });
  it('recognises the marker', () => {
    expect(isVisaDocName('Viza — TV-1.pdf')).toBe(true);
    expect(isVisaDocName('Vizam.pdf')).toBe(false);
  });
});

describe('visa validity', () => {
  const now = new Date('2026-12-15T12:00:00Z');
  it('expired / soon (≤ 30 days) / valid / unknown', () => {
    expect(visaValidity(null, now)).toBe('unknown');
    expect(visaValidity(new Date('2026-12-14T00:00:00Z'), now)).toBe('expired');
    expect(visaValidity(new Date('2027-01-10T00:00:00Z'), now)).toBe('soon');
    expect(visaValidity(new Date('2027-06-01T00:00:00Z'), now)).toBe('valid');
  });
  it('checks the date range', () => {
    expect(validRangeOk(null, null)).toBe(true);
    expect(validRangeOk(new Date('2027-01-01'), new Date('2027-06-01'))).toBe(true);
    expect(validRangeOk(new Date('2027-06-01'), new Date('2027-01-01'))).toBe(false);
  });
});

describe('visaListWhere', () => {
  const now = new Date('2026-12-15T12:00:00Z');
  const and = (w: ReturnType<typeof visaListWhere>) => w.AND as Record<string, unknown>[];
  it('always approved cases only', () => {
    expect(and(visaListWhere({}, now))).toEqual([{ status: 'APPROVED' }]);
  });
  it('builds the filters', () => {
    const w = and(visaListWhere({ search: 'Ali TV-1', validFrom: '2027-01-01', validTo: '2027-01-31', expiry: 'soon', partnerId: 'p1', hasFile: true }, now));
    expect(w).toHaveLength(7); // status + 2 words + range + soon + partner + file
    expect(w[3]).toEqual({ visaValidTo: { gte: new Date('2026-12-31T20:00:00.000Z'), lt: new Date('2027-01-31T20:00:00.000Z') } });
    expect(w[4]).toEqual({ visaValidTo: { gte: now, lte: new Date('2027-01-14T12:00:00.000Z') } });
    expect(w[5]).toEqual({ OR: [{ partnerId: 'p1' }, { referrerId: 'p1' }] });
    expect(w[6]).toEqual({ documents: { some: { stage: 'VISA', originalName: { startsWith: 'Viza — ' } } } });
  });
  it('no partner / no file / expired', () => {
    const w = and(visaListWhere({ partnerId: 'none', hasFile: false, expiry: 'expired' }, now));
    expect(w).toContainEqual({ partnerId: null, referrerId: null });
    expect(w).toContainEqual({ documents: { none: { stage: 'VISA', originalName: { startsWith: 'Viza — ' } } } });
    expect(w).toContainEqual({ visaValidTo: { lt: now } });
  });
});

describe('visa export rows', () => {
  it('one line per case, Baku days, file yes / no', () => {
    const rows = visaExportRows([
      {
        caseId: 'c1',
        number: 'TV-1',
        clientName: 'Ali Aliyev',
        visaType: 'WORK',
        visaLabel: '§18a',
        validFrom: new Date('2027-01-01T20:00:00Z'), // Baku 2 Jan
        validTo: null,
        decidedAt: null,
        partnerName: 'P',
        referrerName: null,
        files: [{ id: 'd', name: 'Viza — TV-1.pdf' }],
      },
    ]);
    expect(rows).toEqual([['TV-1', 'Ali Aliyev', 'WORK', '§18a', '2027-01-02', '', '', 'P', '', 'bəli']]);
    expect(rows[0]).toHaveLength(VISA_EXPORT_HEADERS.length);
  });
});

describe('received documents: visa group', () => {
  const doc = (over: Partial<RawDoc>): RawDoc => ({
    id: 'v',
    originalName: 'Viza — TV-1.pdf',
    mimeType: 'application/pdf',
    size: 1,
    createdAt: new Date('2026-12-15T08:00:00Z'),
    stage: 'VISA',
    requirementId: null,
    uploaderRole: 'STAFF',
    ...over,
  });
  it('stage VISA staff files form the "Viza" group', () => {
    expect(kindOfDoc({ stage: 'VISA', originalName: 'Viza — TV-1.pdf' }, () => false)).toBe('VISA');
    const g = groupReceived({ docs: [doc({}), doc({ id: 'o', stage: 'OTHER', originalName: 'x.pdf' })], sends: [], seen: new Set(), isAppointment: () => false });
    expect(g.map((x) => x.kind).sort()).toEqual(['OTHER', 'VISA']);
  });
  it('a visa file the client uploaded is not a received document', () => {
    expect(groupReceived({ docs: [doc({ uploaderRole: 'CLIENT' })], sends: [], seen: new Set(), isAppointment: () => false })).toEqual([]);
  });
});
