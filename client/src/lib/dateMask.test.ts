import { describe, expect, it } from 'vitest';
import { isoToMask, maskFromInput, outOfRange, parseMask } from './dateMask';

describe('dateMask', () => {
  it('advances day → month → year by itself', () => {
    expect(maskFromInput('1', 'date')).toBe('1');
    expect(maskFromInput('12', 'date')).toBe('12.');
    expect(maskFromInput('1205', 'date')).toBe('12.05.');
    expect(maskFromInput('12052027', 'date')).toBe('12.05.2027');
    expect(maskFromInput('12.05.2027', 'date')).toBe('12.05.2027');
  });

  it('pads a first digit that cannot start a two-digit value', () => {
    expect(maskFromInput('4', 'date')).toBe('04.');
    expect(maskFromInput('125', 'date')).toBe('12.05.');
    expect(maskFromInput('3', 'date')).toBe('3');
    expect(maskFromInput('9', 'time')).toBe('09:');
    expect(maskFromInput('1475', 'time')).toBe('14:07');
  });

  it('goes through hour and minute in datetime mode', () => {
    expect(maskFromInput('120520271430', 'datetime')).toBe('12.05.2027 14:30');
    expect(maskFromInput('12052027', 'datetime')).toBe('12.05.2027 ');
    expect(maskFromInput('12052027', 'datetime', false)).toBe('12.05.2027');
  });

  it('lets Backspace remove a separator', () => {
    expect(maskFromInput('12.', 'date', false)).toBe('12');
    expect(maskFromInput('12.05', 'date', false)).toBe('12.05');
  });

  it('parses to ISO and rejects impossible values', () => {
    expect(parseMask('12.05.2027', 'date')).toEqual({ iso: '2027-05-12', error: null });
    expect(parseMask('14:30', 'time')).toEqual({ iso: '14:30', error: null });
    expect(parseMask('12.05.2027 14:30', 'datetime')).toEqual({ iso: '2027-05-12T14:30', error: null });
    expect(parseMask('', 'date')).toEqual({ iso: '', error: null });
    expect(parseMask('12.05', 'date')).toEqual({ iso: null, error: 'incomplete' });
    expect(parseMask('31.02.2027', 'date').error).toBe('invalid');
    expect(parseMask('29.02.2028', 'date').iso).toBe('2028-02-29');
    expect(parseMask('29.02.2027', 'date').error).toBe('invalid');
    expect(parseMask('12.13.2027', 'date').error).toBe('invalid');
    expect(parseMask('24:00', 'time').error).toBe('invalid');
    expect(parseMask('12:60', 'time').error).toBe('invalid');
  });

  it('round-trips ISO values', () => {
    expect(isoToMask('2027-05-12', 'date')).toBe('12.05.2027');
    expect(isoToMask('2027-05-12T14:30', 'datetime')).toBe('12.05.2027 14:30');
    expect(isoToMask('14:30', 'time')).toBe('14:30');
    expect(isoToMask('garbage', 'date')).toBe('');
    expect(isoToMask(null, 'date')).toBe('');
  });

  it('compares the day against min / max', () => {
    expect(outOfRange('2027-05-12', '2027-05-13')).toBe(true);
    expect(outOfRange('2027-05-12T10:00', undefined, '2027-05-12')).toBe(false);
    expect(outOfRange('2027-05-14', '2027-05-13', '2027-05-20')).toBe(false);
  });
});
