import { describe, expect, it } from 'vitest';
import { ANMELDUNG_TEXTS, anmeldungReminderDue, FIRST30_STEPS, first30Rows } from '../../src/lib/firstWeeks/index.js';

const DAY = 24 * 60 * 60 * 1000;

describe('first30Rows', () => {
  it('lists every step in guide order with done and date', () => {
    const at = new Date('2026-11-03T10:00:00Z');
    const rows = first30Rows([
      { itemId: 'step:bank', completedAt: at },
      { itemId: 'step:anmeldung', completedAt: null }, // un-ticked row
      { itemId: 'step:unknown', completedAt: at },
    ]);
    expect(rows.map((r) => r.key)).toEqual([...FIRST30_STEPS]);
    expect(rows.find((r) => r.key === 'bank')).toEqual({ key: 'bank', done: true, doneAt: at.toISOString() });
    expect(rows.find((r) => r.key === 'anmeldung')).toEqual({ key: 'anmeldung', done: false, doneAt: null });
    expect(rows.filter((r) => r.done)).toHaveLength(1);
  });
});

describe('anmeldungReminderDue', () => {
  const now = new Date('2026-12-01T09:00:00Z');
  it('is due from 14 days after the arrival when not ticked', () => {
    expect(anmeldungReminderDue(new Date(now.getTime() - 14 * DAY), false, now)).toBe(true);
    expect(anmeldungReminderDue(new Date(now.getTime() - 13 * DAY), false, now)).toBe(false);
  });
  it('never when ticked, without an arrival, or for old arrivals', () => {
    expect(anmeldungReminderDue(new Date(now.getTime() - 20 * DAY), true, now)).toBe(false);
    expect(anmeldungReminderDue(null, false, now)).toBe(false);
    expect(anmeldungReminderDue(new Date(now.getTime() - 60 * DAY), false, now)).toBe(false);
  });
  it('has a text in every language', () => {
    for (const l of ['az', 'de', 'en', 'ru'] as const) expect(ANMELDUNG_TEXTS[l].title && ANMELDUNG_TEXTS[l].body && ANMELDUNG_TEXTS[l].cta).toBeTruthy();
  });
});
