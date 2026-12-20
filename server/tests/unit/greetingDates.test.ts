import { describe, expect, it } from 'vitest';
import { birthdayAge, greetingKey, greetingWindowOpen, isFirstWorkDay, visaAnniversaryYears } from '../../src/lib/greetings/dates.js';
import { GREETING_TEXTS, asGreetingLocale } from '../../src/lib/greetings/texts.js';

// 10:00 Baku = 06:00 UTC
const baku = (iso: string) => new Date(`${iso}T06:00:00Z`);

describe('greeting dates', () => {
  it('birthday on the same calendar day in Baku, with the age reached', () => {
    expect(birthdayAge(new Date('1995-03-14T00:00:00Z'), baku('2027-03-14'))).toBe(32);
    expect(birthdayAge(new Date('1995-03-14T00:00:00Z'), baku('2027-03-15'))).toBeNull();
    expect(birthdayAge(null, baku('2027-03-14'))).toBeNull();
    // under 16 / nonsense dates: no greeting
    expect(birthdayAge(new Date('2020-03-14T00:00:00Z'), baku('2027-03-14'))).toBeNull();
  });

  it('29 February is celebrated on 28 February in other years', () => {
    const b = new Date('2000-02-29T00:00:00Z');
    expect(birthdayAge(b, baku('2027-02-28'))).toBe(27);
    expect(birthdayAge(b, baku('2028-02-28'))).toBeNull();
    expect(birthdayAge(b, baku('2028-02-29'))).toBe(28);
  });

  it('Baku day boundary: 21:30 UTC is already the next day in Baku', () => {
    expect(birthdayAge(new Date('1990-06-02T00:00:00Z'), new Date('2027-06-01T21:30:00Z'))).toBe(37);
  });

  it('visa anniversary from one full year, by the Baku day of the approval', () => {
    const approved = new Date('2026-05-10T21:00:00Z'); // 11 May in Baku
    expect(visaAnniversaryYears(approved, baku('2027-05-11'))).toBe(1);
    expect(visaAnniversaryYears(approved, baku('2027-05-10'))).toBeNull();
    expect(visaAnniversaryYears(approved, baku('2026-05-11'))).toBeNull(); // the approval day itself
    expect(visaAnniversaryYears(approved, baku('2029-05-11'))).toBe(3);
  });

  it('first work day only on the start date itself', () => {
    const start = new Date('2027-01-04T00:00:00Z');
    expect(isFirstWorkDay(start, baku('2027-01-04'))).toBe(true);
    expect(isFirstWorkDay(start, baku('2027-01-05'))).toBe(false);
    expect(isFirstWorkDay(start, baku('2028-01-04'))).toBe(false);
    expect(isFirstWorkDay(null, baku('2027-01-04'))).toBe(false);
  });

  it('one key per kind, subject and year; window from 09:00 Baku', () => {
    expect(greetingKey('birthday', 'u1', 2027)).toBe('greeting:birthday:u1:2027');
    expect(greetingKey('visa', 'u1', 2027)).not.toBe(greetingKey('visa', 'u1', 2028));
    expect(greetingWindowOpen(new Date('2027-01-04T04:30:00Z'))).toBe(false); // 08:30 Baku
    expect(greetingWindowOpen(new Date('2027-01-04T05:00:00Z'))).toBe(true); // 09:00 Baku
  });

  it('texts exist in every language and fall back to Azerbaijani', () => {
    expect(asGreetingLocale('tr')).toBe('az');
    for (const T of Object.values(GREETING_TEXTS)) {
      expect(T.birthdayTitle('Aysel')).toContain('Aysel');
      expect(T.visaTitle(2)).toMatch(/2/);
      expect(T.workBody('Muster GmbH')).toContain('Muster GmbH');
      expect(T.workBody(null)).not.toContain('null');
    }
  });
});
