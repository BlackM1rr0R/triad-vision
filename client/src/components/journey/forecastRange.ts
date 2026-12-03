export const MAX_FORECAST_DAYS = 730;
export type ForecastUnitInput = 'day' | 'week';

export const toForecastDays = (v: string, unit: ForecastUnitInput) => Math.round(Number(v) * (unit === 'week' ? 7 : 1));

/**
 * Is the min / max pair of a forecast cell valid? Both empty = no override (valid); one empty = incomplete (invalid);
 * otherwise min >= 0 and max >= min in whole days (0 and 0–0 are allowed), at most MAX_FORECAST_DAYS.
 */
export const isForecastCellInvalid = (min: string, max: string, unit: ForecastUnitInput): boolean => {
  const lo = min.trim();
  const hi = max.trim();
  if (!lo && !hi) return false;
  if (!lo || !hi) return true;
  const a = toForecastDays(lo, unit);
  const b = toForecastDays(hi, unit);
  return !Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b < a || b > MAX_FORECAST_DAYS;
};
