import { describe, expect, it } from 'vitest';
import { DEFAULT_WEEKLY, bakuDayKey, generateSlots, normalizeWeekly, parseVirtualSlotId, virtualSlotId } from '../../src/lib/officeAvailability.js';

// 2026-12-01 is a Tuesday. 06:00 UTC = 10:00 in Baku (UTC+4).
const NOW = new Date('2026-12-01T06:00:00Z');
const baku = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+04:00`);

describe('office availability slots', () => {
  it('generates Mon-Fri 09:00-18:00 in Asia/Baku, 30 minute slots, skipping the past and weekends', () => {
    const slots = generateSlots({ weekly: DEFAULT_WEEKLY, now: NOW, days: 7 });
    // Tuesday: 10:00 now -> first slot 10:00 (not earlier than now), last 17:30.
    expect(slots[0]!.startsAt.toISOString()).toBe(baku('2026-12-01', '10:00').toISOString());
    const days = new Set(slots.map((s) => bakuDayKey(s.startsAt)));
    expect([...days]).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07']); // 5-6 Dec = weekend
    const wed = slots.filter((s) => bakuDayKey(s.startsAt) === '2026-12-02');
    expect(wed).toHaveLength(18);
    expect(wed[17]!.endsAt.toISOString()).toBe(baku('2026-12-02', '18:00').toISOString());
  });

  it('honours the minimum notice and covers 21 days by default', () => {
    const slots = generateSlots({ weekly: DEFAULT_WEEKLY, now: NOW, minNoticeMs: 2 * 3600_000 });
    expect(slots[0]!.startsAt.toISOString()).toBe(baku('2026-12-01', '12:00').toISOString());
    expect(bakuDayKey(slots[slots.length - 1]!.startsAt)).toBe('2026-12-21'); // Monday of the third week
  });

  it('removes blocked days, blocked hours and existing bookings', () => {
    const slots = generateSlots({
      weekly: DEFAULT_WEEKLY,
      now: NOW,
      days: 4,
      timeOff: [
        { day: '2026-12-02', fromMin: null, toMin: null },
        { day: '2026-12-03', fromMin: 9 * 60, toMin: 17 * 60 },
      ],
      busy: [{ startsAt: baku('2026-12-04', '09:30'), endsAt: baku('2026-12-04', '10:00') }],
    });
    const byDay = (d: string) => slots.filter((s) => bakuDayKey(s.startsAt) === d).map((s) => s.startsAt.toISOString());
    expect(byDay('2026-12-02')).toEqual([]);
    expect(byDay('2026-12-03')).toEqual([baku('2026-12-03', '17:00').toISOString(), baku('2026-12-03', '17:30').toISOString()]);
    expect(byDay('2026-12-04')).toHaveLength(17);
    expect(byDay('2026-12-04')).not.toContain(baku('2026-12-04', '09:30').toISOString());
  });

  it('respects a custom slot length and only whole slots', () => {
    const slots = generateSlots({ weekly: { '2': [{ from: 600, to: 700 }] }, slotMinutes: 45, now: new Date('2026-11-30T00:00:00Z'), days: 2 });
    expect(slots.map((s) => s.startsAt.toISOString())).toEqual([baku('2026-12-01', '10:00').toISOString(), baku('2026-12-01', '10:45').toISOString()]);
  });

  it('normalizes schedules and virtual slot ids', () => {
    expect(normalizeWeekly({ '1': [{ from: 600, to: 700 }, { from: 650, to: 800 }, { from: 900, to: 800 }], '9': [{ from: 1, to: 2 }] })).toEqual({ '1': [{ from: 600, to: 800 }] });
    const t = new Date('2026-12-02T05:00:00Z');
    expect(parseVirtualSlotId(virtualSlotId('abc123', t))).toEqual({ staffId: 'abc123', startsAt: t });
    expect(parseVirtualSlotId('cmabc')).toBeNull();
  });
});
