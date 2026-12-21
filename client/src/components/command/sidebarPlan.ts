/**
 * Pure helpers of the admin sidebar and breadcrumb (tests: sidebarPlan.test.ts).
 */

/** Entries of a long group that stay visible without "Daha çox". */
export const GROUP_LIMIT = 5;

/**
 * Splits a sidebar group: the first entries, the current page, entries with a counter and the ones in `keep` stay
 * visible (in their usual order); the rest goes behind "Daha çox". One entry alone is never hidden.
 */
export const splitGroup = <T extends { id: string; badge?: unknown }>(items: T[], opts: { activeId?: string; keep?: ReadonlySet<string>; limit?: number } = {}): { shown: T[]; hidden: T[] } => {
  const limit = opts.limit ?? GROUP_LIMIT;
  const stays = (i: T, n: number) => n < limit || !!i.badge || i.id === opts.activeId || !!opts.keep?.has(i.id);
  const hidden = items.filter((i, n) => !stays(i, n));
  if (hidden.length <= 1) return { shown: items, hidden: [] };
  return { shown: items.filter((i, n) => stays(i, n)), hidden };
};

/** Parents of the breadcrumb without a name that repeats the next level ("Müraciətlər / Müraciətlər" → "Müraciətlər"). */
export const crumbParents = (parents: string[], title: string): string[] => {
  const same = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
  return parents.filter((c, i) => c.trim() !== '' && !same(c, parents[i + 1] ?? title));
};
