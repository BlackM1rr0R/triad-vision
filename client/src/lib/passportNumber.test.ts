import { describe, expect, it } from 'vitest';
import { normalizePassportNumber, validatePassportNumber } from './passportNumber';

describe('passportNumber', () => {
  it('normalizes and validates per country', () => {
    expect(normalizePassportNumber(' c 0123-4567 ')).toBe('C01234567');
    expect(validatePassportNumber('c 0123-4567', 'AZ')).toEqual({ ok: true, value: 'C01234567' });
    expect(validatePassportNumber('C01234567', 'TR').ok).toBe(false);
    expect(validatePassportNumber('U12345678', 'TR').ok).toBe(true);
    expect(validatePassportNumber('AB123456', 'UA').ok).toBe(true);
    expect(validatePassportNumber('X1234567').ok).toBe(true);
  });
  it('rejects ffggfg for every country', () => {
    for (const c of [undefined, 'AZ', 'GE', 'TR', 'UA', 'RU', 'KZ', 'UZ', 'OTHER']) expect(validatePassportNumber('ffggfg', c).ok).toBe(false);
  });
});
