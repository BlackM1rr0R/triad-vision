import { describe, expect, it } from 'vitest';
import { firstGermanCity, germanCityName } from '../../src/lib/destinationCity.js';
import { addressLine, readAddress } from '../../src/lib/arrival/address.js';

describe('destination city', () => {
  it('accepts real German cities (name, alias, case-insensitive)', () => {
    expect(germanCityName('Berlin')).toBe('Berlin');
    expect(germanCityName('munich')).toBe('München');
    expect(germanCityName('Hanover')).toBe('Hannover');
  });

  it('rejects Baku-like and empty values', () => {
    expect(germanCityName('Bak')).toBeNull();
    expect(germanCityName('Baku')).toBeNull();
    expect(germanCityName('Bakı')).toBeNull();
    expect(germanCityName('')).toBeNull();
    expect(germanCityName(null)).toBeNull();
  });

  it('takes the first candidate that is a German city', () => {
    expect(firstGermanCity('Bak', null, 'Hamburg', 'Berlin')).toBe('Hamburg');
    expect(firstGermanCity('Bak', undefined)).toBeNull();
  });
});

describe('arrival address', () => {
  const ok = { street: 'Musterstraße 5', postalCode: '10115', city: 'Berlin', contactName: 'Abdulla', contactPhone: '+49 30 1', note: null, mapsUrl: 'https://maps.google.com/?q=x' };

  it('reads a stored address and formats the line', () => {
    const a = readAddress(ok);
    expect(a && addressLine(a)).toBe('Musterstraße 5, 10115 Berlin');
  });

  it('rejects malformed addresses and non-https links', () => {
    expect(readAddress(null)).toBeNull();
    expect(readAddress({ ...ok, postalCode: '123' })).toBeNull();
    expect(readAddress({ ...ok, mapsUrl: 'javascript:alert(1)' })).toBeNull();
  });
});
