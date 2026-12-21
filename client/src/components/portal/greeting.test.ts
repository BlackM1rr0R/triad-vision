import { describe, expect, it } from 'vitest';
import type { CaseStatus } from '@/lib/types';
import { greetingFacts } from './greeting';

const now = new Date(2026, 11, 21, 9, 0);
const c = (status: CaseStatus, createdAt = new Date(2026, 11, 1, 23, 30).toISOString()) => ({ id: 'c1', status, createdAt });
const next = (status: CaseStatus, note: 'MAIN_PREP' | 'MAIN_SENT' | null = null, id = 'c1') =>
  ({ case: { id, status }, journey: { destination: { city: 'Leipzig' } }, statusLine: { note } }) as unknown as Parameters<typeof greetingFacts>[1];

describe('greeting line', () => {
  it('days since the case started, in calendar days, only while it is open', () => {
    expect(greetingFacts(c('DOCUMENTS_REVIEW'), undefined, now).days).toBe(20);
    expect(greetingFacts(c('DOCUMENTS_REVIEW', now.toISOString()), undefined, now).days).toBe(0);
    for (const s of ['APPROVED', 'REJECTED', 'CANCELLED'] as CaseStatus[]) expect(greetingFacts(c(s), undefined, now).days).toBeNull();
    expect(greetingFacts(undefined, undefined, now)).toEqual({ days: null, city: null });
  });

  it('the city only once the employer may be shown', () => {
    for (const s of ['DOCUMENTS_PENDING', 'CONTRACT_SENT', 'CONTRACT_SIGNED', 'EMBASSY_REVIEW'] as CaseStatus[]) {
      expect(greetingFacts(c(s), next(s), now).city, s).toBeNull();
    }
    expect(greetingFacts(c('EMBASSY_REVIEW'), next('EMBASSY_REVIEW', 'MAIN_PREP'), now).city).toBeNull();
    expect(greetingFacts(c('EMBASSY_REVIEW'), next('EMBASSY_REVIEW', 'MAIN_SENT'), now).city).toBe('Leipzig');
    expect(greetingFacts(c('APPOINTMENT_SCHEDULED'), next('APPOINTMENT_SCHEDULED'), now).city).toBe('Leipzig');
    // Another case of the family: its city is not this case's city.
    expect(greetingFacts(c('APPROVED'), next('APPROVED', null, 'c2'), now).city).toBeNull();
  });
});
