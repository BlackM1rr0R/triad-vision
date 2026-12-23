import { describe, expect, it } from 'vitest';
import { computeEtaTable, estimateFor, MIN_SAMPLES, percentile } from '../../src/lib/visaEta/logic.js';

const now = new Date('2026-06-01T00:00:00Z');
const day = (n: number) => new Date(now.getTime() - n * 86_400_000);
const mk = (daysBeforeEnd: number, approvedAgo = 10, status = 'DECISION_PENDING') => ({
  approvedAt: day(approvedAgo),
  events: [{ toStatus: status, createdAt: day(approvedAgo + daysBeforeEnd) }],
});

describe('visa ETA logic', () => {
  it('percentile interpolates', () => {
    expect(percentile([10, 20, 30, 40, 50], 0.5)).toBe(30);
    expect(percentile([10, 20, 30, 40, 50], 0.25)).toBe(20);
    expect(percentile([], 0.5)).toBe(0);
  });

  it('median and 25-75 range per status; needs enough samples', () => {
    const cases = [10, 20, 30, 40, 50].map((d) => mk(d));
    const t = computeEtaTable(cases, now);
    expect(t.DECISION_PENDING).toMatchObject({ n: 5, p25: 20, median: 30, p75: 40 });
    expect(computeEtaTable(cases.slice(0, MIN_SAMPLES - 1), now)).toEqual({});
  });

  it('ignores cases approved more than 18 months ago and final statuses; the last entry wins', () => {
    const old = [10, 20, 30, 40, 50].map((d) => mk(d, 600));
    expect(computeEtaTable(old, now)).toEqual({});
    const back = {
      approvedAt: day(0),
      events: [
        { toStatus: 'EMBASSY_REVIEW', createdAt: day(50) },
        { toStatus: 'EMBASSY_DOCUMENTS', createdAt: day(40) },
        { toStatus: 'EMBASSY_REVIEW', createdAt: day(20) },
        { toStatus: 'APPROVED', createdAt: day(0) },
      ],
    };
    const t = computeEtaTable(Array(5).fill(back), now);
    expect(t.EMBASSY_REVIEW.median).toBe(20);
    expect(t.APPROVED).toBeUndefined();
  });

  it('estimate counts from when the case entered its status; null when final, thin or already slower', () => {
    const t = computeEtaTable([10, 20, 30, 40, 50].map((d) => mk(d)), now);
    const entered = day(5);
    const e = estimateFor(t, 'DECISION_PENDING', entered, now)!;
    expect(e.basedOn).toBe(5);
    expect(new Date(e.median).getTime()).toBe(entered.getTime() + 30 * 86_400_000);
    expect(new Date(e.from).getTime()).toBeLessThan(new Date(e.to).getTime());
    expect(estimateFor(t, 'APPROVED', entered, now)).toBeNull();
    expect(estimateFor(t, 'CONTRACT_SENT', entered, now)).toBeNull();
    expect(estimateFor(t, 'DECISION_PENDING', day(200), now)).toBeNull();
  });
});
