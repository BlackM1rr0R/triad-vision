import { describe, expect, it } from 'vitest';
import { alertMatches, alertPrefsSchema, prefsData } from '../../src/lib/jobAlerts/service.js';

const v = (over: Record<string, unknown> = {}) =>
  ({ profession: 'LKW-Fahrer', title: { de: 'x' }, germanLevel: 'A2', employmentType: 'FULL_TIME', city: 'Nürnberg', ...over }) as Parameters<typeof alertMatches>[1];

describe('job alerts: optional city', () => {
  const base = { professions: ['truck_driver'], germanLevel: null, visaTypes: null };

  it('no city (any) matches every city, as before', () => {
    expect(alertMatches({ ...base, city: null }, v())).toBe(true);
    expect(alertMatches(base, v())).toBe(true);
  });

  it('a city or Bundesland filters by the vacancy city (umlauts folded, state → its cities)', () => {
    expect(alertMatches({ ...base, city: 'Nuernberg' }, v())).toBe(true);
    expect(alertMatches({ ...base, city: 'Bayern' }, v())).toBe(true);
    expect(alertMatches({ ...base, city: 'Hamburg' }, v())).toBe(false);
    expect(alertMatches({ ...base, city: 'Hamburg' }, v({ city: null }))).toBe(true); // vacancy without a city still fits
  });

  it('the schema turns an empty city into "any" and keeps it absent when not sent', () => {
    expect(alertPrefsSchema.parse({ professions: ['truck_driver'], city: '  ' }).city).toBeNull();
    expect(alertPrefsSchema.parse({ professions: ['truck_driver'], city: ' Berlin ' }).city).toBe('Berlin');
    expect(alertPrefsSchema.parse({ professions: ['truck_driver'] }).city).toBeUndefined();
    expect(prefsData({ city: null })).toEqual({ city: null });
    expect(prefsData({})).toEqual({});
  });
});
