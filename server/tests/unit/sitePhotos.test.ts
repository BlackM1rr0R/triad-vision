import { describe, expect, it } from 'vitest';
import { publicSitePhotos, sitePhotosSchema, sitePhotoUrls, toStoredPhotos } from '../../src/lib/sitePhotos.js';

const url = (n: number) => `/uploads/170000000000${n}-${'a'.repeat(24)}.webp`;
const alt = { az: 'Komandamız ofisdə', de: 'Unser Team', en: '', ru: '' };
const photo = (over: object = {}) => ({ url: url(1), alt, person: true, consent: true, ...over });
const issues = (v: unknown) => {
  const r = sitePhotosSchema.safeParse(v);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe('site photo slots', () => {
  it('needs an uploaded file, an alt text and, with a recognisable person, the consent', () => {
    expect(issues({ team: photo() })).toEqual([]);
    expect(issues({ team: null })).toEqual([]);
    expect(issues({ team: photo({ alt: { ...alt, az: '  ' } }) })).toEqual(['ALT_REQUIRED']);
    expect(issues({ team: photo({ consent: false }) })).toEqual(['CONSENT_REQUIRED']);
    expect(issues({ team: photo({ person: false, consent: false }) })).toEqual([]);
    expect(issues({ team: photo({ url: 'https://images.example.com/stock.jpg' }) })).toEqual(['PHOTO_NOT_UPLOADED']);
    expect(issues({ team: { url: url(1), alt } })).toHaveLength(2); // person and consent must be answered
  });

  it('records who confirmed the consent, keeps the record of an unchanged photo and stamps a new one', () => {
    const t1 = new Date('2026-12-01T10:00:00Z');
    const t2 = new Date('2026-12-02T10:00:00Z');
    const first = toStoredPhotos(sitePhotosSchema.parse({ team: photo(), office: photo({ url: url(2), person: false, consent: true }), hero: null }), undefined, 'u1', t1);
    expect(first.team).toMatchObject({ consentAt: t1.toISOString(), consentById: 'u1' });
    expect(first.office).toMatchObject({ person: false, consent: false });
    expect(first.office).not.toHaveProperty('consentAt');
    expect(first).not.toHaveProperty('hero');
    const same = toStoredPhotos(sitePhotosSchema.parse({ team: photo({ alt: { ...alt, az: 'Başqa mətn' } }) }), first, 'u2', t2);
    expect(same.team).toMatchObject({ consentAt: t1.toISOString(), consentById: 'u1' });
    const replaced = toStoredPhotos(sitePhotosSchema.parse({ team: photo({ url: url(3) }) }), first, 'u2', t2);
    expect(replaced.team).toMatchObject({ consentAt: t2.toISOString(), consentById: 'u2' });
  });

  it('serves only address and alt text of valid photos', () => {
    const stored = { team: { ...photo(), consentAt: 'x', consentById: 'u1' }, workers: photo({ consent: false }), office: 'broken', other: photo() };
    expect(publicSitePhotos(stored)).toEqual({ team: { url: url(1), alt } });
    expect(publicSitePhotos(null)).toEqual({});
    expect(sitePhotoUrls(stored)).toEqual([url(1), url(1)]);
  });
});
