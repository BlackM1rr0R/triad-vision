import { computeBudget, type BudgetInput, type Household, type Housing } from './budget.js';
import type { PublicCity } from './cities.js';
import { CURRENT_PARAMS, type BudgetParams, type FederalState, type Range } from './params.js';

/**
 * "Hansı alman şəhərində nə qədər qənaət edərəm?" (/city-savings): the monthly budget of the first-month
 * calculator (computeBudget, same tables and payroll maths) for every real city at once, ranked by what is
 * left over per month. Pure: no database, no clock (the start date is passed in).
 */

export interface CompareInput {
  gross: number;
  household: Household;
  /** Families are always given a flat (computeBudget's rule); singles and couples may choose a WG / company room. */
  housing: Housing;
  children: number;
  start: string;
}

export interface CitySavings {
  slug: string;
  name: string;
  state: string | null;
  sizeClass: string;
  /** Net pay (+ Kindergeld) per month, EUR. */
  income: number;
  net: number;
  /** Monthly costs [low, high] and the rent part of it. */
  costs: Range;
  rent: Range;
  /** Left over per month [worst, best] and its middle (the sort key). */
  savings: Range;
  savingsMid: number;
  /** Share of the net income left over (middle), 0–1; negative when the costs are higher. */
  savingsRate: number;
}

const mid = (r: Range) => Math.round((r[0] + r[1]) / 2);

export const compareCitySavings = (cities: readonly PublicCity[], input: CompareInput, P: BudgetParams = CURRENT_PARAMS): CitySavings[] =>
  cities
    .filter((c) => c.kind === 'CITY')
    .map((city) => {
      const budget: BudgetInput = {
        gross: input.gross,
        taxClass: input.household === 'single' ? 1 : 3,
        church: false,
        age: 30,
        state: (city.state ?? 'NW') as FederalState,
        household: input.household,
        children: input.household === 'family' ? Math.max(1, input.children) : 0,
        housing: input.housing,
        companyRent: null,
        start: input.start,
        arrival: null,
        blockedAccountYear: 0,
      };
      const r = computeBudget(budget, city, P);
      const rent = r.monthly.items.find((i) => i.key === 'rent')?.amount ?? ([0, 0] as Range);
      const savingsMid = mid(r.monthly.remaining);
      const income = Math.round(r.monthly.income.total);
      return {
        slug: city.slug,
        name: city.name,
        state: city.state,
        sizeClass: city.sizeClass,
        income,
        net: Math.round(r.monthly.income.net),
        costs: r.monthly.total,
        rent,
        savings: r.monthly.remaining,
        savingsMid,
        savingsRate: income > 0 ? Math.round((savingsMid / income) * 1000) / 1000 : 0,
      };
    })
    .sort((a, b) => b.savingsMid - a.savingsMid || a.name.localeCompare(b.name));

/** Average gap between the best and the worst city per month and year (the headline of the page). */
export const savingsSpread = (rows: readonly CitySavings[]) => {
  if (rows.length < 2) return null;
  const best = rows[0];
  const worst = rows[rows.length - 1];
  const month = best.savingsMid - worst.savingsMid;
  return { best: best.slug, worst: worst.slug, month, year: month * 12 };
};
