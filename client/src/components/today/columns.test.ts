import { describe, expect, it } from 'vitest';
import type { WorkItem } from './api';
import { buildTodayColumns } from './columns';

// A fixed local noon keeps "today" stable in any time zone.
const NOW = new Date(2030, 4, 15, 12, 0, 0).getTime();
const at = (h: number) => new Date(NOW + h * 3_600_000).toISOString();
const item = (id: string, kind: WorkItem['kind'], extra: Partial<WorkItem> = {}): WorkItem => ({
  id, kind, category: 'other', title: id, subtitle: null, priority: 'NORMAL', dueAt: null, since: at(-48), ageHours: 48, overdue: false, bucket: 'today', link: '/', refs: {}, assignee: null, actions: [], ...extra,
});
const ids = (l: WorkItem[]) => l.map((i) => i.id);

describe('buildTodayColumns', () => {
  it('puts every row in one column and counts the rest', () => {
    const c = buildTodayColumns(
      [
        item('late-doc', 'doc_review', { overdue: true, bucket: 'overdue' }),
        item('doc', 'doc_review'),
        item('msg', 'client_message'),
        item('task', 'task'),
        item('waits-for-employer', 'employer_decision'),
        item('in-3-days', 'appointment', { dueAt: at(72), bucket: 'week' }),
      ],
      NOW,
    );
    expect(ids(c.overdue)).toEqual(['late-doc']);
    expect(ids(c.waiting)).toEqual(['doc', 'msg']);
    expect(c.agenda).toEqual([]);
    expect(c.rest).toBe(3);
  });
  it("today's appointments stay in the agenda by time, also once their time has passed", () => {
    const c = buildTodayColumns(
      [item('16h', 'interview', { refs: { startsAt: at(4) } }), item('10h', 'appointment', { dueAt: at(-2), overdue: true, bucket: 'overdue' }), item('yesterday', 'appointment', { dueAt: at(-26) })],
      NOW,
    );
    expect(ids(c.agenda)).toEqual(['10h', '16h']);
    expect(ids(c.overdue)).toEqual(['yesterday']);
  });
});
