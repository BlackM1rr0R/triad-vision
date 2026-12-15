import { describe, expect, it } from 'vitest';
import { GUIDES } from '../../prisma/seed/guides/index.js';
import { GUIDE_DRAFTS } from '../../prisma/seed/guideDrafts/index.js';
import { HEAD_TERMS, keywordOwner, keywordOwners, leadingHeadTerm, normalizeTerm } from '../../src/lib/seoKeywordMap.js';
import { SEO_LOCALES, STATIC_PAGES, textIn, type SeoLocale } from '../../src/lib/seoCatalogue.js';
import { isKnownRoute } from '../../src/lib/seo.js';

/*
 * Keyword cannibalisation guard (lib/seoKeywordMap.ts, docs/seo-keyword-map.md): one page per target term and
 * language, and every static / guide title leads with a term of its own page.
 */

const guideKeys = new Set([...GUIDES.map((g) => g.key), ...GUIDE_DRAFTS.map((g) => g.key)]);

/** Indexable static pages and seed guides with their title in a language. */
const titles = (lng: SeoLocale) => [
  ...Object.entries(STATIC_PAGES)
    .filter(([, m]) => m.index !== false)
    .map(([path, m]) => ({ page: path, title: textIn(m.title, lng) })),
  ...GUIDES.filter((g) => g.pages[lng as keyof typeof g.pages]).map((g) => ({ page: `guide:${g.key}`, title: g.pages[lng as keyof typeof g.pages].title })),
  ...GUIDE_DRAFTS.filter((g) => g.locale === lng).map((g) => ({ page: `guide:${g.key}`, title: g.title })),
];

describe('keyword → page map', () => {
  it('gives every target keyword exactly one page per language (head terms + career page keywords)', () => {
    for (const l of SEO_LOCALES) {
      const shared = [...keywordOwners(l)].filter(([, pages]) => pages.length > 1).map(([k, pages]) => `${k}: ${pages.join(', ')}`);
      expect(shared, l).toEqual([]);
    }
  });

  it('only names pages that exist (static routes, career pages, seed guides)', () => {
    for (const l of SEO_LOCALES) {
      for (const [term, page] of Object.entries(HEAD_TERMS[l])) {
        if (page.startsWith('guide:')) expect(guideKeys.has(page.slice(6)), `${l} ${term} → ${page}`).toBe(true);
        else expect(isKnownRoute(page), `${l} ${term} → ${page}`).toBe(true);
        expect(normalizeTerm(term), 'head terms are written normalised').toBe(term.replace(/ı/g, 'i'));
      }
    }
  });

  it('lets no static page or guide title lead with a head term another page owns', () => {
    for (const l of SEO_LOCALES) {
      const wrong: string[] = [];
      for (const { page, title } of titles(l)) {
        const lead = leadingHeadTerm(title, l);
        if (!lead) continue;
        const owner = Object.entries(HEAD_TERMS[l]).find(([t]) => normalizeTerm(t) === lead)![1];
        if (owner !== page) wrong.push(`${page} "${title}" leads with "${lead}" (owner ${owner})`);
      }
      expect(wrong, l).toEqual([]);
    }
  });

  it('every page of the map has its own head term at the start of its title', () => {
    for (const l of SEO_LOCALES) {
      const own = new Map(titles(l).map((x) => [x.page, x.title]));
      for (const [term, page] of Object.entries(HEAD_TERMS[l])) {
        const title = own.get(page);
        if (!title) continue; // e.g. a guide without a seed text in this language
        expect(normalizeTerm(title).startsWith(normalizeTerm(term)), `${l} ${page}: "${title}" should start with "${term}"`).toBe(true);
      }
    }
  });

  it('matches on word boundaries and finds the owner of a tracked keyword', () => {
    expect(leadingHeadTerm('Almaniyada iş 2026: Azərbaycandan', 'az')).toBe('almaniyada iş');
    expect(leadingHeadTerm('Almaniyada işçi olmaq: iş, viza', 'az')).toBe('almaniyada işçi olmaq');
    expect(leadingHeadTerm('Работа в Германии для азербайджанцев 2026', 'ru')).toBe('работа в германии для азербайджанцев');
    expect(keywordOwner('Almaniyada TIR sürücüsü', 'az')?.page).toBe('/for/truck-driver');
    expect(keywordOwner('Almanya’da tır şoförü işi')).toEqual({ lng: 'tr', page: 'guide:driver-jobs' });
    expect(keywordOwner('Koch Ausbildung Germany')?.page).toBe('/ausbildung/koch');
    expect(keywordOwner('no such keyword at all')).toBeNull();
  });
});
