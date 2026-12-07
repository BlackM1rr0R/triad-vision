import { DEFAULT_CITY_COSTS, matchCity } from './budget/cities.js';

/**
 * The German destination city shown to the client ("Uğurlar, <city> sizi gözləyir!", Gəliş kartı, My Germany).
 * Free text from a vacancy / company / arrival plan is only used when it is a real German city of the city list
 * (slug, name or alias of lib/budget/cities); "Bak", "Baku", empty or unknown values give null — callers then say
 * "Almaniya" / show no city.
 */
export const germanCityName = (raw: string | null | undefined): string | null => matchCity(DEFAULT_CITY_COSTS, raw)?.name ?? null;

/** First candidate that is a real German city. */
export const firstGermanCity = (...candidates: (string | null | undefined)[]): string | null => {
  for (const c of candidates) {
    const n = germanCityName(c);
    if (n) return n;
  }
  return null;
};
