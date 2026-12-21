import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from '@/lib/contrast';

const css = readFileSync(resolve(__dirname, 'accents.css'), 'utf8');
const ACCENTS = ['blue', 'teal', 'violet', 'plum', 'graphite'];
/** Admin surfaces of index.css ([data-surface=admin]): card, canvas, sunken (+ raised in dark). */
const SURFACES = { light: ['#ffffff', '#f6f7f9', '#eef0f4'], dark: ['#151b26', '#0f141c', '#0b0f15', '#1b2230'] };

const block = (accent: string, dark: boolean) => {
  const sel = `:root:not(.a11y-contrast)${dark ? "[data-theme='dark']" : ''}[data-staff-accent='${accent}'] {`;
  const from = css.indexOf(sel);
  expect(from, sel).toBeGreaterThanOrEqual(0);
  const body = css.slice(from + sel.length, css.indexOf('}', from));
  return Object.fromEntries([...body.matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
};

describe('staff accents', () => {
  for (const accent of ACCENTS)
    for (const mode of ['light', 'dark'] as const)
      it(`${accent} / ${mode} meets WCAG AA`, () => {
        const c = block(accent, mode === 'dark');
        expect(contrastRatio(c['primary-contrast'], c.primary)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c['primary-contrast'], c['primary-hover'])).toBeGreaterThanOrEqual(4.5);
        for (const s of SURFACES[mode]) {
          expect(contrastRatio(c.link, s), `link on ${s}`).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(c['link-hover'], s), `link hover on ${s}`).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(c.focus, s), `focus on ${s}`).toBeGreaterThanOrEqual(3);
          expect(contrastRatio(c.primary, s), `button on ${s}`).toBeGreaterThanOrEqual(3);
        }
      });
});
