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
    // International candidates (lib/countries)
    expect(validatePassportNumber('ab 1234567', 'PK')).toEqual({ ok: true, value: 'AB1234567' });
    expect(validatePassportNumber('K1234567', 'IN').ok).toBe(true);
    expect(validatePassportNumber('KA123456', 'IN').ok).toBe(false);
    expect(validatePassportNumber('A12345678', 'NG').ok).toBe(true);
    expect(validatePassportNumber('A12345678', 'BD').ok).toBe(true);
    expect(validatePassportNumber('A12345678', 'EG').ok).toBe(true);
    expect(validatePassportNumber('P1234567A', 'PH').ok).toBe(true);
    expect(validatePassportNumber('AK1234567', 'KE').ok).toBe(true);
    expect(validatePassportNumber('A1234567', 'PK').ok).toBe(false);
  });
  it('rejects ffggfg for every country', () => {
    for (const c of [undefined, 'AZ', 'GE', 'TR', 'UA', 'RU', 'KZ', 'UZ', 'PK', 'IN', 'NG', 'BD', 'EG', 'PH', 'KE', 'OTHER']) expect(validatePassportNumber('ffggfg', c).ok).toBe(false);
  });
});
