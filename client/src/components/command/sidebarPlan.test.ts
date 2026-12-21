import { describe, expect, it } from 'vitest';
import { crumbParents, splitGroup } from './sidebarPlan';
import { NAV_GROUPS, STAFF_NAV } from './navRegistry';

const list = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}` }) as { id: string; badge?: string });
const ids = (l: { id: string }[]) => l.map((i) => i.id);

describe('splitGroup', () => {
  it('keeps short groups whole and never hides a single entry', () => {
    expect(splitGroup(list(5)).hidden).toEqual([]);
    expect(splitGroup(list(6)).hidden).toEqual([]);
    expect(ids(splitGroup(list(8)).hidden)).toEqual(['p6', 'p7', 'p8']);
  });

  it('always shows the current page, counters and kept entries, in the usual order', () => {
    const items = list(12);
    items[7].badge = 'users';
    const s = splitGroup(items, { activeId: 'p10', keep: new Set(['p12']) });
    expect(ids(s.shown)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'p8', 'p10', 'p12']);
    expect(ids(s.hidden)).toEqual(['p6', 'p7', 'p9', 'p11']);
  });

  it('loses no page of the real menu', () => {
    for (const g of NAV_GROUPS) {
      const items = STAFF_NAV.filter((i) => i.group === g.key);
      for (const activeId of [undefined, items.at(-1)?.id]) {
        const s = splitGroup(items, { activeId });
        expect([...ids(s.shown), ...ids(s.hidden)].sort(), g.key).toEqual(ids(items).sort());
        if (activeId) expect(ids(s.shown)).toContain(activeId);
      }
    }
  });
});

describe('crumbParents', () => {
  it('drops a level that repeats the next one', () => {
    expect(crumbParents(['Müraciətlər'], 'Müraciətlər')).toEqual([]);
    expect(crumbParents(['Müraciətlər', 'müraciətlər '], 'TV-2026-0001')).toEqual(['müraciətlər ']);
    expect(crumbParents(['Müraciətlər', 'Kanban'], 'Kanban')).toEqual(['Müraciətlər']);
    expect(crumbParents(['Sistem', 'Komanda'], 'İstifadəçilər')).toEqual(['Sistem', 'Komanda']);
  });
});
