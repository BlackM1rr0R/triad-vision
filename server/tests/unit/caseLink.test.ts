import { describe, expect, it } from 'vitest';
import { backfillLinks, caseLinkField, casesOfPartner, linkedPartnerIds } from '../../src/lib/partners/caseLink.js';
import { nextRefNumber } from '../../src/lib/referrers/code.js';

// Referrer (Case.referrerId) vs partner firm (Case.partnerId): the migration backfill and the helpers.

describe('backfillLinks (mirror of migration 20261216100000_case_referrer)', () => {
  const refs = new Set(['ref1', 'ref2']);
  it('moves a referrer from partnerId to referrerId and leaves firms alone', () => {
    const out = backfillLinks(
      [
        { id: 'a', partnerId: 'ref1', referrerId: null, ownerPartnerId: 'ref1' },
        { id: 'b', partnerId: 'firm', referrerId: null, ownerPartnerId: null },
        { id: 'c', partnerId: null, referrerId: null, ownerPartnerId: null },
      ],
      refs,
    );
    expect(out).toEqual([{ id: 'a', partnerId: null, referrerId: 'ref1' }]);
  });
  it('gives a firm case of a referrer-owned client the owner as referrer (firm stays)', () => {
    expect(backfillLinks([{ id: 'd', partnerId: 'firm', referrerId: null, ownerPartnerId: 'ref2' }], refs)).toEqual([{ id: 'd', partnerId: 'firm', referrerId: 'ref2' }]);
  });
  it('a firm owner does not become the referrer; an existing referrer is kept', () => {
    expect(backfillLinks([{ id: 'e', partnerId: null, referrerId: null, ownerPartnerId: 'firm' }], refs)).toEqual([]);
    expect(backfillLinks([{ id: 'f', partnerId: 'ref1', referrerId: 'ref2', ownerPartnerId: null }], refs)).toEqual([{ id: 'f', partnerId: null, referrerId: 'ref2' }]);
  });
});

describe('case link helpers', () => {
  it('field by partner kind, where on both columns, linked ids', () => {
    expect(caseLinkField({ isReferrer: true })).toBe('referrerId');
    expect(caseLinkField({ isReferrer: false })).toBe('partnerId');
    expect(casesOfPartner('x')).toEqual({ OR: [{ partnerId: 'x' }, { referrerId: 'x' }] });
    expect(linkedPartnerIds({ partnerId: 'f', referrerId: 'r' })).toEqual(['f', 'r']);
    expect(linkedPartnerIds({ partnerId: null, referrerId: null })).toEqual([]);
  });
});

describe('nextRefNumber', () => {
  it('REF-0001 first, then after the highest; other codes ignored', () => {
    expect(nextRefNumber([])).toBe('REF-0001');
    expect(nextRefNumber(['REF-0009', 'REF-0002', 'ILQAR-M', null])).toBe('REF-0010');
    expect(nextRefNumber(['REF-9999'])).toBe('REF-10000');
  });
});
