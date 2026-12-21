import { describe, expect, it } from 'vitest';
import type { CaseStatus } from './types';
import { delayTone } from './caseDelay';

const NOW = Date.parse('2026-12-10T12:00:00Z');
const tone = (status: CaseStatus, daysInStatus: number, typicalDays?: number, appointmentAt?: string) => delayTone({ status, daysInStatus, typicalDays, appointmentAt }, NOW);

describe('delayTone', () => {
  it('is red only past the usual days, amber when they are nearly used up', () => {
    expect([1, 7, 9, 10, 14, 15].map((d) => tone('DOCUMENTS_PENDING', d, 14))).toEqual(['neutral', 'neutral', 'neutral', 'near', 'near', 'over']);
    expect([0, 1, 2, 3].map((d) => tone('DOCUMENTS_REVIEW', d, 2))).toEqual(['neutral', 'neutral', 'near', 'over']);
  });

  it('never blames the embassy or a finished case', () => {
    for (const s of ['DECISION_PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as const) expect(tone(s, 400, 56), s).toBe('neutral');
  });

  it('follows the appointment once it is booked', () => {
    expect(tone('APPOINTMENT_SCHEDULED', 90, 45, '2026-12-20T08:00:00Z')).toBe('neutral');
    expect(tone('APPOINTMENT_SCHEDULED', 5, 45, '2026-12-09T08:00:00Z')).toBe('near');
    expect(tone('APPOINTMENT_SCHEDULED', 5, 45, '2026-12-07T08:00:00Z')).toBe('over');
    expect(tone('APPOINTMENT_SCHEDULED', 50, 45)).toBe('over'); // old row without a date: the usual days
  });

  it('stays neutral when the usual length is unknown', () => {
    expect(tone('DOCUMENTS_PENDING', 100)).toBe('neutral');
    expect(tone('DOCUMENTS_PENDING', 100, 0)).toBe('neutral');
  });
});
