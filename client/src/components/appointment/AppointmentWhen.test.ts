import { describe, expect, it } from 'vitest';
import { countdownText, daysUntil } from './AppointmentWhen';

describe('appointment countdown', () => {
  const now = new Date(2026, 11, 9, 10, 0);
  it('counts calendar days and names today / tomorrow / passed', () => {
    expect(daysUntil(new Date(2026, 11, 12, 9, 0), now)).toBe(3);
    expect(countdownText(new Date(2026, 11, 12, 9, 0), 'az', now)).toBe('3 gün qalıb');
    expect(countdownText(new Date(2026, 11, 10, 9, 0), 'az', now)).toBe('sabah');
    expect(countdownText(new Date(2026, 11, 9, 15, 0), 'az', now)).toBe('bu gün');
    expect(countdownText(new Date(2026, 11, 8, 9, 0), 'az', now)).toBe('keçib');
    expect(countdownText(new Date(2026, 11, 14, 9, 0), 'ru', now)).toBe('осталось 5 дней');
    expect(countdownText(new Date(2026, 11, 11, 9, 0), 'en', now)).toBe('2 days left');
  });
});
