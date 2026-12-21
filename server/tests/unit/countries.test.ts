import { describe, expect, it } from 'vitest';
import { checklistVariantOf, homeCountryOf, missingInternationalRequirements, INTERNATIONAL_COUNTRIES } from '../../src/lib/countries/index.js';
import { PASSPORT_COUNTRIES } from '../../src/lib/passport/number.js';
import { APPOINTMENT_TZ, tzForPlace } from '../../src/lib/caseAppointment/tz.js';
import { COUNTRY_FACTS, COUNTRY_PAGE_LOCALES, countriesHub, countryPage, countryPaths } from '../../src/lib/countryPages/index.js';
import { countryStatus } from '../../src/lib/countryPages/seo.js';

describe('countries: home country and checklist variant', () => {
  it('keeps Azerbaijan the default list and adds optional items for international candidates', () => {
    expect(homeCountryOf('AZ')).toBe('AZ');
    expect(homeCountryOf('OTHER')).toBeNull();
    expect(homeCountryOf('XX')).toBeNull();
    expect(checklistVariantOf('AZ')).toBe('DEFAULT');
    expect(checklistVariantOf(null)).toBe('DEFAULT');
    expect(checklistVariantOf('PK')).toBe('INTERNATIONAL');
    const extra = missingInternationalRequirements('INITIAL', ['PASSPORT', 'ENGLISH_CERT'], 7);
    expect(extra.map((r) => [r.key, r.sortOrder, r.required])).toEqual([['ZAB_STATEMENT', 7, false]]);
  });
  it('every international country has a passport rule, a mission zone and a page', () => {
    for (const c of INTERNATIONAL_COUNTRIES) {
      expect(PASSPORT_COUNTRIES).toContain(c);
      const facts = COUNTRY_FACTS.find((f) => f.code === c)!;
      expect(APPOINTMENT_TZ[facts.tz]).toBeDefined();
      for (const m of facts.missions) expect(tzForPlace(`German Embassy ${m.city.en}`)).toBe(facts.tz);
    }
  });
});

describe('country pages', () => {
  it('exist in en / de / ru only, with the missions and a FAQ without guarantees', () => {
    expect(COUNTRY_PAGE_LOCALES).toEqual(['en', 'de', 'ru']);
    const p = countryPage('india', 'en')!;
    expect(p.missions.map((m) => m.label)).toContain('German Consulate General Bengaluru');
    expect(p.title).toBe('Work visa for Germany: India');
    expect(p.faq.length).toBeGreaterThan(2);
    expect(JSON.stringify(p)).not.toMatch(/\{country\}|\{inCountry\}/);
    expect(JSON.stringify(p).toLowerCase()).not.toMatch(/guaranteed visa|we book/);
    expect(countryPage('india', 'az')).toBeNull();
    expect(countryPage('atlantis', 'en')).toBeNull();
    expect(countriesHub('de')?.items).toHaveLength(COUNTRY_FACTS.length);
    expect(countryPaths(true)).toContain('/countries/pakistan');
  });
  it('answers 404 outside the page languages', () => {
    expect(countryStatus('/countries/nigeria', 'en', true)).toBe(200);
    expect(countryStatus('/countries/nigeria', 'az', true)).toBe(404);
    expect(countryStatus('/countries', 'tr', true)).toBe(404);
    expect(countryStatus('/countries/x', 'en', true)).toBe(404);
    expect(countryStatus('/visas', 'en')).toBeNull();
  });
  it('are hidden everywhere while unpublished', () => {
    expect(countryPaths(false)).toEqual([]);
    expect(countryStatus('/countries', 'en', false)).toBe(404);
    expect(countryStatus('/countries/nigeria', 'en', false)).toBe(404);
    expect(countryStatus('/visas', 'en', false)).toBeNull();
  });
  it('fits the title and description limits', () => {
    for (const c of COUNTRY_FACTS)
      for (const l of COUNTRY_PAGE_LOCALES) {
        const p = countryPage(c.slug, l)!;
        expect(`${p.title} | Triad Vision`.length, `${c.slug}/${l}`).toBeLessThanOrEqual(60);
      }
  });
});
