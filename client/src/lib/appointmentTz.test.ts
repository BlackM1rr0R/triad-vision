import { describe, expect, it } from 'vitest';
import { fmtAppointment, tzForPlace, tzLabel, wallInput } from './appointmentTz';

describe('appointment time zone (client)', () => {
  const at = '2026-12-21T12:00:00.000Z'; // 16:00 in Baku

  it('shows the time in the place zone with a label, whatever the browser zone', () => {
    expect(fmtAppointment(at, 'Asia/Baku', 'az')).toBe('21 dek 2026, 16:00, Bakı vaxtı');
    expect(fmtAppointment(at, null, 'az')).toContain('16:00, Bakı vaxtı'); // old appointments: Baku
    expect(fmtAppointment(at, 'Europe/Vilnius', 'en')).toContain('14:00');
    expect(fmtAppointment(at, 'Europe/Vilnius', 'en')).toContain('Lithuania time');
    expect(fmtAppointment(at, 'Asia/Baku', 'az', { label: false })).toBe('21 dek 2026, 16:00');
  });

  it('prefills the form with the wall time at the place', () => {
    expect(wallInput(at, 'Asia/Baku')).toBe('2026-12-21T16:00');
    expect(wallInput(at, 'Asia/Tbilisi')).toBe('2026-12-21T16:00');
    expect(wallInput(at, 'Europe/Istanbul')).toBe('2026-12-21T15:00');
    expect(wallInput(null, 'Asia/Baku')).toBe('');
  });

  it('zone of the place; labels per language', () => {
    expect(tzForPlace('Almaniya səfirliyi, Bakı')).toBe('Asia/Baku');
    expect(tzForPlace('Посольство Германии в Ташкенте')).toBe('Asia/Tashkent');
    expect(tzForPlace('Vilnius — driver training centre')).toBe('Europe/Vilnius');
    expect(tzForPlace('free text')).toBe('Asia/Baku');
    expect(tzLabel('Asia/Baku', 'de')).toBe('Ortszeit Baku');
    expect(tzLabel('Asia/Baku', 'ru')).toBe('время Баку');
  });
});
