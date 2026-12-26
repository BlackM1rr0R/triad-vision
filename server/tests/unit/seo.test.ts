import { readFileSync } from 'node:fs';
import { glossarySitemapPaths } from '../../src/lib/glossary/seo.js';
import { describe, expect, it } from 'vitest';
import {
  escapeHtml,
  isKnownRoute,
  isPrivatePath,
  jobHiringOrganization,
  jobPostingLd,
  localBusinessLd,
  normalizePath,
  organizationLd,
  padDescription,
  pageStatus,
  pageUrl,
  parseLocale,
  parseOpeningHours,
  pick,
  renderHead,
  renderRobots,
  renderRss,
  renderSitemap,
  renderSitemapFile,
  renderSitemapGroup,
  renderSitemapIndex,
  resolvePage,
  safeJsonLd,
  splitLocalePath,
  truncate,
  type SeoData,
} from '../../src/lib/seo.js';
import { GENERIC_META, SEO_LOCALES, SITE_NAME, SITEMAP_STATIC, STATIC_PAGES, textIn } from '../../src/lib/seoCatalogue.js';
import { renderBody } from '../../src/lib/seoBody.js';
import { careerSitemapPaths } from '../../src/lib/careerPages/seo.js';
import { CAREER_LOCALES } from '../../src/lib/careerPages/index.js';
import { COUNTRY_PAGE_LOCALES, countryPaths } from '../../src/lib/countryPages/index.js';
import type { GuideRow } from '../../src/lib/guides/service.js';

const ORIGIN = 'http://localhost:5173';
const l10n = (base: string) => ({ az: `${base} az`, de: `${base} de`, en: `${base} en`, ru: `${base} ru` });

const emptyData = (over: Partial<SeoData> = {}): SeoData => ({
  visas: [],
  services: [],
  posts: [],
  faqs: [],
  jobs: [],
  settings: {},
  rating: null,
  ...over,
});

const job = (over: Partial<SeoData['jobs'][number]> = {}): SeoData['jobs'][number] => ({
  slug: 'lkw-hamburg',
  title: l10n('Driver'),
  description: l10n('Line one\n\nLine two'),
  requirements: { de: ['CE'] },
  benefits: null,
  city: 'Hamburg',
  employmentType: 'FULL_TIME',
  salaryMin: 2800,
  salaryMax: 3400,
  positions: 2,
  showCompany: false,
  publishedAt: new Date('2026-10-01T00:00:00Z'),
  closesAt: new Date(Date.now() + 86_400_000),
  createdAt: new Date('2026-09-30T00:00:00Z'),
  updatedAt: new Date('2026-10-02T00:00:00Z'),
  company: { name: 'Hidden GmbH', website: 'https://hidden.example' },
  ...over,
});

const guide = (over: Partial<GuideRow> = {}): GuideRow => ({
  id: `g-${over.locale ?? 'az'}`,
  key: 'chancenkarte',
  locale: 'az',
  slug: 'almaniya-imkan-karti',
  title: 'İmkan Kartı 2026',
  description: 'Almaniya İmkan Kartı haqqında ətraflı bələdçi: şərtlər, xallar və müraciət qaydası.',
  body: '## Şərtlər\n\nMətn [konsultasiya](/booking) və [Mavi Kart](guide:blue-card).\n\n| A | B |\n|---|---|\n| 1 | 2 |',
  faq: [{ q: 'Sual?', a: 'Cavab.' }],
  published: true,
  createdAt: new Date('2026-10-01T00:00:00Z'),
  updatedAt: new Date('2026-10-20T00:00:00Z'),
  ...over,
});

/** All JSON-LD blocks of a head fragment, parsed. */
const ldBlocks = (html: string) =>
  [...html.matchAll(/<script data-seo type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

describe('SEO catalogue', () => {
  it('has titles ≤ 60 and descriptions ≤ 155 characters in every language (tr / uk included)', () => {
    for (const [path, page] of Object.entries(STATIC_PAGES)) {
      for (const l of SEO_LOCALES) {
        const title = page.fullTitle ? textIn(page.title, l) : `${textIn(page.title, l)} | ${SITE_NAME}`;
        expect(title.length, `${path} ${l} title`).toBeLessThanOrEqual(60);
        expect(textIn(page.description, l).length, `${path} ${l} description`).toBeLessThanOrEqual(155);
        expect(textIn(page.description, l).length, `${path} ${l} description`).toBeGreaterThan(30);
        expect(textIn(page.name, l)).toBeTruthy();
      }
    }
    for (const l of SEO_LOCALES) expect(textIn(GENERIC_META.title, l).length).toBeLessThanOrEqual(60);
  });

  it('has hand-written Turkish and Ukrainian texts for the core pages', () => {
    for (const p of ['/', '/visas', '/jobs', '/guides', '/chancenkarte-calculator', '/blue-card-check', '/contact']) {
      expect(STATIC_PAGES[p].title.tr, p).toBeTruthy();
      expect(STATIC_PAGES[p].description.uk, p).toBeTruthy();
    }
  });

  it('lists every public static route in the sitemap', () => {
    expect(SITEMAP_STATIC).toEqual(
      expect.arrayContaining([
        '/', '/about', '/services', '/visas', '/partners', '/stories', '/ausbildung', '/eligibility', '/faq', '/news',
        '/contact', '/cooperation', '/jobs', '/booking', '/impressum', '/privacy', '/accessibility', '/guides',
        '/chancenkarte-calculator', '/blue-card-check',
        '/tools', '/for-workers', '/for-employers',
      ]),
    );
    expect(SITEMAP_STATIC).not.toContain('/login');
  });

  it('has hand-written texts in all six languages for the tools hub and the audience pages', () => {
    for (const p of ['/tools', '/for-workers', '/for-employers']) {
      for (const l of SEO_LOCALES) {
        expect(STATIC_PAGES[p].name[l], `${p} ${l}`).toBeTruthy();
        expect(STATIC_PAGES[p].title[l], `${p} ${l}`).toBeTruthy();
        expect(STATIC_PAGES[p].description[l], `${p} ${l}`).toBeTruthy();
      }
    }
  });
});

describe('helpers', () => {
  it('escapes HTML', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });

  it('serialises JSON-LD that cannot break out of its script block and still parses', () => {
    const data = { name: '</script><script>alert(1)</script><!--tv:x:tv--> {{ .Req }} &  ', n: { a: [1] } };
    const out = safeJsonLd(data);
    expect(out).not.toMatch(/<|>|&|\{\{/);
    expect(out).not.toContain(String.fromCharCode(0x2028));
    expect(out.startsWith('{"name"')).toBe(true);
    expect(JSON.parse(out)).toEqual(data);
  });

  it('truncates on a word boundary', () => {
    expect(truncate('short text', 20)).toBe('short text');
    const t = truncate('one two three four five six seven eight nine ten', 20);
    expect(t.length).toBeLessThanOrEqual(20);
    expect(t).toBe('one two three four…');
    expect(truncate('  many   spaces\n\nhere ', 50)).toBe('many spaces here');
  });

  it('normalises paths and locales', () => {
    expect(normalizePath('/visas/lkw/')).toBe('/visas/lkw');
    expect(normalizePath('//visas//x?y=1#z')).toBe('/visas/x');
    expect(normalizePath('/')).toBe('/');
    expect(normalizePath('http://evil')).toBe('/');
    expect(normalizePath(undefined)).toBe('/');
    expect(normalizePath(['/a'])).toBe('/');
    expect(normalizePath('/%E2%82%AC')).toBe('/€');
    expect(normalizePath('/%E0%A4%A')).toBe('/%E0%A4%A');
    expect(parseLocale('de')).toBe('de');
    expect(parseLocale('tr')).toBe('tr');
    expect(parseLocale('uk')).toBe('uk');
    expect(parseLocale('fr')).toBeNull();
    expect(parseLocale(['de'])).toBeNull();
  });

  it('splits the language prefix off a path (az has none)', () => {
    expect(splitLocalePath('/de/visas/x')).toEqual({ lng: 'de', path: '/visas/x' });
    expect(splitLocalePath('/tr')).toEqual({ lng: 'tr', path: '/' });
    expect(splitLocalePath('/uk/')).toEqual({ lng: 'uk', path: '/' });
    expect(splitLocalePath('/visas')).toEqual({ lng: null, path: '/visas' });
    expect(splitLocalePath('/az/visas')).toEqual({ lng: null, path: '/az/visas' });
    expect(splitLocalePath('/deutsch')).toEqual({ lng: null, path: '/deutsch' });
  });

  it('builds language URLs with path prefixes (root = az = x-default)', () => {
    expect(pageUrl('/', null)).toBe(`${ORIGIN}/`);
    expect(pageUrl('/', 'az')).toBe(`${ORIGIN}/`);
    expect(pageUrl('/', 'de')).toBe(`${ORIGIN}/de`);
    expect(pageUrl('/faq', 'de')).toBe(`${ORIGIN}/de/faq`);
    expect(pageUrl('/faq', 'uk')).toBe(`${ORIGIN}/uk/faq`);
    expect(pageUrl('/news/ü', null)).toBe(`${ORIGIN}/news/%C3%BC`);
  });

  it('picks a language with fallbacks (tr / uk read English)', () => {
    expect(pick({ az: 'A', de: 'D' }, 'de')).toBe('D');
    expect(pick({ az: 'A', de: '' }, 'de')).toBe('A');
    expect(pick({ ru: 'R' }, 'en')).toBe('R');
    expect(pick({ az: 'A', en: 'E' }, 'tr')).toBe('E');
    expect(pick({ az: 'A', en: '' }, 'uk')).toBe('A');
    expect(pick(null, 'en')).toBe('');
    expect(pick('plain', 'en')).toBe('plain');
  });

  it('recognises private areas on segment boundaries', () => {
    for (const p of ['/admin', '/admin/cases', '/account/profile', '/company/vacancies', '/booking/manage', '/review', '/login/2fa', '/reset-password', '/verify-email', '/agent/x', '/partner']) {
      expect(isPrivatePath(p), p).toBe(true);
    }
    for (const p of ['/', '/booking', '/login', '/companyx', '/jobs', '/reviews-info', '/guides']) expect(isPrivatePath(p), p).toBe(false);
  });

  it('parses opening hours from the English contact text', () => {
    expect(parseOpeningHours('Mon – Fri, 09:00 – 18:00')).toEqual({ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: '09:00', closes: '18:00' });
    expect(parseOpeningHours('by appointment')).toBeNull();
  });
});

describe('renderHead', () => {
  it('describes the root URL in az with a self canonical and the full hreflang set (6 languages + x-default)', () => {
    const html = renderHead('/faq', null, emptyData());
    expect(html).toContain(`<title data-seo>${STATIC_PAGES['/faq'].title.az} | Triad Vision</title>`);
    expect(html).toContain(`<link data-seo rel="canonical" href="${ORIGIN}/faq">`);
    expect(html).toContain(`hreflang="az" href="${ORIGIN}/faq"`);
    for (const l of ['de', 'en', 'ru', 'tr', 'uk']) expect(html).toContain(`hreflang="${l}" href="${ORIGIN}/${l}/faq"`);
    expect(html).toContain(`hreflang="x-default" href="${ORIGIN}/faq"`);
    expect(html).toContain('content="az_AZ"');
    expect(html).toContain('name="robots" content="index, follow');
    expect(html).toContain(`type="application/rss+xml"`);
    expect(html.match(/<title/g)).toHaveLength(1);
  });

  it('takes the language from the path prefix: text, canonical, og:url, og:locale and breadcrumbs', () => {
    const html = renderHead('/ru/about/', null, emptyData());
    expect(html).toContain(`<title data-seo>${STATIC_PAGES['/about'].title.ru} | Triad Vision</title>`);
    expect(html).toContain(`rel="canonical" href="${ORIGIN}/ru/about"`);
    expect(html).toContain(`property="og:url" content="${ORIGIN}/ru/about"`);
    expect(html).toContain('property="og:locale" content="ru_RU"');
    expect(html).toContain('property="og:locale:alternate" content="tr_TR"');
    const crumbs = ldBlocks(html).find((b) => b['@type'] === 'BreadcrumbList');
    expect(crumbs.itemListElement.map((i: { item: string }) => i.item)).toEqual([`${ORIGIN}/ru`, `${ORIGIN}/ru/about`]);
  });

  it('renders Turkish and Ukrainian pages (catalogue text, English CMS fallback, tr_TR / uk_UA)', () => {
    const tr = renderHead('/tr/visas', null, emptyData());
    expect(tr).toContain(`<title data-seo>${STATIC_PAGES['/visas'].title.tr} | Triad Vision</title>`);
    expect(tr).toContain('property="og:locale" content="tr_TR"');
    const data = emptyData({ visas: [{ slug: 'x', title: { az: 'Viza', en: 'Visa EN' }, summary: { az: 'Xülasə', en: 'Summary EN' }, image: '', updatedAt: new Date() }] });
    const uk = renderHead('/uk/visas/x', null, data);
    expect(uk).toContain('<title data-seo>Visa EN: work and visa in Germany | Triad Vision</title>');
    expect(uk).toContain('property="og:locale" content="uk_UA"');
    // The Ukrainian URL shows the English text: canonical to the English page, no hreflang of its own.
    expect(uk).toContain(`rel="canonical" href="${ORIGIN}/en/visas/x"`);
    expect(uk).not.toContain('hreflang');
  });

  it('lists only the languages a CMS item is written in (hreflang, canonical, sitemap)', () => {
    const data = emptyData({ visas: [{ slug: 'x', title: { az: 'Viza', de: 'Visum', en: 'Visa' }, summary: {}, image: '', updatedAt: new Date() }] });
    const de = renderHead('/de/visas/x', null, data);
    expect(de).toContain(`rel="canonical" href="${ORIGIN}/de/visas/x"`);
    for (const [l, href] of [['az', '/visas/x'], ['de', '/de/visas/x'], ['en', '/en/visas/x'], ['x-default', '/visas/x']]) {
      expect(de).toContain(`hreflang="${l}" href="${ORIGIN}${href}"`);
    }
    expect(de).not.toContain('hreflang="ru"');
    expect(de).not.toContain('hreflang="tr"');
    // Russian falls back to the az text: canonical to the root URL.
    expect(renderHead('/ru/visas/x', null, data)).toContain(`rel="canonical" href="${ORIGIN}/visas/x"`);
    const xml = renderSitemapGroup(data, 'content');
    expect(xml.match(/<url>/g)).toHaveLength(3);
    expect(xml).not.toContain('/ru/visas/x');
    expect(xml).not.toContain('/tr/visas/x');
    // Fully translated items keep all six languages.
    const full = emptyData({ visas: [{ slug: 'y', title: Object.fromEntries(SEO_LOCALES.map((l) => [l, `V ${l}`])), summary: {}, image: '', updatedAt: new Date() }] });
    expect(renderSitemapGroup(full, 'content').match(/<url>/g)).toHaveLength(6);
  });

  it('still honours a legacy ?lng= on unprefixed paths (canonical points to the prefixed URL)', () => {
    const html = renderHead('/faq', 'de', emptyData());
    expect(html).toContain(`rel="canonical" href="${ORIGIN}/de/faq"`);
    expect(html).toContain(STATIC_PAGES['/faq'].title.de);
  });

  it('adds WebSite and the offices (ProfessionalService) on the home page', () => {
    const settings = { contact: { phone: '+994 1', hours: { en: 'Mon – Fri, 09:00 – 18:00' }, offices: [{ city: { az: 'Bakı', en: 'Baku' }, address: 'Nizami 96', lat: 40.3, lng: 49.8 }] } };
    const types = ldBlocks(renderHead('/en', null, emptyData({ settings }))).map((b) => b['@type']);
    expect(types).toEqual(['Organization', 'WebSite', 'WebPage', 'ProfessionalService']);
  });

  it('marks private and unknown paths noindex without canonical or hreflang', () => {
    for (const p of ['/admin/cases', '/account', '/does-not-exist', '/visas/missing', '/de/account', '/guides/missing']) {
      const html = renderHead(p, 'de', emptyData());
      expect(html, p).toContain('content="noindex, nofollow"');
      expect(html, p).not.toContain('rel="canonical"');
      expect(html, p).not.toContain('hreflang');
      expect(ldBlocks(html).map((b) => b['@type']), p).toEqual(['Organization']);
    }
  });

  it('escapes database text in tags', () => {
    const data = emptyData({
      visas: [{ slug: 'x', title: { az: '<b>"Visa"</b>' }, summary: { az: `It's <script>` }, image: 'data:image/png;base64,AA', updatedAt: new Date() }],
    });
    const html = renderHead('/visas/x', null, data);
    expect(html).toContain('&lt;b&gt;&quot;Visa&quot;&lt;/b&gt;: Almaniyada iş və viza | Triad Vision');
    expect(html).toContain('content="It&#39;s &lt;script&gt;. Tələblər, sənədlər');
    expect(html).not.toContain('<b>');
    // data: URIs are not usable as og:image; the generated title card is used instead.
    expect(html).toContain(`property="og:image" content="${ORIGIN}/og/visas/az/x.png"`);
  });

  it('keeps generated titles within 60 characters', () => {
    const long = 'A very long visa title that goes on and on and on and on and on and on';
    const data = emptyData({ visas: [{ slug: 'x', title: { az: long }, summary: { az: long.repeat(5) }, image: '/uploads/public/v.jpg', updatedAt: new Date() }] });
    const html = renderHead('/visas/x', null, data);
    const title = /<title data-seo>([^<]*)<\/title>/.exec(html)![1];
    expect(title.length).toBeLessThanOrEqual(60);
    expect(title.endsWith('… | Triad Vision')).toBe(true);
    const desc = /name="description" content="([^"]*)"/.exec(html)![1];
    expect(desc.length).toBeLessThanOrEqual(155);
    expect(html).toContain(`property="og:image" content="${ORIGIN}/uploads/public/v.jpg"`);
  });

  it('uses the per-item SEO overrides and honours noindex', () => {
    const data = emptyData({
      posts: [
        {
          slug: 'p',
          title: l10n('Post'),
          excerpt: l10n('Excerpt'),
          cover: '',
          publishedAt: new Date('2026-01-01T00:00:00Z'),
          updatedAt: new Date('2026-02-01T00:00:00Z'),
          seoTitle: { az: 'Öz SEO başlığı', de: '' },
          seoDescription: { de: 'Eigene Beschreibung' },
          ogImage: 'https://cdn.example/og.png',
        },
        { slug: 'hidden', title: l10n('Hidden'), excerpt: l10n('E'), cover: '', publishedAt: new Date(), updatedAt: new Date(), noindex: true },
      ],
    });
    const az = renderHead('/news/p', null, data);
    expect(az).toContain('<title data-seo>Öz SEO başlığı</title>');
    expect(az).toContain('property="og:image" content="https://cdn.example/og.png"');
    const de = renderHead('/de/news/p', null, data);
    expect(de).toContain('<title data-seo>Öz SEO başlığı</title>'); // empty de override → az override
    expect(de).toContain('name="description" content="Eigene Beschreibung"');
    const article = ldBlocks(de).find((b) => b['@type'] === 'NewsArticle');
    expect(article.dateModified).toBe('2026-02-01T00:00:00.000Z');
    expect(renderHead('/news/hidden', null, data)).toContain('content="noindex, nofollow"');
  });

  it('describes guides with per-language alternates, Article (dateModified) and FAQPage', () => {
    const guides = [guide(), guide({ locale: 'tr', slug: 'almanya-firsat-karti', title: 'Fırsat Kartı 2026' }), guide({ key: 'blue-card', slug: 'mavi-kart', title: 'Mavi Kart' })];
    const html = renderHead('/tr/guides/almanya-firsat-karti', null, emptyData({ guides }));
    expect(html).toContain('<title data-seo>Fırsat Kartı 2026 | Triad Vision</title>');
    expect(html).toContain(`rel="canonical" href="${ORIGIN}/tr/guides/almanya-firsat-karti"`);
    expect(html).toContain(`hreflang="az" href="${ORIGIN}/guides/almaniya-imkan-karti"`);
    expect(html).toContain(`hreflang="x-default" href="${ORIGIN}/guides/almaniya-imkan-karti"`);
    expect(html).not.toContain('hreflang="de"');
    expect(html).toContain(`property="og:image" content="${ORIGIN}/og/guides/tr/almanya-firsat-karti.png"`);
    const types = ldBlocks(html).map((b) => b['@type']);
    expect(types).toEqual(['Organization', 'BreadcrumbList', 'Article', 'FAQPage']);
    expect(ldBlocks(html)[2].dateModified).toBe('2026-10-20T00:00:00.000Z');
    // A slug of another language does not resolve.
    expect(renderHead('/de/guides/almanya-firsat-karti', null, emptyData({ guides }))).toContain('noindex');
  });

  it('adds WebApplication JSON-LD on the interactive tools', () => {
    const types = ldBlocks(renderHead('/de/blue-card-check', null, emptyData())).map((b) => b['@type']);
    expect(types).toContain('WebApplication');
  });

  it('describes the tools hub with an ItemList of the tool pages in that language', () => {
    const list = ldBlocks(renderHead('/de/tools', null, emptyData())).find((b) => b['@type'] === 'ItemList') as { itemListElement: { url: string; position: number }[] } | undefined;
    expect(list).toBeTruthy();
    expect(list!.itemListElement[0].position).toBe(1);
    expect(list!.itemListElement.map((i) => i.url)).toContain(`${ORIGIN}/de/blue-card-check`);
    // Tool pages sit under the hub in breadcrumbs.
    const crumbs = ldBlocks(renderHead('/de/salary-calculator', null, emptyData())).find((b) => b['@type'] === 'BreadcrumbList');
    expect(crumbs.itemListElement.map((i: { item: string }) => i.item)).toEqual([`${ORIGIN}/de`, `${ORIGIN}/de/tools`, `${ORIGIN}/de/salary-calculator`]);
  });

  it('gives landing pages one language: canonical in that language, no hreflang', () => {
    const data = emptyData({ landings: [{ slug: 'promo', locale: 'de', title: 'Promo', seoTitle: null, seoDescription: 'Kurz', ogImage: null, heroImage: null, heroSubtitle: null, updatedAt: new Date() }] });
    const html = renderHead('/l/promo', null, data);
    expect(html).toContain(`rel="canonical" href="${ORIGIN}/de/l/promo"`);
    expect(html).not.toContain('hreflang=');
  });
});

describe('JSON-LD builders', () => {
  it('builds a JobPosting with Triad Vision as the hiring organisation (agency; the employer stays hidden)', () => {
    const ld = jobPostingLd(job(), 'de', `${ORIGIN}/de/jobs/lkw-hamburg`);
    expect(ld).toMatchObject({
      '@type': 'JobPosting',
      title: 'Driver de',
      datePosted: '2026-10-01T00:00:00.000Z',
      employmentType: 'FULL_TIME',
      hiringOrganization: { '@type': 'Organization', name: 'Triad Vision', sameAs: `${ORIGIN}/`, logo: `${ORIGIN}/logo-512.png` },
      identifier: { '@type': 'PropertyValue', name: 'Triad Vision', value: 'lkw-hamburg' },
      jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: 'Hamburg', addressRegion: 'Hamburg', addressCountry: 'DE' } },
      baseSalary: { '@type': 'MonetaryAmount', currency: 'EUR', value: { minValue: 2800, maxValue: 3400, unitText: 'MONTH' } },
      directApply: true,
    });
    expect(ld.description).toBe('<p>Line one</p><p>Line two de</p><p><strong>Anforderungen</strong></p><ul><li>CE</li></ul>');
    expect(JSON.stringify(ld)).not.toContain('Hidden GmbH');
    expect(ld.hiringOrganization).toEqual(jobHiringOrganization());
    expect(ld.validThrough).toBeDefined();
    // Region from the city (names and aliases of the budget city data); unknown places get none.
    expect(jobPostingLd(job({ city: 'Munich' }), 'en', 'u').jobLocation).toMatchObject({ address: { addressRegion: 'Bayern' } });
    expect(jobPostingLd(job({ city: 'Mörfelden-Walldorf' }), 'en', 'u').jobLocation).toMatchObject({ address: { addressRegion: 'Hessen' } });
    expect((jobPostingLd(job({ city: 'Nowhere' }), 'en', 'u').jobLocation as { address: object }).address).not.toHaveProperty('addressRegion');
  });

  it('never names the employer (even with showCompany) and maps employment types and salaries', () => {
    const shown = jobPostingLd(job({ showCompany: true, employmentType: 'SEASONAL', salaryMax: null, closesAt: null }), 'en', 'u');
    expect(shown.hiringOrganization).toEqual(jobHiringOrganization());
    expect(JSON.stringify(shown)).not.toContain('Hidden GmbH');
    expect(shown.employmentType).toBe('TEMPORARY');
    expect(shown.baseSalary).toMatchObject({ value: { value: 2800, unitText: 'MONTH' } });
    expect(shown.validThrough).toBeUndefined();
    expect(jobPostingLd(job({ employmentType: 'AUSBILDUNG' }), 'en', 'u').employmentType).toEqual(['FULL_TIME', 'OTHER']);
    expect(jobPostingLd(job({ salaryMin: null, salaryMax: null }), 'en', 'u').baseSalary).toBeUndefined();
    const desc = jobPostingLd(job({ description: { en: '<img src=x onerror=alert(1)>' }, requirements: null }), 'en', 'u').description;
    expect(desc).toBe('<p>&lt;img src=x onerror=alert(1)&gt;</p>');
    expect(jobPostingLd(job({ requirements: { en: ['B1'] } }), 'tr', 'u').description).toContain('Aranan nitelikler');
  });

  it('JobPosting carries every field Google requires and never leaks the employer', () => {
    const ld = jobPostingLd(job({ showCompany: true }), 'ru', `${ORIGIN}/ru/jobs/lkw-hamburg`) as Record<string, any>;
    for (const f of ['title', 'description', 'datePosted', 'hiringOrganization', 'jobLocation', 'identifier', 'validThrough', 'employmentType', 'baseSalary']) expect(ld[f], f).toBeDefined();
    expect(ld.hiringOrganization).toMatchObject({ '@type': 'Organization', name: 'Triad Vision', sameAs: expect.stringMatching(/^https?:\/\//), logo: expect.stringMatching(/logo-512\.png$/) });
    expect(ld.jobLocation.address.addressCountry).toBe('DE');
    expect(ld.directApply).toBe(true);
    expect(ld.baseSalary.value.unitText).toBe('MONTH');
    expect(new Date(ld.validThrough).getTime()).toBeGreaterThan(new Date(ld.datePosted).getTime());
    expect(JSON.stringify(ld)).not.toMatch(/Hidden GmbH|hidden\.example/);
  });

  it('JobPosting stays valid for a vacancy without company, city, salary or closing date', () => {
    const ld = jobPostingLd(job({ company: null, city: null, salaryMin: null, salaryMax: null, closesAt: null }), 'de', `${ORIGIN}/de/jobs/lkw-hamburg`) as Record<string, any>;
    expect(ld.hiringOrganization).toMatchObject({ '@type': 'Organization', name: 'Triad Vision' });
    expect(ld.jobLocation.address).toEqual({ '@type': 'PostalAddress', addressCountry: 'DE' });
    // No invented values: Google wants validThrough left out when there is no closing date, and no baseSalary without one.
    expect(ld).not.toHaveProperty('validThrough');
    expect(ld).not.toHaveProperty('baseSalary');
    expect(ld.employmentType).toBe('FULL_TIME');
    expect(ld.directApply).toBe(true);
  });

  it('builds the Organization from settings and never adds a (self-serving) AggregateRating', () => {
    const settings = {
      contact: { phone: '+49 1', email: 'info@x.de', offices: [{ city: { en: 'Berlin', de: 'Berlin' }, address: 'Str. 1' }] },
      social: { instagram: 'https://instagram.com/x', bad: 'javascript:alert(1)', empty: '' },
      legal: { companyName: 'Triad Vision GmbH' },
    };
    const org = organizationLd(emptyData({ settings }), 'de');
    expect(org).toMatchObject({
      '@type': 'Organization',
      legalName: 'Triad Vision GmbH',
      telephone: '+49 1',
      contactPoint: [{ '@type': 'ContactPoint', telephone: '+49 1', email: 'info@x.de' }],
      address: [{ streetAddress: 'Str. 1', addressLocality: 'Berlin' }],
      sameAs: ['https://instagram.com/x'],
      logo: { '@type': 'ImageObject', url: `${ORIGIN}/logo-512.png` },
    });
    expect(org.aggregateRating).toBeUndefined();
    const rated = emptyData({ rating: { count: 30, average: 4.7 }, settings });
    expect(organizationLd(rated, 'az').aggregateRating).toBeUndefined();
    expect(localBusinessLd(rated, 'az')[0]).not.toHaveProperty('aggregateRating');
  });

  it('builds one ProfessionalService per office with NAP, geo, hours and sameAs', () => {
    const settings = {
      contact: {
        phone: '+994 50 1',
        email: 'a@b.az',
        hours: { en: 'Mon – Fri, 09:00 – 18:00' },
        offices: [
          { city: { az: 'Bakı', en: 'Baku' }, address: 'Nizami küç. 96', lat: 40.37, lng: 49.86 },
          { city: { en: 'Berlin' }, address: 'Friedrichstraße 123, 10117 Berlin' },
        ],
      },
      social: { facebook: 'https://facebook.com/x' },
    };
    const [baku, berlin] = localBusinessLd(emptyData({ settings }), 'az');
    expect(baku).toMatchObject({
      '@type': 'ProfessionalService',
      name: 'Triad Vision — Bakı',
      telephone: '+994 50 1',
      address: { streetAddress: 'Nizami küç. 96', addressLocality: 'Baku', addressCountry: 'AZ' },
      geo: { latitude: 40.37, longitude: 49.86 },
      openingHoursSpecification: [{ opens: '09:00', closes: '18:00' }],
      sameAs: ['https://facebook.com/x'],
    });
    expect(berlin.address).toMatchObject({ addressCountry: 'DE' });
  });
});

describe('robots.txt, sitemaps and RSS', () => {
  it('disallows private areas and points to the sitemap index', () => {
    const txt = renderRobots();
    for (const d of ['/admin/', '/account$', '/company/', '/api/', '/booking/manage/', '/review?', '/verify-email$', '/login/2fa/', '/reset-password?', '/r/', '/__seo/']) {
      expect(txt).toContain(`Disallow: ${d}\n`);
    }
    expect(txt).toContain('User-agent: *\nAllow: /\n');
    // Every private area is matched on a segment boundary: "/partner" (portal) must not block /partners,
    // and "/r" (referral links) must not block /ru/… or /register.
    expect(txt).toContain('Disallow: /partner$\nDisallow: /partner/\nDisallow: /partner?\n');
    expect(txt).not.toMatch(/^Disallow: \/(partner|r|admin)$/m);
    expect(txt).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
  });

  it('lists one <url> per language with prefixed hreflang alternates and escapes XML', () => {
    const xml = renderSitemap(emptyData({ posts: [{ slug: 'a&b', title: {}, excerpt: {}, cover: '', publishedAt: new Date(), updatedAt: new Date('2026-10-01T00:00:00Z') }] }));
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    // + the glossary terms (static data, lib/glossary), every language.
    // + the career pages (lib/careerPages: Ausbildung occupations, metropolis city pages) in the six career languages.
    // + the international candidates pages (lib/countryPages) in en / de / ru.
    expect(xml.match(/<url>/g)).toHaveLength((SITEMAP_STATIC.length + 1 + glossarySitemapPaths().length) * 6 + careerSitemapPaths(emptyData()).length * CAREER_LOCALES.length + countryPaths().length * COUNTRY_PAGE_LOCALES.length);
    expect(xml).toContain(`<loc>${ORIGIN}/de/news/a&amp;b</loc>`);
    expect(xml).toContain(`<loc>${ORIGIN}/news/a&amp;b</loc>`);
    expect(xml).toContain(`hreflang="uk" href="${ORIGIN}/uk/news/a&amp;b"`);
    expect(xml).toContain(`hreflang="x-default" href="${ORIGIN}/news/a&amp;b"`);
    expect(xml).toContain('<lastmod>2026-10-01T00:00:00.000Z</lastmod>');
    expect(xml).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;)/);
  });

  it('leaves out expired jobs and noindex items, and adds image entries for covers', () => {
    const xml = renderSitemap(
      emptyData({
        jobs: [job({ slug: 'live' }), job({ slug: 'expired', closesAt: new Date(Date.now() - 1000) })],
        visas: [
          { slug: 'shown', title: l10n('V'), summary: {}, image: 'https://img.example/v.jpg', updatedAt: new Date() },
          { slug: 'secret', title: l10n('S'), summary: {}, image: '', updatedAt: new Date(), noindex: true },
        ],
      }),
    );
    expect(xml).toContain('/jobs/live</loc>');
    expect(xml).not.toContain('/jobs/expired');
    expect(xml).not.toContain('/visas/secret');
    expect(xml).toContain('<image:loc>https://img.example/v.jpg</image:loc>');
    expect(xml).toContain('<image:title>V de</image:title>');
  });

  it('splits into a sitemap index of non-empty groups', () => {
    const data = emptyData({ guides: [guide()] });
    const index = renderSitemapIndex(data);
    expect(index).toContain('<sitemapindex');
    // One file per group and language with URLs: the az guide only exists in az.
    for (const l of SEO_LOCALES) expect(index).toContain(`<loc>${ORIGIN}/sitemaps/pages-${l}.xml</loc>`);
    expect(index).toContain(`<loc>${ORIGIN}/sitemaps/guides-az.xml</loc>`);
    expect(index).not.toContain('/sitemaps/guides-de.xml');
    expect(index).not.toContain('/sitemaps/jobs');
    expect(index).not.toMatch(/sitemaps\/[a-z]+\.xml/);
    // Each language file holds only its own language's URLs, with the full hreflang set.
    const de = renderSitemapFile(data, 'pages', 'de');
    expect(de).toContain(`<loc>${ORIGIN}/de/about</loc>`);
    expect(de).not.toContain(`<loc>${ORIGIN}/about</loc>`);
    expect(de).toContain(`hreflang="az" href="${ORIGIN}/about"`);
    const az = renderSitemapFile(data, 'pages', 'az');
    expect(az).toContain(`<loc>${ORIGIN}/about</loc>`);
    expect(az).not.toContain('<loc>' + ORIGIN + '/de/');
    // Together the language files are exactly the group.
    const count = (x: string) => x.match(/<url>/g)?.length ?? 0;
    expect(SEO_LOCALES.reduce((n, l) => n + count(renderSitemapFile(data, 'pages', l)), 0)).toBe(count(renderSitemapGroup(data, 'pages')));
    const guides = renderSitemapGroup(data, 'guides');
    expect(guides).toContain(`<loc>${ORIGIN}/guides/almaniya-imkan-karti</loc>`);
    expect(guides).toContain(`hreflang="az" href="${ORIGIN}/guides/almaniya-imkan-karti"`);
  });

  it('renders an RSS feed per language with posts and guides', () => {
    const data = emptyData({
      posts: [{ slug: 'law', title: l10n('Law'), excerpt: l10n('What <changed>'), cover: '', publishedAt: new Date('2026-09-01T00:00:00Z'), updatedAt: new Date() }],
      guides: [guide()],
    });
    const az = renderRss(data, 'az');
    expect(az).toContain('<rss version="2.0"');
    expect(az).toContain(`<link>${ORIGIN}/news/law</link>`);
    expect(az).toContain('What &lt;changed&gt; az');
    expect(az).toContain(`<atom:link href="${ORIGIN}/rss.xml"`);
    expect(az).toContain('İmkan Kartı 2026');
    const de = renderRss(data, 'de');
    expect(de).toContain(`<link>${ORIGIN}/de/news/law</link>`);
    expect(de).toContain(`<atom:link href="${ORIGIN}/de/rss.xml"`);
    expect(renderRss(data, 'tr')).toContain('Law en');
  });
});

describe('crawlable body (/__seo/body)', () => {
  const data = emptyData({
    visas: [{ slug: 'lkw', title: l10n('Truck <b>'), summary: l10n('Summary'), image: '', updatedAt: new Date(), visaLabel: '§19c', body: l10n('Para one\n\nPara two'), requirements: { az: ['CE'], de: ['CE de'] } }],
    settings: { contact: { phone: '+994 50 1', offices: [{ city: { az: 'Bakı', en: 'Baku' }, address: 'Nizami 96' }] } },
    guides: [guide(), guide({ key: 'blue-card', slug: 'mavi-kart', title: 'Mavi Kart' })],
  });

  it('renders h1, breadcrumbs, language links, content and NAP for a public page, all escaped', () => {
    const html = renderBody('/de/visas/lkw', data);
    expect(html).toContain('<div class="ssr" lang="de">');
    expect(html).toContain('<h1>Truck &lt;b&gt; de</h1>');
    expect(html).toContain('<p>Para one de</p>'.replace('one de', 'one'));
    expect(html).toContain('<li>CE de</li>');
    expect(html).toContain('href="/de/visas"');
    expect(html).toContain('hreflang="ru" lang="ru"');
    expect(html).toContain('href="/ru/visas/lkw"');
    // The item has no Turkish text: no Turkish language link (that URL canonicalises to English).
    expect(html).not.toContain('href="/tr/visas/lkw"');
    expect(html).toContain('Nizami 96');
    expect(html).toContain('href="tel:+994501"');
    expect(html).not.toContain('<b>');
  });

  it('renders guides with their markdown body, TOC and FAQ', () => {
    const html = renderBody('/guides/almaniya-imkan-karti', data);
    expect(html).toContain('<h1>İmkan Kartı 2026</h1>');
    expect(html).toContain('<h2 id="sertler">Şərtlər</h2>');
    expect(html).toContain('href="/booking"');
    expect(html).toContain('href="/guides/mavi-kart"');
    expect(html).toContain('<table>');
    expect(html).toContain('Sual?');
  });

  it('mirrors the site navigation and keeps both audiences crawlable on the home page', () => {
    const html = renderBody('/en', data);
    expect(html).toContain('href="/en/for-workers"');
    expect(html).toContain('href="/en/for-employers"');
    expect(html).toContain('href="/en/tools"');
    expect(html).toContain(STATIC_PAGES['/for-employers'].description.en);
  });

  it('renders the tools hub in groups and the audience pages with their own services and testimonials', () => {
    const svc = (slug: string, audience: string) => ({ slug, title: l10n(slug), summary: l10n('S'), image: '', updatedAt: new Date(), audience });
    const quote = (id: string, kind: string) => ({ id, quote: l10n(`Quote ${id}`), author: l10n('A'), role: l10n('R'), kind, videoUrl: null, posterUrl: null, profession: null, country: null, city: null, visaType: null });
    const d = { ...data, services: [svc('hiring', 'company'), svc('visa-help', 'candidate'), svc('docs', 'all')], testimonials: [quote('c1', 'company'), quote('w1', 'candidate')] };

    const tools = renderBody('/de/tools', d);
    expect(tools).toContain('<h2>Komme ich infrage?</h2>');
    expect(tools).toContain('href="/de/salary-calculator"');
    expect(tools).toContain(STATIC_PAGES['/blue-card-check'].description.de);

    const employers = renderBody('/for-employers', d);
    expect(employers).toContain('href="/services/hiring"');
    expect(employers).toContain('href="/services/docs"');
    expect(employers).not.toContain('href="/services/visa-help"');
    expect(employers).toContain('Quote c1');
    expect(employers).not.toContain('Quote w1');
    expect(employers).toContain('href="/cooperation"');

    const workers = renderBody('/for-workers', d);
    expect(workers).toContain('href="/services/visa-help"');
    expect(workers).not.toContain('href="/services/hiring"');
    expect(workers).toContain('Quote w1');
  });

  it('returns nothing for private and unknown paths', () => {
    expect(renderBody('/admin/cases', data)).toBe('');
    expect(renderBody('/de/account', data)).toBe('');
    expect(renderBody('/nope', data)).toBe('');
  });
});

/** Google's robots.txt matching: prefix rules, "$" anchors the end, the path includes the query. */
const blockedBy = (robots: string, url: string) => {
  const u = new URL(url);
  const target = u.pathname + u.search;
  // The rules of the * group (the AI training bots' own group disallows everything, lib/botPolicy.ts).
  const star = robots.split(/\n\s*\n/).find((g) => g.split('\n').includes('User-agent: *')) ?? '';
  // The longest matching rule decides; Allow wins a tie.
  const longest = (kind: string) =>
    Math.max(
      -1,
      ...star
        .split('\n')
        .filter((l) => l.startsWith(`${kind}: `))
        .map((l) => l.slice(kind.length + 2))
        .filter((rule) => (rule.endsWith('$') ? target === rule.slice(0, -1) : target.startsWith(rule)))
        .map((rule) => rule.length),
    );
  return longest('Disallow') > longest('Allow');
};

describe('robots.txt vs. public URLs', () => {
  const data = emptyData({
    visas: [{ slug: 'lkw', title: l10n('V'), summary: {}, image: '', updatedAt: new Date() }],
    jobs: [job()],
    guides: [guide(), guide({ id: 'g-ru', locale: 'ru', slug: 'karta-vozmozhnostey', title: 'Карта' })],
  });

  it('blocks no URL of the sitemap (every language, /ru/… included)', () => {
    const robots = renderRobots();
    const urls = [...renderSitemap(data).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
    expect(urls.some((u) => u.includes('/ru/'))).toBe(true);
    for (const u of urls) expect(blockedBy(robots, u), u).toBe(false);
    for (const p of ['/ru', '/register', '/referral-terms', '/partners', '/reviews', '/signup', '/questions']) expect(blockedBy(robots, `${ORIGIN}${p}`), p).toBe(false);
  });

  it('still blocks the private areas, with and without subpaths or a query', () => {
    const robots = renderRobots();
    for (const p of ['/admin', '/admin/cases', '/r', '/r/abc', '/r/review/tok', '/partner/x', '/q/123', '/review?token=1', '/sign/tok', '/job-alert?t=1', '/api/x']) {
      expect(blockedBy(robots, `${ORIGIN}${p}`), p).toBe(true);
    }
  });
});

describe('robots.txt: the public API answers pages are rendered from', () => {
  it('lets search engines read them, and nothing personal', () => {
    const robots = renderRobots();
    for (const p of ['/api/public/content', '/api/guides?lng=az', '/api/guides/almaniya-is-vizasi?lng=az', '/api/career/cities/berlin?lng=de', '/api/glossary/ihk?lng=ru', '/api/vacancies/x', '/api/lead-magnets/x', '/api/growth/events/x', '/api/img/400/x.avif']) {
      expect(blockedBy(robots, `${ORIGIN}${p}`), p).toBe(false);
    }
    for (const p of ['/api/auth/me', '/api/cases', '/api/admin/users', '/api/files/1', '/api/notifications', '/api/growth/referrals', '/api/events', '/api/partner/me', '/api/account/billing', '/api/drive']) {
      expect(blockedBy(robots, `${ORIGIN}${p}`), p).toBe(true);
    }
  });
});

describe('HTTP status for crawlers (pageStatus)', () => {
  const data = emptyData({
    visas: [{ slug: 'lkw', title: l10n('V'), summary: {}, image: '', updatedAt: new Date(), noindex: true }],
    services: [{ slug: 'recruiting', title: l10n('S'), summary: {}, image: '', updatedAt: new Date() }],
    posts: [{ slug: 'law', title: l10n('P'), excerpt: {}, cover: '', publishedAt: new Date(), updatedAt: new Date() }],
    jobs: [job({ slug: 'open' }), job({ slug: 'expired', closesAt: new Date(Date.now() - 1000) })],
    guides: [guide()],
    events: [
      { slug: 'soon', title: l10n('E'), description: {}, mode: 'ONLINE', address: null, startsAt: new Date(Date.now() + 86_400_000), endsAt: new Date(Date.now() + 90_000_000), language: 'az', updatedAt: new Date() },
      { slug: 'past', title: l10n('E'), description: {}, mode: 'ONLINE', address: null, startsAt: new Date(Date.now() - 90_000_000), endsAt: new Date(Date.now() - 86_400_000), language: 'az', updatedAt: new Date() },
    ],
  });

  it('answers 200 for every static page, SPA route and private area, in every language', () => {
    const paths = [...Object.keys(STATIC_PAGES), '/success/abc', '/legal/agb/3', '/p/CODE1', '/packages/order/tok', '/admin/cases/1', '/account/cases', '/r/review/tok/optout', '/workspace/drive/x', '/company/jobs', '/calculators'];
    for (const p of paths) {
      for (const l of ['', '/de', '/ru', '/uk']) {
        const url = p === '/' && l ? l : `${l}${p}`;
        expect(pageStatus(url, data), url).toBe(200);
      }
    }
    expect(pageStatus('/visas/', data)).toBe(200); // trailing slashes are redirected by Caddy
  });

  it('answers 404 for unknown paths and for missing, closed or past content', () => {
    for (const p of ['/this-does-not-exist', '/visas/nonexistent', '/jobs/nonexistent', '/events/past', '/de/news/nope', '/guides/nope', '/ebook/nope', '/l/nope', '/de/xx/yy', '/fr/visas', '/about/extra', '/Visas', '/visas/lkw/more']) {
      expect(pageStatus(p, data), p).toBe(404);
    }
  });

  it("answers 200 for existing content, also when it is noindex or another language's guide slug", () => {
    // Expired / deactivated vacancies keep their page (200, noindex; lib/vacancyActive.ts) so links do not break.
    for (const p of ['/visas/lkw', '/de/services/recruiting', '/ru/news/law', '/jobs/open', '/jobs/expired', '/uk/events/soon', '/guides/almaniya-imkan-karti', '/de/guides/almaniya-imkan-karti']) {
      expect(pageStatus(p, data), p).toBe(200);
    }
  });

  it('knows every route of the site layout in client/src/App.tsx', () => {
    const app = readFileSync(new URL('../../../client/src/App.tsx', import.meta.url), 'utf8');
    const start = app.indexOf('<Route element={<SiteLayout />}>');
    const end = app.indexOf('<Route path="*" element={<NotFound />} />', start);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const paths = [...app.slice(start, end).matchAll(/path="([^"]+)"/g)].map((m) => m[1]);
    expect(paths.length).toBeGreaterThan(60);
    // Nested account routes ("cases", "profile" …) live under /account.
    const sample = (p: string) => `/${p.replace(/:[^/]+/g, 'x').replace(/\/\*$/, '/x')}`;
    for (const p of paths) expect(isKnownRoute(sample(p)) || isKnownRoute(`/account${sample(p)}`), p).toBe(true);
  });
});

describe('titles, descriptions and JSON-LD of every page type', () => {
  const full = (base: string) => Object.fromEntries(SEO_LOCALES.map((l) => [l, `${base} ${l}`]));
  const data = emptyData({
    visas: [{ slug: 'lkw-fahrer', title: full('LKW-Fahrer'), summary: full('Kurz'), image: 'https://img.example/v.jpg', updatedAt: new Date(), faq: [{ q: full('Q?'), a: full('A.') }] }],
    services: [{ slug: 'recruiting', title: full('Recruiting'), summary: full('Auswahl'), image: '', updatedAt: new Date() }],
    posts: [{ slug: 'law', title: full('Gesetz'), excerpt: full('Neu'), cover: '', publishedAt: new Date('2026-01-01'), updatedAt: new Date('2026-02-01') }],
    jobs: [job({ title: full('Fahrer'), description: full('Kurz') })],
    faqs: [{ question: full('Frage'), answer: full('Antwort') }],
    guides: SEO_LOCALES.map((l) => guide({ id: `g-${l}`, locale: l, slug: `guide-${l}` })),
    settings: { contact: { phone: '+49 1', offices: [{ city: { en: 'Berlin' }, address: 'Str. 1, 10117 Berlin' }] } },
  });
  const detail = ['/visas/lkw-fahrer', '/services/recruiting', '/news/law', '/jobs/lkw-hamburg'];

  it('emits parseable JSON-LD with @context and @type on every page in every language', () => {
    for (const l of SEO_LOCALES) {
      const prefix = l === 'az' ? '' : `/${l}`;
      for (const p of [...Object.keys(STATIC_PAGES), ...detail, `/guides/guide-${l}`]) {
        const url = p === '/' && prefix ? prefix : `${prefix}${p}`;
        const html = renderHead(url, null, data);
        const blocks = ldBlocks(html);
        expect(blocks.length, url).toBeGreaterThan(0);
        for (const b of blocks) {
          expect(b['@context'], url).toBe('https://schema.org');
          expect(typeof b['@type'], url).toBe('string');
        }
        expect(html).not.toContain('aggregateRating');
      }
    }
  });

  it('gives detail pages unique titles per language, ≤ 60 characters, and descriptions ≤ 155', () => {
    for (const p of detail) {
      const titles = SEO_LOCALES.map((l) => resolvePage(p, l, data).title);
      expect(new Set(titles).size, p).toBe(SEO_LOCALES.length);
      for (const l of SEO_LOCALES) {
        const r = resolvePage(p, l, data);
        expect(r.title.length, `${l} ${p}`).toBeLessThanOrEqual(60);
        expect(r.description.length, `${l} ${p}`).toBeLessThanOrEqual(155);
      }
    }
    expect(resolvePage('/visas/lkw-fahrer', 'en', data).title).toBe('LKW-Fahrer en: work and visa in Germany | Triad Vision');
    // Too long with the keyword tail (61 characters): the plain name.
    expect(resolvePage('/visas/lkw-fahrer', 'de', data).title).toBe('LKW-Fahrer de | Triad Vision');
    expect(resolvePage('/visas/lkw-fahrer', 'de', data).description).toBe('Kurz de. Voraussetzungen, Unterlagen, Visumverfahren und offene Stellen.');
  });

  it('pads short descriptions only while they fit', () => {
    expect(padDescription('Short.', 'Tail.')).toBe('Short. Tail.');
    expect(padDescription('Short', 'Tail.')).toBe('Short. Tail.');
    const long = 'x'.repeat(130);
    expect(padDescription(long, 'Tail.')).toBe(long);
    expect(padDescription('', 'Tail.')).toBe('Tail.');
  });

  it('renders the job detail body with salary, type, other jobs and visa links in the page language', () => {
    const d = emptyData({ ...data, jobs: [job({ slug: 'a', title: full('Fahrer') }), job({ slug: 'b', title: full('Koch'), city: 'Berlin' })] });
    const html = renderBody('/de/jobs/a', d);
    expect(html).toContain('Gehalt: 2.800 – 3.400 € brutto im Monat · Vollzeit · Hamburg');
    expect(html).toContain('<h2>Weitere Stellen</h2>');
    expect(html).toContain('<a href="/de/jobs/b">Koch de</a>');
    expect(html).toContain('<a href="/de/visas/lkw-fahrer">');
    expect(html).not.toContain('/month');
  });
});

describe('preview cards of pages without an own picture', () => {
  it('head and card agree for tools, hubs and glossary terms; private or unknown pages have none', async () => {
    const { ogCardText } = await import('../../src/lib/ogImage.js');
    const data = emptyData();
    for (const [path, slug] of [['/salary-calculator', 'salary-calculator'], ['/for/cook', 'for--cook'], ['/glossary/ihk', 'glossary--ihk']]) {
      expect(renderHead(`/de${path}`, null, data)).toContain(`property="og:image" content="${ORIGIN}/og/pages/de/${slug}.png"`);
      const card = ogCardText(data, 'pages', slug, 'de');
      expect(card?.title.length, path).toBeGreaterThan(3);
      expect(card?.title).not.toContain('|');
    }
    expect(renderHead('/', null, data)).toContain('/og-default.png');
    for (const slug of ['', 'admin', 'account--cases', 'no-such-page', 'visas--missing', 'glossary--nope']) expect(ogCardText(data, 'pages', slug, 'de'), slug).toBeNull();
  });
});

describe('placeholder vacancies', () => {
  it('stay out of search results, Google for Jobs and the sitemap; a short real vacancy does not', () => {
    const data = emptyData({ jobs: [job({ slug: 'aaa', title: { az: 'AAA', de: 'AAA' }, description: { az: 'dsfdsfs', de: 'dsfdsfs' }, requirements: null }), job({ slug: 'real' })] });
    const bad = renderHead('/de/jobs/aaa', null, data);
    expect(bad).toContain('noindex');
    expect(bad).not.toContain('JobPosting');
    expect(renderHead('/de/jobs/real', null, data)).toContain('JobPosting');
    const xml = renderSitemap(data);
    expect(xml).toContain('/jobs/real</loc>');
    expect(xml).not.toContain('/jobs/aaa');
  });
});
