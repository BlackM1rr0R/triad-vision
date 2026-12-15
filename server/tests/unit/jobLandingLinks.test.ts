import { describe, expect, it } from 'vitest';
import { hubOfProfession, landingMoreLinks, LANDING_MORE_HEADING } from '../../src/lib/jobLandingLinks.js';
import { PROFESSION_HUBS } from '../../src/lib/professionHubs.js';
import { SEO_LOCALES, STATIC_PAGES, textIn } from '../../src/lib/seoCatalogue.js';
import { renderBody } from '../../src/lib/seoBody.js';
import type { SeoData } from '../../src/lib/seo.js';

/* Profession × city landing page → profession hub and city page (internal links, page API and crawler HTML). */

const job = (over: Partial<SeoData['jobs'][number]> = {}): SeoData['jobs'][number] => ({
  slug: 'lkw-hamburg',
  title: { de: 'LKW-Fahrer CE', en: 'Truck driver CE' },
  description: {},
  requirements: null,
  benefits: null,
  city: 'Hamburg',
  profession: 'truck_driver',
  employmentType: 'FULL_TIME',
  salaryMin: 2800,
  salaryMax: 3400,
  positions: 2,
  showCompany: false,
  publishedAt: new Date('2026-10-01T00:00:00Z'),
  closesAt: null,
  createdAt: new Date('2026-09-30T00:00:00Z'),
  updatedAt: new Date('2026-10-02T00:00:00Z'),
  company: null,
  ...over,
});

describe('landing → hub and city page links', () => {
  it('picks the most specific hub of a profession', () => {
    expect(hubOfProfession('courier')?.slug).toBe('courier'); // not the truck-driver hub that also lists couriers
    expect(hubOfProfession('truck_driver')?.slug).toBe('truck-driver');
    expect(hubOfProfession('nurse')?.slug).toBe('nurse');
    expect(hubOfProfession('waiter')?.slug).toBe('hospitality');
    expect(hubOfProfession('cleaner')).toBeNull();
    for (const h of PROFESSION_HUBS) expect(STATIC_PAGES[`/for/${h.slug}`], h.slug).toBeTruthy();
  });

  it('links the hub and the city page with their own titles as anchor text, in every language', () => {
    const jobs = [job()];
    for (const l of SEO_LOCALES) {
      const m = landingMoreLinks({ city: 'Hamburg', profession: 'truck_driver' }, l, jobs, undefined);
      expect(m.heading).toBe(LANDING_MORE_HEADING[l]);
      expect(m.hub).toEqual({ path: '/for/truck-driver', label: textIn(STATIC_PAGES['/for/truck-driver'].title, l) });
      expect(m.cityPage?.path).toBe('/cities/hamburg');
      expect(m.cityPage?.label).toContain('Hamburg');
    }
  });

  it('leaves out the city page when the place has none', () => {
    const m = landingMoreLinks({ city: 'Kleinkleckersdorf', profession: 'cook' }, 'de', [job({ city: 'Kleinkleckersdorf', profession: 'cook' })], undefined);
    expect(m.cityPage).toBeNull();
    expect(m.hub?.path).toBe('/for/cook');
  });

  it('puts the same links into the crawler HTML of the landing page', () => {
    const data = { visas: [], services: [], posts: [], faqs: [], jobs: [job()], settings: {}, rating: null } as unknown as SeoData;
    const html = renderBody('/de/jobs/in/hamburg/lkw-fahrer', data);
    expect(html).toContain(LANDING_MORE_HEADING.de);
    expect(html).toContain('href="/de/for/truck-driver"');
    expect(html).toContain('href="/de/cities/hamburg"');
  });
});
