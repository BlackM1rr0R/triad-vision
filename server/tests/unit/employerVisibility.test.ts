import { describe, expect, it } from 'vitest';
import type { CaseStatus } from '@prisma/client';
import { EMPLOYER_REVEALED_STATUSES, isEmployerRevealed } from '../../src/lib/caseContracts/employerVisibility';

describe('isEmployerRevealed', () => {
  it('hides the employer until the main contract (German documents from Fertig) was sent — the payment / embassy stages alone do not reveal it', () => {
    const early: CaseStatus[] = ['DOCUMENTS_PENDING', 'DOCUMENTS_REVIEW', 'CONTRACT_SENT', 'CONTRACT_SIGNED', 'EMBASSY_DOCUMENTS', 'EMBASSY_REVIEW', 'REJECTED', 'CANCELLED'];
    for (const s of early) expect(isEmployerRevealed(s, false), s).toBe(false);
    for (const s of early) expect(isEmployerRevealed(s, false, false), s).toBe(false);
  });

  it('reveals it once the main contract was sent', () => {
    for (const s of ['CONTRACT_SIGNED', 'EMBASSY_DOCUMENTS', 'EMBASSY_REVIEW'] as CaseStatus[]) expect(isEmployerRevealed(s, false, true), s).toBe(true);
  });

  it('reveals it for old cases whose retired work contract (İş müqaviləsi) was approved, whatever the status', () => {
    expect(isEmployerRevealed('CONTRACT_SIGNED', true)).toBe(true);
  });

  it('keeps old cases at the appointment stage or later revealed', () => {
    for (const s of EMPLOYER_REVEALED_STATUSES) expect(isEmployerRevealed(s, false), s).toBe(true);
    expect(EMPLOYER_REVEALED_STATUSES).toEqual(['APPOINTMENT_SCHEDULED', 'DECISION_PENDING', 'APPROVED']);
  });
});
