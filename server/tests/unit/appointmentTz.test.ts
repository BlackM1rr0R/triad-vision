import { describe, expect, it } from 'vitest';
import { appointmentInstant, apptTz, isAppointmentAt, formatAppointment, tzForPlace, tzLabel } from '../../src/lib/caseAppointment/tz.js';

describe('appointment time zone (lib/caseAppointment/tz)', () => {
  it('reads the wall time staff entered in the zone of the place', () => {
    // 16:00 at the German embassy in Baku = 12:00 UTC (whatever zone the staff browser is in).
    expect(appointmentInstant('2026-12-21T16:00', 'Asia/Baku')?.toISOString()).toBe('2026-12-21T12:00:00.000Z');
    // Lithuania: UTC+2 in winter, UTC+3 in summer (DST handled).
    expect(appointmentInstant('2026-12-21T10:00', 'Europe/Vilnius')?.toISOString()).toBe('2026-12-21T08:00:00.000Z');
    expect(appointmentInstant('2026-07-01T10:00', 'Europe/Vilnius')?.toISOString()).toBe('2026-07-01T07:00:00.000Z');
    // Older clients send an instant: kept as it is.
    expect(appointmentInstant('2026-12-21T12:00:00.000Z', 'Asia/Tbilisi')?.toISOString()).toBe('2026-12-21T12:00:00.000Z');
    expect(appointmentInstant('not a date', 'Asia/Baku')).toBeNull();
    // No roll-over of impossible wall times; the form field refuses them (400 VALIDATION).
    expect(appointmentInstant('2026-02-30T10:00', 'Asia/Baku')).toBeNull();
    expect(appointmentInstant('2026-12-21T24:30', 'Asia/Baku')).toBeNull();
    expect(isAppointmentAt('not a date')).toBe(false);
    expect(isAppointmentAt('2026-12-21T16:00')).toBe(true);
  });

  it('derives the zone from the place (missions in every language, Cod 95 places); free text → Baku', () => {
    expect(tzForPlace('Almaniya səfirliyi, Bakı')).toBe('Asia/Baku');
    expect(tzForPlace('Deutsche Botschaft Tiflis')).toBe('Asia/Tbilisi');
    expect(tzForPlace('Almaniya baş konsulluğu, İstanbul')).toBe('Europe/Istanbul');
    expect(tzForPlace('Генконсульство Германии в Санкт-Петербурге')).toBe('Europe/Moscow');
    expect(tzForPlace('Almaniya səfirliyi, İrəvan')).toBe('Asia/Yerevan');
    expect(tzForPlace('German Consulate General Almaty')).toBe('Asia/Almaty');
    expect(tzForPlace('Kaunas — sürücü tədris mərkəzi')).toBe('Europe/Vilnius');
    expect(tzForPlace('Ofis, 2-ci mərtəbə')).toBe('Asia/Baku');
    expect(apptTz(null)).toBe('Asia/Baku'); // old appointments
    expect(apptTz('Mars/Base')).toBe('Asia/Baku');
  });

  it('shows the time in the place zone with its label', () => {
    const at = new Date('2026-12-21T12:00:00Z');
    expect(formatAppointment(at, 'Asia/Baku', 'az')).toContain('16:00');
    expect(formatAppointment(at, 'Asia/Baku', 'az')).toContain('(Bakı vaxtı)');
    expect(formatAppointment(at, null, 'en')).toContain('(Baku time)');
    expect(formatAppointment(at, 'Europe/Vilnius', 'de')).toContain('14:00');
    expect(tzLabel('Europe/Vilnius', 'az')).toBe('Litva vaxtı');
  });
});
