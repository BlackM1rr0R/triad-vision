import { z } from 'zod';
import { storyVideo } from './seo.js';

/**
 * Explainer videos of the public site (pure), analogous to lib/sitePhotos.ts: one optional video per fixed slot,
 * stored in the Setting table under `siteVideos`, edited in Admin → Settings next to "Sayt şəkilləri" through
 * PUT /api/admin/settings/siteVideos. A video is an MP4 / WebM uploaded with the story-video upload
 * (POST /api/admin/site-features/video-upload, /uploads/…) or a YouTube / Vimeo link (embedded privacy-friendly,
 * played only after a click; CSP frame-src / media-src already allow both). Optional poster (own CMS upload) and a
 * title per language. An empty slot shows nothing.
 *
 *   howWeWork   "Necə işləyirik" — under the process steps (home, /for-workers)
 *   documents   the public document checklist (/visa-document-checklist)
 */
export const SITE_VIDEOS_KEY = 'siteVideos';
export const SITE_VIDEO_SLOTS = ['howWeWork', 'documents'] as const;
export type SiteVideoSlot = (typeof SITE_VIDEO_SLOTS)[number];

const POSTER_URL = /^\/uploads\/\d{10,16}-[a-f0-9]{24}\.(?:webp|jpe?g|png|avif)$/;
const text = z.string().trim().max(160).default('');

const video = z.object({
  url: z.string().trim().max(500).refine((v) => storyVideo(v) !== null, 'VIDEO_URL'),
  posterUrl: z.union([z.literal(''), z.string().regex(POSTER_URL, 'PHOTO_NOT_UPLOADED')]).nullable().optional().transform((v) => v || null),
  title: z.object({ az: z.string().trim().min(1, 'TITLE_REQUIRED').max(160), de: text, en: text, ru: text, tr: text.optional(), uk: text.optional() }),
});
export type SiteVideo = z.infer<typeof video>;

const slots = Object.fromEntries(SITE_VIDEO_SLOTS.map((s) => [s, video.nullable().optional()])) as Record<SiteVideoSlot, z.ZodOptional<z.ZodNullable<typeof video>>>;
/** Body value of the PUT: unknown slots dropped, null / missing = empty slot. */
export const siteVideosSchema = z.object(slots);
export type SiteVideosInput = z.infer<typeof siteVideosSchema>;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The value to store: empty slots left out. */
export const toStoredVideos = (input: SiteVideosInput): Partial<Record<SiteVideoSlot, SiteVideo>> => {
  const out: Partial<Record<SiteVideoSlot, SiteVideo>> = {};
  for (const slot of SITE_VIDEO_SLOTS) {
    const v = input[slot];
    if (v) out[slot] = v;
  }
  return out;
};

/** What the public site gets: only valid videos (fail closed). */
export const publicSiteVideos = (value: unknown): Partial<Record<SiteVideoSlot, SiteVideo>> => {
  const out: Partial<Record<SiteVideoSlot, SiteVideo>> = {};
  if (!isObj(value)) return out;
  for (const slot of SITE_VIDEO_SLOTS) {
    const r = video.safeParse(value[slot]);
    if (r.success) out[slot] = r.data;
  }
  return out;
};

/** Poster image addresses of a stored value (CMS images to clean up after a poster was replaced or removed). */
export const siteVideoPosterUrls = (value: unknown): string[] =>
  isObj(value)
    ? SITE_VIDEO_SLOTS.flatMap((s) => {
        const v = value[s];
        return isObj(v) && typeof v.posterUrl === 'string' && v.posterUrl ? [v.posterUrl] : [];
      })
    : [];
