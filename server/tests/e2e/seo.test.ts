import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { anon, asAdmin } from '../helpers/api';
import { prisma } from '../helpers/db';
import { createClient, createPost, createService, createVisaCategory, l10n } from '../helpers/factories';

const ORIGIN = 'http://localhost:5173';

// Vacancies, companies and reviews are not wiped by resetDb (yet), so this file cleans up its own rows.
const wipeOwn = async () => {
  await prisma.review.deleteMany({ where: { caseId: { startsWith: 'seo-case-' } } });
  await prisma.vacancy.deleteMany({ where: { slug: { startsWith: 'seo-job-' } } });
  await prisma.company.deleteMany({ where: { name: { startsWith: 'SEO Co' } } });
};
beforeEach(wipeOwn);
afterEach(wipeOwn);

const day = 86_400_000;

const createJob = async (over: Record<string, unknown> = {}) => {
  const company = await prisma.company.create({ data: { name: 'SEO Co Logistik GmbH', status: 'ACTIVE', website: 'https://seo-co.example' } });
  return prisma.vacancy.create({
    data: {
      slug: `seo-job-${Math.random().toString(36).slice(2, 8)}`,
      companyId: company.id,
      title: l10n('Driver'),
      description: l10n('Drive trucks'),
      city: 'Hamburg',
      employmentType: 'FULL_TIME',
      salaryMin: 2800,
      salaryMax: 3400,
      status: 'OPEN',
      publishedAt: new Date(Date.now() - day),
      closesAt: new Date(Date.now() + 30 * day),
      ...over,
    } as never,
  });
};

const ld = (html: string) =>
  [...html.matchAll(/<script data-seo type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

describe('GET /robots.txt', () => {
  it('serves plain text with the private areas disallowed and the sitemap URL', async () => {
    const res = await anon().get('/robots.txt');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/plain/);
    expect(res.headers['cache-control']).toBe('public, max-age=3600');
    expect(res.text).toContain('Disallow: /admin$\nDisallow: /admin/\nDisallow: /admin?\n');
    expect(res.text).not.toContain('Disallow: /r\n'); // would block every /ru/… page
    expect(res.text).toContain('Disallow: /api/\n');
    expect(res.text).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
  });
});

describe('GEO files for AI assistants', () => {
  it('serves llms.txt, llms-full.txt and ai.txt as plain text', async () => {
    await createVisaCategory({ slug: 'geo-visa' });
    for (const path of ['/llms.txt', '/llms-full.txt', '/.well-known/ai.txt']) {
      const res = await anon().get(path);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/^text\/plain/);
    }
    expect((await anon().get('/llms.txt')).text).toContain('# Triad Vision');
    expect((await anon().get('/.well-known/ai.txt')).text).toContain('Allow: /');
  });

  it('serves the /ai/*.json summaries and never names an employer', async () => {
    await createJob();
    const summary = await anon().get('/ai/summary.json');
    expect(summary.status).toBe(200);
    expect(summary.headers['content-type']).toMatch(/^application\/json/);
    expect(summary.body.name).toBe('Triad Vision');
    const service = await anon().get('/ai/service.json');
    expect(service.body.limitations.join(' ')).toContain('apostille');
    const faq = await anon().get('/ai/faq.json?lang=de');
    expect(faq.body.inLanguage).toBe('de');
    const llms = await anon().get('/llms.txt');
    expect(llms.text).not.toContain('SEO Co');
  });
});

describe('GET /sitemap.xml', () => {
  it('is an index of the child sitemaps', async () => {
    await createPost({ slug: 'news-1' });
    const res = await anon().get('/sitemap.xml');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^application\/xml/);
    expect(res.text).toContain('<sitemapindex');
    // One file per group and language (Search Console reports per language).
    expect(res.text).toContain(`<loc>${ORIGIN}/sitemaps/pages-az.xml</loc>`);
    expect(res.text).toContain(`<loc>${ORIGIN}/sitemaps/pages-de.xml</loc>`);
    expect(res.text).toContain(`<loc>${ORIGIN}/sitemaps/content-ru.xml</loc>`);
    expect((await anon().get('/sitemaps/nope.xml')).status).toBe(404);
    expect((await anon().get('/sitemaps/pages-xx.xml')).status).toBe(404);
    const de = await anon().get('/sitemaps/content-de.xml');
    expect(de.status).toBe(200);
    expect(de.text).toContain(`<loc>${ORIGIN}/de/news/news-1</loc>`);
    expect(de.text).not.toContain(`<loc>${ORIGIN}/news/news-1</loc>`);
    // The all-language group files stay served.
    expect((await anon().get('/sitemaps/content.xml')).text).toContain(`<loc>${ORIGIN}/news/news-1</loc>`);
  });

  it('lists static pages and only published/open dynamic pages with alternates', async () => {
    await createVisaCategory({ slug: 'lkw-fahrer' });
    await createVisaCategory({ slug: 'hidden-visa', published: false });
    await createService({ slug: 'recruiting' });
    await createService({ slug: 'hidden-service', published: false });
    await createPost({ slug: 'news-1' });
    await createPost({ slug: 'draft-post', published: false });
    const open = await createJob();
    const expired = await createJob({ closesAt: new Date(Date.now() - day) });
    const closed = await createJob({ status: 'CLOSED' });
    const future = await createJob({ publishedAt: new Date(Date.now() + day) });

    const groups = await Promise.all(['pages', 'content', 'jobs'].map((g) => anon().get(`/sitemaps/${g}.xml`)));
    for (const r of groups) expect(r.status).toBe(200);
    const xml = groups.map((r) => r.text).join('\n');
    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
    for (const p of ['/', '/about', '/jobs', '/booking', '/impressum', '/privacy', '/visas/lkw-fahrer', '/services/recruiting', '/news/news-1', `/jobs/${open.slug}`]) {
      expect(xml).toContain(`<loc>${ORIGIN}${p === '/' ? '/' : p}</loc>`);
      expect(xml).toContain(`<loc>${ORIGIN}/de${p === '/' ? '' : p}</loc>`);
      expect(xml).toContain(`<loc>${ORIGIN}/ru${p === '/' ? '' : p}</loc>`);
    }
    // Static pages exist in all six languages; CMS items only in the languages they are written in
    // (the fixtures have az/de/en/ru: the Turkish URL would only repeat the English text).
    expect(xml).toContain(`<loc>${ORIGIN}/tr/about</loc>`);
    expect(xml).not.toContain(`<loc>${ORIGIN}/tr/visas/lkw-fahrer</loc>`);
    for (const slug of ['hidden-visa', 'hidden-service', 'draft-post', expired.slug, closed.slug, future.slug]) expect(xml).not.toContain(slug);
    expect(xml).toContain(`<xhtml:link rel="alternate" hreflang="x-default" href="${ORIGIN}/visas/lkw-fahrer"/>`);
    expect(xml).toContain(`<xhtml:link rel="alternate" hreflang="ru" href="${ORIGIN}/ru/visas/lkw-fahrer"/>`);
    expect(xml).not.toContain(`hreflang="uk" href="${ORIGIN}/uk/visas/lkw-fahrer"`);
    expect(xml).not.toContain('/admin');
  });

  it('is cached and refreshed after a CMS write', async () => {
    const { agent: admin } = await asAdmin();
    expect((await anon().get('/sitemaps/content.xml')).text).not.toContain('/visas/new-visa');
    await createVisaCategory({ slug: 'new-visa' });
    // Direct DB writes are not seen until the cache expires...
    expect((await anon().get('/sitemaps/content.xml')).text).not.toContain('/visas/new-visa');
    // ...but any admin content write clears it.
    await admin.post('/api/admin/content/faqs').send({ question: l10n('Q'), answer: l10n('A'), audience: 'all', sortOrder: 0, published: true });
    expect((await anon().get('/sitemaps/content.xml')).text).toContain('/visas/new-visa');
  });
});

describe('GET /api/seo/head', () => {
  it('returns localized tags for a visa page', async () => {
    await createVisaCategory({ slug: 'lkw-fahrer', title: l10n('LKW'), summary: l10n('Trucks across Europe') });
    const res = await anon().get('/api/seo/head').query({ path: '/de/visas/lkw-fahrer' });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/html/);
    expect(res.headers['cache-control']).toBe('public, max-age=60, stale-while-revalidate=600');
    expect(res.text).toContain('<title data-seo>LKW de: Arbeit und Visum in Deutschland | Triad Vision</title>');
    expect(res.text).toContain('name="description" content="Trucks across Europe de. Voraussetzungen, Unterlagen, Visumverfahren und offene Stellen."');
    expect(res.text).toContain(`rel="canonical" href="${ORIGIN}/de/visas/lkw-fahrer"`);
    expect(res.text).toContain(`hreflang="x-default" href="${ORIGIN}/visas/lkw-fahrer"`);
    expect(res.text).toContain('property="og:locale" content="de_DE"');
    expect(res.text).toContain('name="twitter:card" content="summary_large_image"');
    expect(res.text).toContain('property="og:image" content="https://example.com/v.jpg"');
    const blocks = ld(res.text);
    expect(blocks.map((b) => b['@type'])).toEqual(['Organization', 'BreadcrumbList']);
    expect(blocks[1].itemListElement.map((i: { name: string }) => i.name)).toEqual(['Startseite', 'Visa', 'LKW de']);
  });

  it('defaults to az with a bare canonical and ignores unknown languages', async () => {
    const res = await anon().get('/api/seo/head').query({ path: '/faq/', lng: 'fr' });
    expect(res.text).toContain('<title data-seo>FAQ: Almaniyada iş və viza sualları | Triad Vision</title>');
    expect(res.text).toContain(`rel="canonical" href="${ORIGIN}/faq"`);
  });

  it('adds FAQPage from published FAQs only', async () => {
    await prisma.faq.create({ data: { question: l10n('Visible Q'), answer: l10n('Visible A') } });
    await prisma.faq.create({ data: { question: l10n('Hidden Q'), answer: l10n('Hidden A'), published: false } });
    const res = await anon().get('/api/seo/head').query({ path: '/faq', lng: 'en' });
    const faq = ld(res.text).find((b) => b['@type'] === 'FAQPage');
    expect(faq.mainEntity).toEqual([{ '@type': 'Question', name: 'Visible Q en', acceptedAnswer: { '@type': 'Answer', text: 'Visible A en' } }]);
  });

  it('adds Service and NewsArticle on detail pages', async () => {
    await createService({ slug: 'recruiting', title: l10n('Recruiting') });
    await createPost({ slug: 'law', title: l10n('New law'), excerpt: l10n('What changed') });
    const svc = ld((await anon().get('/api/seo/head').query({ path: '/services/recruiting', lng: 'en' })).text);
    expect(svc.find((b) => b['@type'] === 'Service')).toMatchObject({ name: 'Recruiting en', provider: { '@id': `${ORIGIN}/#organization` } });
    const postRes = await anon().get('/api/seo/head').query({ path: '/news/law', lng: 'ru' });
    expect(postRes.text).toContain('property="og:type" content="article"');
    expect(ld(postRes.text).find((b) => b['@type'] === 'NewsArticle')).toMatchObject({
      headline: 'New law ru',
      datePublished: '2026-01-01T00:00:00.000Z',
      inLanguage: 'ru',
    });
  });

  it('adds a JobPosting for open jobs and names Triad Vision (never the employer) as hiring organisation', async () => {
    const hidden = await createJob();
    const shown = await createJob({ showCompany: true, employmentType: 'AUSBILDUNG' });
    const expired = await createJob({ closesAt: new Date(Date.now() - day) });

    const a = ld((await anon().get('/api/seo/head').query({ path: `/jobs/${hidden.slug}`, lng: 'de' })).text);
    const posting = a.find((b) => b['@type'] === 'JobPosting');
    expect(posting).toMatchObject({
      title: 'Driver de',
      description: '<p>Drive trucks de</p>',
      employmentType: 'FULL_TIME',
      hiringOrganization: { '@type': 'Organization', name: 'Triad Vision' },
      identifier: { '@type': 'PropertyValue', value: hidden.slug },
      datePosted: hidden.publishedAt!.toISOString(),
      jobLocation: { address: { addressLocality: 'Hamburg', addressRegion: 'Hamburg', addressCountry: 'DE' } },
      baseSalary: { currency: 'EUR', value: { minValue: 2800, maxValue: 3400, unitText: 'MONTH' } },
      directApply: true,
    });
    expect(posting.validThrough).toBeDefined();
    expect(JSON.stringify(a)).not.toContain('SEO Co');

    const b = ld((await anon().get('/api/seo/head').query({ path: `/jobs/${shown.slug}` })).text);
    expect(b.find((x) => x['@type'] === 'JobPosting')).toMatchObject({
      hiringOrganization: { '@type': 'Organization', name: 'Triad Vision' },
      employmentType: ['FULL_TIME', 'OTHER'],
    });
    expect(JSON.stringify(b)).not.toContain('SEO Co');

    const gone = await anon().get('/api/seo/head').query({ path: `/jobs/${expired.slug}` });
    expect(gone.text).toContain('content="noindex, nofollow"');
    expect(gone.text).not.toContain('JobPosting');
  });

  it('never adds an AggregateRating for our own organisation (self-serving reviews), even with approved reviews', async () => {
    const { user } = await createClient();
    const review = (i: number, over: Record<string, unknown> = {}) =>
      prisma.review.create({
        data: { userId: user.id, caseId: `seo-case-${i}`, tokenHash: `seo-token-${i}`, rating: 5, consentPublish: true, status: 'APPROVED', ...over } as never,
      });
    await review(1);
    await review(2, { rating: 4 });
    await review(3, { status: 'PENDING' });
    await review(4, { consentPublish: false });
    const org = () => anon().get('/api/seo/head').query({ path: '/' }).then((r) => ld(r.text)[0]);
    await review(5, { rating: 4 });
    // The SEO data is cached; a CMS write (or the TTL) refreshes it.
    const { agent: admin } = await asAdmin();
    await admin.put('/api/admin/settings/contact').send({ value: { phone: '+49 30 1234', email: 'info@triad.test' } });
    const o = await org();
    expect(o.aggregateRating).toBeUndefined();
    expect(o.contactPoint[0]).toMatchObject({ telephone: '+49 30 1234', email: 'info@triad.test' });
  });

  it('marks private areas noindex', async () => {
    const res = await anon().get('/api/seo/head').query({ path: '/admin/cases' });
    expect(res.text).toContain('content="noindex, nofollow"');
    expect(res.text).not.toContain('canonical');
  });

  it('is also served on /__seo/head for the Caddy include, outside the /api rate limit', async () => {
    const res = await anon().get('/__seo/head').query({ path: '/', lng: 'en' });
    expect(res.status).toBe(200);
    expect(res.text).toContain('"@type":"WebSite"');
    expect(res.headers['ratelimit-policy']).toBeUndefined();
  });
});

describe('GET /__seo/status (crawler status code of the HTML shell)', () => {
  const status = (path: string) => anon().get('/__seo/status').query({ path });

  it('answers empty (200) for real pages and "404" for unknown URLs and missing or closed content', async () => {
    await createVisaCategory({ slug: 'lkw-fahrer' });
    await createVisaCategory({ slug: 'hidden-visa', published: false });
    const open = await createJob();
    const expired = await createJob({ closesAt: new Date(Date.now() - day) });
    const closed = await createJob({ status: 'CLOSED' });

    const res = await status('/de/visas/lkw-fahrer');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/plain/);
    expect(res.headers['x-robots-tag']).toBe('noindex');
    expect(res.text).toBe('');
    // Deactivated (closed after publication) and expired vacancies stay reachable (200, noindex — owner decision).
    for (const p of ['/', '/de', '/ru/about', '/jobs', `/jobs/${open.slug}`, `/en/jobs/${open.slug}`, `/jobs/${expired.slug}`, `/de/jobs/${closed.slug}`, '/admin/cases', '/account', '/sign/abc', '/success/tok']) {
      expect((await status(p)).text, p).toBe('');
    }
    for (const p of ['/this-does-not-exist', '/visas/nonexistent', '/visas/hidden-visa', '/jobs/nonexistent', '/de/xx/yy']) {
      expect((await status(p)).text, p).toBe('404');
    }
  });

  it('serves a crawlable, server-rendered job page with JobPosting in every language', async () => {
    const job = await createJob({ showCompany: true });
    for (const lng of ['az', 'de', 'ru']) {
      const path = lng === 'az' ? `/jobs/${job.slug}` : `/${lng}/jobs/${job.slug}`;
      const head = await anon().get('/__seo/head').query({ path });
      expect(head.text, path).toContain(`rel="canonical" href="${ORIGIN}${path}"`);
      const posting = ld(head.text).find((b) => b['@type'] === 'JobPosting');
      expect(posting, path).toMatchObject({ title: `Driver ${lng}`, hiringOrganization: { name: 'Triad Vision' }, url: `${ORIGIN}${path}` });
      const body = await anon().get('/__seo/body').query({ path });
      expect(body.text, path).toContain(`<h1>Driver ${lng} — Hamburg</h1>`);
      expect(body.text, path).toContain(`Drive trucks ${lng}`);
    }
    const sitemap = await anon().get('/sitemaps/jobs.xml');
    expect(sitemap.text).toContain(`<loc>${ORIGIN}/de/jobs/${job.slug}</loc>`);
    expect(sitemap.text).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}T/);
  });
});
