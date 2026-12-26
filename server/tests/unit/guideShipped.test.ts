import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GUIDE_FIELDS, GUIDE_REVISIONS, guideFieldHash, REVISABLE_GUIDES } from '../../prisma/seed/guides/revisions.js';
import { GUIDE_LOCALES } from '../../prisma/seed/guides/types.js';

/**
 * Seeds never overwrite a guide that is already in the database: a changed text only reaches the live site through a
 * revision (prisma/seed/guides/revisions.ts). In 2026-11 a fact check changed 14 pages without one and production kept
 * the old text. This test compares the texts with the recorded hashes (guideShipped.json, short SHA-256).
 *
 * It fails after a text change? Add a revision whose `previous` is the full hash of the old text, then update the
 * recorded hash. A new guide only needs its line in the JSON.
 */
const recorded = JSON.parse(readFileSync(fileURLToPath(new URL('./guideShipped.json', import.meta.url)), 'utf8')) as Record<string, string>;

describe('shipped guide texts', () => {
  it('have not changed without a revision', () => {
    const now: Record<string, string> = {};
    for (const g of REVISABLE_GUIDES) {
      for (const l of GUIDE_LOCALES) {
        const p = g.pages[l];
        if (p) now[`${g.key}:${l}`] = GUIDE_FIELDS.map((f) => guideFieldHash(f, p[f]).slice(0, 12)).join(' ');
      }
    }
    expect(now).toEqual(recorded);
  });

  it('every revision points to a guide and language that exists', () => {
    for (const r of GUIDE_REVISIONS) for (const l of Object.keys(r.previous)) expect(recorded[`${r.key}:${l}`], `${r.id} ${l}`).toBeDefined();
  });
});
