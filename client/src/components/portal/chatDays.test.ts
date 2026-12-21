import { describe, expect, it } from 'vitest';
import { chatRows } from './chatDays';

const now = new Date(2026, 11, 21, 12, 0);
const m = (id: string, by: 'me' | 'team', at: Date) => ({ id, by, createdAt: at.toISOString() });

describe('chat day separators', () => {
  it('one separator per day, the sender only when the side or the day changes', () => {
    const rows = chatRows(
      [
        m('1', 'team', new Date(2026, 11, 18, 10, 0)),
        m('2', 'team', new Date(2026, 11, 18, 10, 1)),
        m('3', 'me', new Date(2026, 11, 20, 23, 59)),
        m('4', 'me', new Date(2026, 11, 21, 0, 1)),
        m('5', 'team', new Date(2026, 11, 21, 9, 0)),
      ],
      (x) => x.by === 'me',
      now,
    );
    expect(rows.map((r) => r.day)).toEqual(['date', null, 'yesterday', 'today', null]);
    expect(rows.map((r) => r.sender)).toEqual([true, false, true, true, true]);
    expect(rows.map((r) => r.mine)).toEqual([false, false, true, true, false]);
  });
});
