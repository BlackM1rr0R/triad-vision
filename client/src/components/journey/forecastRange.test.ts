import { describe, expect, it } from 'vitest';
import { isForecastCellInvalid } from './forecastRange';

describe('isForecastCellInvalid', () => {
  it('allows empty cells, min 0 and 0-0', () => {
    expect(isForecastCellInvalid('', '', 'day')).toBe(false);
    expect(isForecastCellInvalid('0', '0', 'day')).toBe(false);
    expect(isForecastCellInvalid('0', '5', 'day')).toBe(false);
    expect(isForecastCellInvalid('0', '0', 'week')).toBe(false);
    expect(isForecastCellInvalid('2', '2', 'day')).toBe(false);
  });
  it('rejects half-filled cells, max below min, negatives and values over 730 days', () => {
    expect(isForecastCellInvalid('0', '', 'day')).toBe(true);
    expect(isForecastCellInvalid('', '0', 'day')).toBe(true);
    expect(isForecastCellInvalid('5', '0', 'day')).toBe(true);
    expect(isForecastCellInvalid('-1', '3', 'day')).toBe(true);
    expect(isForecastCellInvalid('0', '105', 'week')).toBe(true);
  });
});
