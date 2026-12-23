import type { SiteLocale } from './siteLocale';

/** Speech-recognition language per site language (Web Speech API `lang`). */
export const RECOGNITION_LANG: Record<SiteLocale, string> = { az: 'az-AZ', de: 'de-DE', en: 'en-US', ru: 'ru-RU', tr: 'tr-TR', uk: 'uk-UA' };

export const recognitionLang = (lng: string | undefined | null) => RECOGNITION_LANG[(lng ?? 'az').slice(0, 2) as SiteLocale] ?? RECOGNITION_LANG.az;

/** Azerbaijani / Turkish case endings that glue to a city name ("Berlində", "Münchendən", "Hamburqda"). */
const ENDINGS = new Set(['de', 'da', 'den', 'dan', 'deki', 'daki', 'e', 'a', 'ye', 'ya', 'te', 'ta', 'ten', 'tan', 'in', 'un', 'nin', 'nun']);
/** Endings that can also stand as a separate word after the hyphen ("Berlin-də"). */
const SEPARATE = new Set(['de', 'da', 'den', 'dan', 'deki', 'daki']);

const FOLD: Record<string, string> = { ə: 'e', ı: 'i', ö: 'o', ü: 'u', ş: 's', ç: 'c', ğ: 'g', ä: 'a', ß: 'ss' };
/** Lower-case, diacritics folded, apostrophes / hyphens turned into spaces, other punctuation removed. */
export const fold = (s: string) =>
  s
    .toLocaleLowerCase('en')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[əıöüşçğäß]/g, (c) => FOLD[c] ?? c)
    .replace(/['’`´\-–—]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export interface VoiceFilters {
  /** Free text left after the city was taken out (may be empty). */
  search: string;
  /** Exact city value from the filter options, or null. */
  city: string | null;
}

/**
 * Turns a spoken sentence into the job board's filters. If it names a city from the vacancy filter options (case
 * and diacritics ignored, a glued case ending such as "-də / -da / -dan" is allowed) that city becomes the city
 * filter and its words are removed from the search text. The longest city name wins.
 */
export const parseTranscript = (transcript: string, cities: string[]): VoiceFilters => {
  const original = transcript.replace(/\s+/g, ' ').trim();
  if (!original) return { search: '', city: null };
  // Words of the transcript, kept with their original spelling next to the folded form.
  const words = original.split(/[\s]+/).flatMap((w) => {
    const parts = w.split(/['’`´\-–—]/).filter(Boolean);
    return parts.map((raw) => ({ raw, f: fold(raw) }));
  });
  let best: { city: string; start: number; len: number } | null = null;
  for (const city of cities) {
    const ct = fold(city).split(' ').filter(Boolean);
    if (!ct.length) continue;
    for (let i = 0; i + ct.length <= words.length; i++) {
      let ok = true;
      for (let j = 0; j < ct.length; j++) {
        const w = words[i + j].f;
        const last = j === ct.length - 1;
        if (w === ct[j]) continue;
        if (last && w.startsWith(ct[j]) && ENDINGS.has(w.slice(ct[j].length))) continue;
        ok = false;
        break;
      }
      if (ok && (!best || ct.length > best.len)) best = { city, start: i, len: ct.length };
    }
  }
  if (!best) return { search: original, city: null };
  const rest = words.filter((_, i) => i < best!.start || i >= best!.start + best!.len);
  // A separated ending right after the city ("Berlin-də" came apart at the hyphen) goes with it.
  const at = best.start;
  if (rest[at] && SEPARATE.has(rest[at].f)) rest.splice(at, 1);
  return { search: rest.map((w) => w.raw).join(' ').trim(), city: best.city };
};
