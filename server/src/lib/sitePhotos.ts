import { z } from 'zod';

/**
 * The agency's own photos on the public site (pure): one optional photo per fixed slot, stored in the Setting table
 * under `sitePhotos` (no table of its own), edited in Admin → Settings → "Sayt şəkilləri" through
 * PUT /api/admin/settings/sitePhotos, uploaded with POST /api/admin/upload (re-encoded, EXIF / GPS removed).
 * An empty slot keeps the page's illustration.
 *
 * Every photo needs an alt text and an answer to "is a recognisable person shown?"; with a person it is only accepted
 * (and only served) when staff confirmed the consent of the people shown. Like the success stories
 * (lib/caseStories/rules.ts) the server records who confirmed it and when; that record never leaves the admin API.
 */
export const SITE_PHOTOS_KEY = 'sitePhotos';
export const SITE_PHOTO_SLOTS = ['hero', 'workers', 'team', 'handover', 'office'] as const;
export type SitePhotoSlot = (typeof SITE_PHOTO_SLOTS)[number];

/** Files of our own CMS upload pipeline only (lib/publicImages.ts root folder, raster): no hot-linked stock photos. */
const PHOTO_URL = /^\/uploads\/\d{10,16}-[a-f0-9]{24}\.(?:webp|jpe?g|png|avif)$/;
const altText = z.string().trim().max(200).default('');

const photo = z
  .object({
    url: z.string().regex(PHOTO_URL, 'PHOTO_NOT_UPLOADED'),
    alt: z.object({ az: z.string().trim().min(1, 'ALT_REQUIRED').max(200), de: altText, en: altText, ru: altText }),
    /** A recognisable person is shown. */
    person: z.boolean(),
    /** Staff confirm that the people shown agreed to the publication. */
    consent: z.boolean(),
  })
  .refine((p) => !p.person || p.consent, { message: 'CONSENT_REQUIRED', path: ['consent'] });

const slots = Object.fromEntries(SITE_PHOTO_SLOTS.map((s) => [s, photo.nullable().optional()])) as Record<SitePhotoSlot, z.ZodOptional<z.ZodNullable<typeof photo>>>;
/** Body value of the PUT: unknown slots are dropped, null / missing = empty slot. */
export const sitePhotosSchema = z.object(slots);
export type SitePhotosInput = z.infer<typeof sitePhotosSchema>;

type Stored = NonNullable<SitePhotosInput[SitePhotoSlot]> & { consentAt?: string; consentById?: string };
export type StoredSitePhotos = Partial<Record<SitePhotoSlot, Stored>>;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The value to store: empty slots left out, a new consent stamped, the stamp of an unchanged photo kept. */
export const toStoredPhotos = (input: SitePhotosInput, before: unknown, by: string, now = new Date()): StoredSitePhotos => {
  const old = isObj(before) ? (before as StoredSitePhotos) : {};
  const out: StoredSitePhotos = {};
  for (const slot of SITE_PHOTO_SLOTS) {
    const p = input[slot];
    if (!p) continue;
    const prev = old[slot];
    if (!p.person) out[slot] = { ...p, consent: false };
    else if (prev?.person && prev.consent && prev.url === p.url && prev.consentAt) out[slot] = { ...p, consentAt: prev.consentAt, consentById: prev.consentById };
    else out[slot] = { ...p, consentAt: now.toISOString(), consentById: by };
  }
  return out;
};

/** What the public site gets: address and alt text of the valid photos (fail closed: no alt or no consent = not shown). */
export const publicSitePhotos = (value: unknown): Partial<Record<SitePhotoSlot, Pick<Stored, 'url' | 'alt'>>> => {
  const out: Partial<Record<SitePhotoSlot, Pick<Stored, 'url' | 'alt'>>> = {};
  if (!isObj(value)) return out;
  for (const slot of SITE_PHOTO_SLOTS) {
    const r = photo.safeParse(value[slot]);
    if (r.success) out[slot] = { url: r.data.url, alt: r.data.alt };
  }
  return out;
};

/** Photo addresses of a stored value (files to clean up after a photo was replaced or removed). */
export const sitePhotoUrls = (value: unknown): string[] =>
  isObj(value) ? SITE_PHOTO_SLOTS.flatMap((s) => { const p = value[s]; return isObj(p) && typeof p.url === 'string' ? [p.url] : []; }) : [];
