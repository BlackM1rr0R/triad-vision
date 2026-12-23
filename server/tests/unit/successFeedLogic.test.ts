import { describe, expect, it } from 'vitest';
import { MAX_EVENTS, MIN_EVENTS, buildFeed, cleanLabel, makeCache, roundToHour, type RawEvent } from '../../src/lib/successFeed/logic.js';

const now = new Date('2026-12-25T12:34:56Z');
const ev = (hoursAgo: number, over: Partial<RawEvent> = {}): RawEvent => ({ kind: 'VISA_APPROVED', profession: 'Pflegefachkraft', city: 'Hamburg', at: new Date(now.getTime() - hoursAgo * 3_600_000), ...over });

describe('success feed anonymisation', () => {
  it('rounds the time down to the hour', () => {
    expect(roundToHour(new Date('2026-12-25T12:34:56Z')).toISOString()).toBe('2026-12-25T12:00:00.000Z');
  });

  it('returns nothing below the threshold, so the ticker hides', () => {
    expect(MIN_EVENTS).toBe(3);
    expect(buildFeed([ev(1), ev(2)], now)).toEqual([]);
    expect(buildFeed([ev(1), ev(2), ev(3)], now)).toHaveLength(3);
  });

  it('counts only the last 30 days and caps at 10, newest first', () => {
    const many = Array.from({ length: 14 }, (_, i) => ev(i + 1));
    const feed = buildFeed(many, now);
    expect(feed).toHaveLength(MAX_EVENTS);
    expect(feed[0]!.at > feed[1]!.at).toBe(true);
    // two old events do not reach the threshold
    expect(buildFeed([ev(1), ev(2), ev(24 * 31)], now)).toEqual([]);
  });

  it('exposes only kind, profession, city and time', () => {
    const [first] = buildFeed([ev(1), ev(2, { kind: 'ARRIVED' }), ev(3)], now);
    expect(Object.keys(first!).sort()).toEqual(['at', 'city', 'kind', 'profession']);
  });

  it('drops labels that are not plain words (digits, e-mail, long text)', () => {
    expect(cleanLabel('Pflegefachkraft (m/w/d)')).toBe('Pflegefachkraft (m/w/d)');
    expect(cleanLabel('anna@example.com')).toBeNull();
    expect(cleanLabel('TV-2026-1234')).toBeNull();
    expect(cleanLabel('x'.repeat(80))).toBeNull();
    expect(cleanLabel('  ')).toBeNull();
    expect(cleanLabel(null)).toBeNull();
  });

  it('caches for 10 minutes', async () => {
    const cache = makeCache<number>();
    let n = 0;
    const load = async () => ++n;
    expect(await cache.get(load, 0)).toBe(1);
    expect(await cache.get(load, 9 * 60_000)).toBe(1);
    expect(await cache.get(load, 10 * 60_000 + 1)).toBe(2);
  });
});
