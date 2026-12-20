import fs from 'node:fs';
import path from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, seed, signIn, test } from '../fixtures';
import { repoRoot } from '../env';

/*
 * axe-core (WCAG 2.2 A/AA) with real data: the CI smoke test (scripts/ci/a11y-smoke.mjs) checks the built
 * public shell without an API; this one runs against the seeded API, so vacancy cards / detail and the client
 * cabinet are audited too — light and dark theme. Fails on serious / critical violations.
 */

// axe-core is a root devDependency (also used by scripts/ci/a11y-smoke.mjs).
const axeSource = fs.readFileSync(path.join(repoRoot, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const FAIL_ON = new Set(['serious', 'critical']);
const THEMES = ['light', 'dark'] as const;

interface Violation {
  id: string;
  impact: string | null;
  help: string;
  nodes: { target: string[]; html: string }[];
}

const setTheme = (context: BrowserContext, theme: (typeof THEMES)[number]) =>
  context.addInitScript((t) => {
    try {
      sessionStorage.setItem('tv_intro', '1');
      localStorage.setItem('tv_prefs', JSON.stringify({ theme: t }));
    } catch {
      /* storage unavailable */
    }
  }, theme);

/** Scrolls once through the page (scroll-triggered reveals reach their end state), then runs axe. */
const audit = async (page: Page) => {
  await page.evaluate(async () => {
    const step = Math.max(200, Math.floor(window.innerHeight * 0.7));
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 80));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(1500);
  await page.addScriptTag({ content: axeSource });
  const violations = await page.evaluate(
    async (tags) =>
      (
        await (window as unknown as { axe: { run: (ctx: Document, o: object) => Promise<{ violations: Violation[] }> } }).axe.run(document, {
          runOnly: { type: 'tag', values: tags },
          resultTypes: ['violations'],
        })
      ).violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 5).map((n) => ({ target: n.target, html: n.html.slice(0, 200) })) })),
    TAGS,
  );
  return violations.filter((v) => FAIL_ON.has(v.impact ?? ''));
};

test.use({ reducedMotion: 'reduce', viewport: { width: 1280, height: 900 } });

for (const theme of THEMES) {
  test.describe(`axe (${theme})`, () => {
    test('public pages with data: jobs list, vacancy detail, stories', async ({ context, page }) => {
      await setTheme(context, theme);
      const { vacancy } = seed();
      for (const path of ['/jobs', `/jobs/${vacancy.slug}`, '/stories', '/cities']) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
        expect(await audit(page), `${path} (${theme})`).toEqual([]);
      }
    });

    test('client cabinet: home, case, profile', async ({ context, page }) => {
      await setTheme(context, theme);
      const c = seed().clients.viewer;
      await signIn(context, c);
      for (const path of ['/account', `/account/cases/${c.caseId}`, '/account/profile']) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
        expect(await audit(page), `${path} (${theme})`).toEqual([]);
      }
    });
  });
}
