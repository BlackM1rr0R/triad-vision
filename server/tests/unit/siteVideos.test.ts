import { describe, expect, it } from 'vitest';
import { publicSiteVideos, siteVideoPosterUrls, siteVideosSchema, toStoredVideos } from '../../src/lib/siteVideos.js';

const POSTER = '/uploads/1734567890123-0123456789abcdef01234567.webp';
const title = { az: 'Necə işləyirik', de: '', en: '', ru: '' };

describe('site explainer videos', () => {
  it('accepts an uploaded MP4 / WebM or a YouTube / Vimeo link, poster optional', () => {
    const v = siteVideosSchema.parse({
      howWeWork: { url: '/uploads/how.mp4', posterUrl: POSTER, title },
      documents: { url: 'https://youtu.be/dQw4w9WgXcQ', posterUrl: '', title },
    });
    expect(v.howWeWork?.posterUrl).toBe(POSTER);
    expect(v.documents?.posterUrl).toBeNull();
    expect(siteVideosSchema.safeParse({ documents: { url: 'https://vimeo.com/123456789', title } }).success).toBe(true);
  });

  it('refuses other hosts, missing Azerbaijani title and hot-linked posters', () => {
    expect(siteVideosSchema.safeParse({ howWeWork: { url: 'https://example.com/x.mp4', title } }).success).toBe(false);
    expect(siteVideosSchema.safeParse({ howWeWork: { url: '/uploads/how.mp4', title: { ...title, az: ' ' } } }).success).toBe(false);
    expect(siteVideosSchema.safeParse({ howWeWork: { url: '/uploads/how.mp4', posterUrl: 'https://cdn.example.com/p.jpg', title } }).success).toBe(false);
  });

  it('stores only filled slots; the public value drops invalid ones; poster URLs for cleanup', () => {
    const stored = toStoredVideos(siteVideosSchema.parse({ howWeWork: { url: '/uploads/how.webm', posterUrl: POSTER, title }, documents: null }));
    expect(Object.keys(stored)).toEqual(['howWeWork']);
    expect(Object.keys(publicSiteVideos({ ...stored, documents: { url: 'javascript:alert(1)', title } }))).toEqual(['howWeWork']);
    expect(publicSiteVideos(null)).toEqual({});
    expect(siteVideoPosterUrls(stored)).toEqual([POSTER]);
  });
});
