import type { CityCostData } from './budget/cities.js';
import { cityOfPlace, cityPagePath, cityRowsOf, cityTexts, hasCityPage, cityRow } from './careerPages/cities.js';
import { isCareerLocale } from './careerPages/types.js';
import type { JobLanding, LandingJob } from './jobLandings.js';
import { PROFESSION_HUBS } from './professionHubs.js';
import { STATIC_PAGES, textIn, type SeoLocale } from './seoCatalogue.js';

/**
 * Internal links of a profession × city landing page (/jobs/in/<city>/<profession>) to the two pages above it in the
 * topic: the profession hub (/for/<slug>: requirements, visa path, tools, guides) and the city page (/cities/<slug>:
 * living costs). Anchor texts are the target pages' own titles / headings (descriptive, in the page language).
 * Same data on the page (GET /api/vacancies/landing/…) and in the crawler HTML (seoBody).
 */

export const LANDING_MORE_HEADING: Record<SeoLocale, string> = {
  az: 'Peşə və şəhər haqqında ətraflı',
  de: 'Mehr zu Beruf und Stadt',
  en: 'More about the profession and the city',
  ru: 'Подробнее о профессии и городе',
  tr: 'Meslek ve şehir hakkında daha fazlası',
  uk: 'Докладніше про професію та місто',
};

/** The hub of a canonical profession: the hub that lists it first (courier → /for/courier), else the first that has it. */
export const hubOfProfession = (profession: string) =>
  PROFESSION_HUBS.find((h) => h.professions[0] === profession) ?? PROFESSION_HUBS.find((h) => h.professions.includes(profession)) ?? null;

export interface LandingLink {
  path: string;
  label: string;
}

export const landingMoreLinks = (
  landing: Pick<JobLanding, 'city' | 'profession'>,
  lng: SeoLocale,
  liveJobs: LandingJob[],
  cities: readonly CityCostData[] | null | undefined,
): { heading: string; hub: LandingLink | null; cityPage: LandingLink | null } => {
  const hub = hubOfProfession(landing.profession);
  const hubPath = hub ? `/for/${hub.slug}` : null;
  const hubMeta = hubPath ? STATIC_PAGES[hubPath] : undefined;
  const rows = cityRowsOf(cities);
  const slug = cityOfPlace(landing.city, rows);
  const row = slug && hasCityPage(slug, liveJobs, rows) ? cityRow(slug, rows) : null;
  return {
    heading: LANDING_MORE_HEADING[lng],
    hub: hubPath && hubMeta ? { path: hubPath, label: textIn(hubMeta.title, lng) } : null,
    cityPage: row && isCareerLocale(lng) ? { path: cityPagePath(row.slug), label: cityTexts(row, 0, lng).h1 } : null,
  };
};
