import { COUNTRY_FACTS, COUNTRY_PAGE_LOCALES, COUNTRY_PAGES_CHECKED, COUNTRY_PAGES_PUBLISHED, countryFactsBySlug, isCountryPageLocale, type CountryFacts, type CountryPageLocale } from './data.js';
import { COUNTRY_COPY, COUNTRY_SOURCES, type Section } from './texts.js';

/**
 * "International candidates" pages (owner decision: candidates from Pakistan, India, Nigeria, Bangladesh, Egypt, the
 * Philippines and Kenya get their own pages). Paths /countries and /countries/<slug>, only in English (primary),
 * German and Russian: /en/countries/pakistan … The other site languages answer 404 there (no machine copies), and
 * hreflang / the sitemap list exactly these three languages. Content: data.ts (facts), texts.ts (copy).
 * Served by GET /api/countries (SSR query key 'countries'); head, status, sitemap and crawler body in seo.ts.
 */

export { COUNTRY_FACTS, COUNTRY_PAGE_LOCALES, COUNTRY_PAGES_CHECKED, COUNTRY_PAGES_PUBLISHED, isCountryPageLocale, type CountryPageLocale };

export const COUNTRIES_HUB_PATH = '/countries';
export const countryPagePath = (slug: string) => `${COUNTRIES_HUB_PATH}/${slug}`;
/** Slug of a /countries/<slug> path (no check that the country exists). */
export const countryPathSlug = (path: string) => /^\/countries\/([^/]+)$/.exec(path)?.[1] ?? null;
export const isCountryPath = (path: string) => path === COUNTRIES_HUB_PATH || !!countryPathSlug(path);

const fill = (s: string, c: CountryFacts, lng: CountryPageLocale) => s.replaceAll('{country}', c.name[lng]).replaceAll('{inCountry}', c.inName[lng]);

export interface CountryPageDto {
  slug: string;
  code: string;
  name: string;
  title: string;
  description: string;
  h1: string;
  intro: string;
  note: string;
  missionsIntro: string;
  missions: { kind: 'EMBASSY' | 'CONSULATE'; label: string; city: string }[];
  tz: string;
  passportExample: string;
  sections: Section[];
  faq: { q: string; a: string }[];
  labels: Record<string, string>;
  sources: { label: string; href: string }[];
  others: { slug: string; name: string; path: string }[];
  checked: string;
  locales: readonly CountryPageLocale[];
}

const others = (lng: CountryPageLocale, except?: string) => COUNTRY_FACTS.filter((c) => c.slug !== except).map((c) => ({ slug: c.slug, name: c.name[lng], path: countryPagePath(c.slug) }));

/** One country page in a page language, null for an unknown slug or a language without the copy. */
export const countryPage = (slug: string, lng: string): CountryPageDto | null => {
  const c = countryFactsBySlug(slug);
  if (!c || !isCountryPageLocale(lng)) return null;
  const t = COUNTRY_COPY[lng];
  const f = (s: string) => fill(s, c, lng);
  return {
    slug: c.slug,
    code: c.code,
    name: c.name[lng],
    title: f(t.page.title),
    description: f(t.page.description),
    h1: f(t.page.h1),
    intro: f(t.page.intro),
    note: c.note[lng],
    missionsIntro: t.missionsIntro,
    missions: c.missions.map((m) => ({ kind: m.kind, label: `${m.kind === 'EMBASSY' ? t.labels.embassy : t.labels.consulate} ${m.city[lng]}`, city: m.city[lng] })),
    tz: c.tz,
    passportExample: c.passportExample,
    sections: t.sections,
    faq: t.faq.map((x) => ({ q: f(x.q), a: f(x.a) })),
    labels: Object.fromEntries(Object.entries(t.labels).map(([k, v]) => [k, f(v)])),
    sources: COUNTRY_SOURCES,
    others: others(lng, c.slug),
    checked: COUNTRY_PAGES_CHECKED,
    locales: COUNTRY_PAGE_LOCALES,
  };
};

/** The hub (/countries) in a page language, null in a language without the copy. */
export const countriesHub = (lng: string) => {
  if (!isCountryPageLocale(lng)) return null;
  const t = COUNTRY_COPY[lng];
  return { ...t.hub, items: others(lng), labels: { disclaimer: t.labels.disclaimer, register: t.labels.register, sources: t.labels.sources }, sources: COUNTRY_SOURCES, checked: COUNTRY_PAGES_CHECKED, locales: COUNTRY_PAGE_LOCALES };
};

/** Every public path of the section (sitemap, prerender); none while the pages are hidden. */
export const countryPaths = (published = COUNTRY_PAGES_PUBLISHED) => (published ? [COUNTRIES_HUB_PATH, ...COUNTRY_FACTS.map((c) => countryPagePath(c.slug))] : []);
