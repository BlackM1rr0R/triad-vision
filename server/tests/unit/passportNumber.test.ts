import { describe, expect, it } from 'vitest';
import { normalizePassportNumber, validatePassportNumber } from '../../src/lib/passport/number.js';

const ok = (v: string, c?: string) => validatePassportNumber(v, c).ok;

describe('passport number validation', () => {
  it('normalizes', () => {
    expect(normalizePassportNumber(' c 0123-4567 ')).toBe('C01234567');
  });
  it.each([
    ['AZ', 'C01234567', 'C0123456'],
    ['AZ', 'AA1234567', 'AB1234567'],
    ['GE', '12AB34567', '1AB345678'],
    ['GE', '123456789', '12345678'],
    ['TR', 'U12345678', 'C12345678'],
    ['UA', 'AB123456', 'A1234567'],
    ['RU', '123456789', '12345678'],
    ['KZ', 'N12345678', 'C12345678'],
    ['UZ', 'AB1234567', 'A12345678'],
    ['PK', 'AB1234567', 'A1234567'],
    ['IN', 'K1234567', 'KA123456'],
    ['NG', 'A12345678', 'A1234567'],
    ['BD', 'BN0123456', 'B1234567'],
    ['BD', 'A12345678', 'AB12345678'],
    ['EG', 'A12345678', 'AB1234567'],
    ['PH', 'P1234567A', 'P12345678'],
    ['PH', 'EB1234567', 'E1234567'],
    ['KE', 'A1234567', 'A123456'],
    ['KE', 'AK1234567', 'AKX123456'],
    ['OTHER', 'X1234567', 'ABCDEFGH'],
  ])('%s accepts %s and rejects %s', (country, good, bad) => {
    expect(ok(good, country)).toBe(true);
    expect(ok(bad, country)).toBe(false);
  });
  it('uses the generic rule without a country', () => {
    expect(ok('C1234567')).toBe(true);
    expect(ok('C123')).toBe(false);
    expect(ok('1234567890')).toBe(false);
  });
  it('rejects ffggfg everywhere', () => {
    for (const c of [undefined, 'AZ', 'GE', 'TR', 'UA', 'RU', 'KZ', 'UZ', 'PK', 'IN', 'NG', 'BD', 'EG', 'PH', 'KE', 'OTHER']) expect(ok('ffggfg', c)).toBe(false);
    expect(validatePassportNumber('ffggfg', 'AZ')).toEqual({ ok: false, code: 'PASSPORT_NUMBER_INVALID' });
  });
});
