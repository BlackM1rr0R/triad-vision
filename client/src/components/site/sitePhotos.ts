import type { L10n, SitePhotoSlot } from '@/lib/types';

/** Slots of the agency's own photos, in the order of the admin form (server lib/sitePhotos.ts). */
export const SITE_PHOTO_SLOTS: readonly SitePhotoSlot[] = ['hero', 'workers', 'team', 'handover', 'office'];

export interface PhotoDraft {
  url: string;
  alt: L10n;
  /** Recognisable person shown? null = not answered yet. */
  person: boolean | null;
  consent: boolean;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** The stored setting as form values (every slot present, empty ones blank). */
export const readSitePhotos = (value: unknown): Record<SitePhotoSlot, PhotoDraft> =>
  Object.fromEntries(
    SITE_PHOTO_SLOTS.map((slot) => {
      const p = isObj(value) && isObj(value[slot]) ? (value[slot] as Record<string, unknown>) : {};
      const alt = isObj(p.alt) ? p.alt : {};
      return [
        slot,
        {
          url: str(p.url),
          alt: { az: str(alt.az), de: str(alt.de), en: str(alt.en), ru: str(alt.ru) },
          person: typeof p.person === 'boolean' ? p.person : null,
          consent: p.consent === true,
        },
      ];
    }),
  ) as Record<SitePhotoSlot, PhotoDraft>;

/** What is still missing before a photo may be saved (copy key under `sitePhotos.`), null = fine or empty slot. */
export const sitePhotoProblem = (d: PhotoDraft): 'needUpload' | 'needAlt' | 'needPerson' | 'needConsent' | null => {
  if (!d.url) return null;
  if (!/^\/uploads\/[^/]+$/.test(d.url)) return 'needUpload';
  if (!d.alt.az.trim()) return 'needAlt';
  if (d.person === null) return 'needPerson';
  return d.person && !d.consent ? 'needConsent' : null;
};
