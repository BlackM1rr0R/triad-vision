import type { L10n, SiteVideoSlot } from '@/lib/types';
import { storyEmbed } from './videoEmbed';

/** Slots of the explainer videos, in the order of the admin form (server lib/siteVideos.ts). */
export const SITE_VIDEO_SLOTS: readonly SiteVideoSlot[] = ['howWeWork', 'documents'];

export interface VideoDraft {
  url: string;
  posterUrl: string;
  title: L10n;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** The stored setting as form values (every slot present, empty ones blank). */
export const readSiteVideos = (value: unknown): Record<SiteVideoSlot, VideoDraft> =>
  Object.fromEntries(
    SITE_VIDEO_SLOTS.map((slot) => {
      const v = isObj(value) && isObj(value[slot]) ? (value[slot] as Record<string, unknown>) : {};
      const title = isObj(v.title) ? v.title : {};
      return [slot, { url: str(v.url), posterUrl: str(v.posterUrl), title: { az: str(title.az), de: str(title.de), en: str(title.en), ru: str(title.ru) } }];
    }),
  ) as Record<SiteVideoSlot, VideoDraft>;

/** What is still missing before a video may be saved (copy key under `siteVideos.`), null = fine or empty slot. */
export const siteVideoProblem = (d: VideoDraft): 'badUrl' | 'needTitle' | null => {
  if (!d.url.trim()) return null;
  if (!storyEmbed(d.url.trim())) return 'badUrl';
  if (!d.title.az.trim()) return 'needTitle';
  return null;
};
