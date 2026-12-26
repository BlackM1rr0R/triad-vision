import { describe, expect, it } from 'vitest';
import { GUIDES } from '../../prisma/seed/guides/index.js';
import { GUIDE_DRAFTS } from '../../prisma/seed/guideDrafts/index.js';
import { SEO_LOCALES, STATIC_PAGES, type SeoLocale } from '../../src/lib/seoCatalogue.js';

type TopicGroup = 'work' | 'visa' | 'recognition' | 'employer' | 'professions';
type TopicLink = readonly [path: string, label: string];
// Another package: loaded at run time (a variable specifier keeps it out of this tsconfig's rootDir).
const CLIENT_MODULE = '../../../client/src/lib/topicLinks.ts';
const { footerTopics, TOPIC_HEADINGS, TOPIC_LINKS } = (await import(CLIENT_MODULE)) as {
  footerTopics: (lng: SeoLocale) => TopicLink[];
  TOPIC_HEADINGS: Record<SeoLocale, Record<TopicGroup | 'popular', string>>;
  TOPIC_LINKS: Record<SeoLocale, Record<TopicGroup, TopicLink[]>>;
};

/** The sitewide links to the guides and hubs (client/src/lib/topicLinks.ts) must never lead to a missing page. */
describe('topic links', () => {
  const GROUPS: TopicGroup[] = ['work', 'visa', 'recognition', 'employer', 'professions'];

  for (const lng of SEO_LOCALES) {
    it(`${lng}: every link is a shipped guide of this language or a static page, with a label`, () => {
      const slugs = new Set<string>();
      for (const guide of GUIDES) {
        const page = (guide.pages as Partial<Record<string, { slug: string }>>)[lng];
        if (page) slugs.add(page.slug);
      }
      for (const d of GUIDE_DRAFTS) if (d.locale === lng) slugs.add(d.slug);
      const links = GROUPS.flatMap((g) => TOPIC_LINKS[lng][g]);
      for (const [path, label] of links) {
        const slug = /^\/guides\/(.+)$/.exec(path)?.[1];
        expect(slug ? slugs.has(slug) : path in STATIC_PAGES, `${lng} ${path}`).toBe(true);
        expect(label.trim().length, path).toBeGreaterThan(1);
      }
      for (const g of GROUPS) expect(new Set(TOPIC_LINKS[lng][g].map(([p]) => p)).size, g).toBe(TOPIC_LINKS[lng][g].length);
      const footer = footerTopics(lng);
      expect(footer.length).toBeGreaterThanOrEqual(10);
      expect(new Set(footer.map(([p]) => p)).size).toBe(footer.length);
      for (const g of [...GROUPS, 'popular' as const]) expect(TOPIC_HEADINGS[lng][g]).toBeTruthy();
    });
  }
});
