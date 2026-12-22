import { describe, expect, it } from 'vitest';
import { SEGMENT_FIELDS, missingDocumentsCase, RECIPIENT_BASE, segmentDefinition, segmentWhere } from '../../src/lib/campaigns/segments';

describe('campaign segment "missingDocuments"', () => {
  it('is a known field and parses with and without a value', () => {
    expect(SEGMENT_FIELDS).toContain('missingDocuments');
    const a = segmentDefinition.parse({ groups: [{ conditions: [{ field: 'missingDocuments' }] }] });
    expect(a.groups[0].conditions[0]).toEqual({ field: 'missingDocuments', value: true });
    expect(segmentDefinition.safeParse({ groups: [{ conditions: [{ field: 'missingDocuments', value: true }] }] }).success).toBe(true);
    expect(segmentDefinition.safeParse({ groups: [{ conditions: [{ field: 'missingDocuments', value: false }] }] }).success).toBe(false);
  });

  it('builds the same definition as the missing-documents reminder (stage of the case status, required, no non-rejected document)', () => {
    expect(missingDocumentsCase).toEqual({
      OR: [
        { status: 'DOCUMENTS_PENDING', requirements: { some: { required: true, stage: 'INITIAL', documents: { none: { status: { not: 'REJECTED' } } } } } },
        { status: 'EMBASSY_DOCUMENTS', requirements: { some: { required: true, stage: 'EMBASSY', documents: { none: { status: { not: 'REJECTED' } } } } } },
      ],
    });
  });

  it('keeps the recipient base (active clients and employer users only)', () => {
    const where = segmentWhere(segmentDefinition.parse({ groups: [{ conditions: [{ field: 'missingDocuments' }] }] }));
    expect(where).toEqual({ AND: [RECIPIENT_BASE, { AND: [{ AND: [{ cases: { some: missingDocumentsCase } }] }] }] });
  });
});
