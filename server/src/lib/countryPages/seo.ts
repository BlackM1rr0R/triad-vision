import { SITE_NAME, STATIC_PAGES, textIn, type SeoLocale } from '../seoCatalogue.js';
import { escapeHtml as e, faqPageLd, pageUrl, truncate, type ResolvedPage } from '../seo.js';
import { COUNTRIES_HUB_PATH, COUNTRY_PAGE_LOCALES, COUNTRY_PAGES_CHECKED, COUNTRY_PAGES_PUBLISHED, countriesHub, countryPage, countryPathSlug, isCountryPageLocale } from './index.js';

/**
 * SEO of the "International candidates" pages for lib/seo.ts (head, status, sitemap) and lib/seoBody.ts (crawler
 * body). Only en / de / ru exist: hreflang lists exactly those, x-default is the English URL; other languages 404.
 */

const TITLE_MAX = 60;
const DESCRIPTION_MAX = 155;
const LASTMOD = new Date(`${COUNTRY_PAGES_CHECKED}T00:00:00.000Z`);

const fitTitle = (t: string) => {
  const withSuffix = `${t} | ${SITE_NAME}`;
  return withSuffix.length <= TITLE_MAX ? withSuffix : truncate(t, TITLE_MAX);
};
const alternates = (path: string): Partial<Record<SeoLocale, string>> => Object.fromEntries(COUNTRY_PAGE_LOCALES.map((l) => [l, path]));
const homeName = (lng: SeoLocale) => (STATIC_PAGES['/'] ? textIn(STATIC_PAGES['/'].name, lng) : 'Home');

/** Head data: a ResolvedPage, 'missing' for a /countries path without a page in that language, null for other paths. */
export const countryResolve = (path: string, lng: SeoLocale, url: string): ResolvedPage | 'missing' | null => {
  const slug = countryPathSlug(path);
  if (path !== COUNTRIES_HUB_PATH && !slug) return null;
  if (!COUNTRY_PAGES_PUBLISHED) return 'missing';
  const home = { name: homeName(lng), path: '/' };
  const hub = countriesHub(lng);
  if (!hub) return 'missing';
  if (!slug) {
    return {
      title: fitTitle(hub.title),
      description: truncate(hub.description, DESCRIPTION_MAX),
      index: true,
      image: null,
      ogType: 'website',
      crumbs: [home, { name: hub.nav, path }],
      alternates: alternates(path),
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: hub.h1,
          numberOfItems: hub.items.length,
          itemListElement: hub.items.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, url: pageUrl(c.path, lng) })),
        },
      ],
      extraMeta: [],
    };
  }
  const page = countryPage(slug, lng);
  if (!page) return 'missing';
  const faq = faqPageLd(page.faq, lng);
  return {
    title: fitTitle(page.title),
    description: truncate(page.description, DESCRIPTION_MAX),
    index: true,
    image: null,
    ogType: 'article',
    crumbs: [home, { name: hub.nav, path: COUNTRIES_HUB_PATH }, { name: page.name, path }],
    alternates: alternates(path),
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: truncate(page.h1, 110),
        description: page.description,
        inLanguage: lng,
        dateModified: LASTMOD.toISOString(),
        mainEntityOfPage: { '@type': 'WebPage', '@id': url },
        about: { '@type': 'Country', name: page.name },
        author: { '@type': 'Organization', name: SITE_NAME },
        publisher: { '@id': `${new URL(url).origin}/#organization` },
      },
      ...(faq ? [faq] : []),
    ],
    extraMeta: [['article:modified_time', LASTMOD.toISOString()]],
  };
};

/** HTTP status (null: not a /countries path). */
export const countryStatus = (path: string, lng: SeoLocale, published = COUNTRY_PAGES_PUBLISHED): 200 | 404 | null => {
  const slug = countryPathSlug(path);
  if (!published && (slug || path === COUNTRIES_HUB_PATH)) return 404;
  if (path === COUNTRIES_HUB_PATH) return isCountryPageLocale(lng) ? 200 : 404;
  if (!slug) return null;
  return countryPage(slug, lng) ? 200 : 404;
};

export const COUNTRY_LASTMOD = LASTMOD;

type Link = (path: string, text: string) => string;

/** Crawler body of a /countries page (null: not one, or no copy in that language). */
export const countryBody = (path: string, lng: SeoLocale, link: Link): string[] | null => {
  const slug = countryPathSlug(path);
  if (path !== COUNTRIES_HUB_PATH && !slug) return null;
  if (!COUNTRY_PAGES_PUBLISHED) return null;
  const hub = countriesHub(lng);
  if (!hub) return null;
  if (!slug) {
    return [`<h1>${e(hub.h1)}</h1>`, `<p>${e(hub.intro)}</p>`, `<h2>${e(hub.choose)}</h2>`, `<ul>${hub.items.map((c) => `<li>${link(c.path, c.name)}</li>`).join('')}</ul>`, `<p>${e(hub.labels.disclaimer)}</p>`];
  }
  const p = countryPage(slug, lng);
  if (!p) return null;
  return [
    `<h1>${e(p.h1)}</h1>`,
    `<p>${e(p.intro)}</p>`,
    `<h2>${e(p.labels.missions)}</h2>`,
    `<p>${e(p.note)}</p>`,
    `<ul>${p.missions.map((m) => `<li>${e(m.label)}</li>`).join('')}</ul>`,
    ...p.sections.map((s) => `<h2>${e(s.heading)}</h2>${s.paragraphs.map((x) => `<p>${e(x)}</p>`).join('')}${s.bullets ? `<ul>${s.bullets.map((b) => `<li>${e(b)}</li>`).join('')}</ul>` : ''}`),
    `<h2>${e(p.labels.faq)}</h2>${p.faq.map((f) => `<h3>${e(f.q)}</h3><p>${e(f.a)}</p>`).join('')}`,
    `<p>${e(p.labels.disclaimer)}</p>`,
    `<h2>${e(p.labels.otherCountries)}</h2><ul>${p.others.map((o) => `<li>${link(o.path, o.name)}</li>`).join('')}</ul>`,
  ];
};
