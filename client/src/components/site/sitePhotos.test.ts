import { describe, expect, it } from 'vitest';
import { SITE_PHOTO_SLOTS, readSitePhotos, sitePhotoProblem, type PhotoDraft } from './sitePhotos';

const draft = (over: Partial<PhotoDraft> = {}): PhotoDraft => ({ url: '/uploads/1-a.webp', alt: { az: 'Ofis', de: '', en: '', ru: '' }, person: false, consent: false, ...over });

describe('site photo form', () => {
  it('reads any stored value into every slot', () => {
    expect(Object.keys(readSitePhotos(undefined))).toEqual([...SITE_PHOTO_SLOTS]);
    expect(readSitePhotos({ team: { url: '/uploads/1-a.webp', alt: { az: 'Komanda' }, person: true, consent: true } }).team).toEqual({
      url: '/uploads/1-a.webp',
      alt: { az: 'Komanda', de: '', en: '', ru: '' },
      person: true,
      consent: true,
    });
    expect(readSitePhotos({ team: 5 }).team.person).toBeNull();
  });

  it('a photo needs an upload, an alt text, the person answer and the consent', () => {
    expect(sitePhotoProblem(draft({ url: '' }))).toBeNull();
    expect(sitePhotoProblem(draft())).toBeNull();
    expect(sitePhotoProblem(draft({ url: 'https://example.com/a.jpg' }))).toBe('needUpload');
    expect(sitePhotoProblem(draft({ alt: { az: ' ', de: 'x', en: '', ru: '' } }))).toBe('needAlt');
    expect(sitePhotoProblem(draft({ person: null }))).toBe('needPerson');
    expect(sitePhotoProblem(draft({ person: true }))).toBe('needConsent');
    expect(sitePhotoProblem(draft({ person: true, consent: true }))).toBeNull();
  });
});
