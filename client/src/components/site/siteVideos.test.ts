import { describe, expect, it } from 'vitest';
import { readSiteVideos, siteVideoProblem } from './siteVideos';

const title = { az: 'Necə işləyirik', de: '', en: '', ru: '' };

describe('site video drafts', () => {
  it('reads the stored value with every slot present', () => {
    const d = readSiteVideos({ howWeWork: { url: '/uploads/a.mp4', posterUrl: null, title } });
    expect(d.howWeWork).toEqual({ url: '/uploads/a.mp4', posterUrl: '', title });
    expect(d.documents.url).toBe('');
    expect(readSiteVideos(null).documents.title.az).toBe('');
  });

  it('an empty slot is fine; a video needs a valid source and an Azerbaijani title', () => {
    expect(siteVideoProblem({ url: '', posterUrl: '', title: { ...title, az: '' } })).toBeNull();
    expect(siteVideoProblem({ url: 'https://example.com/v.mp4', posterUrl: '', title })).toBe('badUrl');
    expect(siteVideoProblem({ url: 'https://youtu.be/dQw4w9WgXcQ', posterUrl: '', title: { ...title, az: ' ' } })).toBe('needTitle');
    expect(siteVideoProblem({ url: 'https://vimeo.com/123456789', posterUrl: '', title })).toBeNull();
  });
});
