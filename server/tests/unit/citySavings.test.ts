import { describe, expect, it } from 'vitest';
import type { CityCost } from '@prisma/client';
import { compareCitySavings, savingsSpread } from '../../src/lib/budget/compare.js';
import { DEFAULT_CITY_COSTS, publicCity } from '../../src/lib/budget/cities.js';

const cities = DEFAULT_CITY_COSTS.map((r, i) => publicCity({ ...r, id: `c${i}`, createdAt: new Date(), updatedAt: new Date() } as CityCost));
const input = { gross: 2800, household: 'single' as const, housing: 'wg' as const, children: 0, start: '2027-03-01' };

describe('compareCitySavings', () => {
  const rows = compareCitySavings(cities, input);

  it('lists only real cities, best savings first', () => {
    expect(rows.length).toBe(cities.filter((c) => c.kind === 'CITY').length);
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1].savingsMid).toBeGreaterThanOrEqual(rows[i].savingsMid);
  });

  it('savings are income minus the monthly costs', () => {
    for (const r of rows) {
      expect(r.savings[0]).toBeCloseTo(r.income - r.costs[1], -0.5);
      expect(r.savings[1]).toBeCloseTo(r.income - r.costs[0], -0.5);
      expect(r.costs[0]).toBeGreaterThan(r.rent[0]);
    }
  });

  it('Munich costs more than Leipzig, so Leipzig saves more', () => {
    const m = rows.find((r) => r.slug === 'muenchen')!;
    const l = rows.find((r) => r.slug === 'leipzig')!;
    expect(m.costs[0]).toBeGreaterThan(l.costs[0]);
    expect(l.savingsMid).toBeGreaterThan(m.savingsMid);
  });

  it('a higher salary saves more in every city', () => {
    const more = compareCitySavings(cities, { ...input, gross: 3600 });
    for (const r of more) expect(r.savingsMid).toBeGreaterThan(rows.find((x) => x.slug === r.slug)!.savingsMid);
  });

  it('a family costs more than a single person', () => {
    const fam = compareCitySavings(cities, { ...input, household: 'family', housing: 'flat', children: 1 });
    const b = fam.find((r) => r.slug === 'berlin')!;
    expect(b.costs[0]).toBeGreaterThan(rows.find((r) => r.slug === 'berlin')!.costs[0]);
  });

  it('spread = best minus worst per month and year', () => {
    const s = savingsSpread(rows)!;
    expect(s.best).toBe(rows[0].slug);
    expect(s.month).toBe(rows[0].savingsMid - rows[rows.length - 1].savingsMid);
    expect(s.year).toBe(s.month * 12);
    expect(savingsSpread(rows.slice(0, 1))).toBeNull();
  });
});
