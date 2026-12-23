import { describe, expect, it } from 'vitest';
import { CaseStatus } from '@prisma/client';
import { LINK_TTL_DAYS, STAGES, TRACK_TOKEN_RE, cleanLabel, expiryFrom, firstNameOf, hashTrackToken, linkActive, newTrackToken, progressOf, stageOf } from '../../src/lib/familyTrack/logic.js';

describe('family tracking link logic', () => {
  it('maps every case status to a friendly stage', () => {
    for (const s of Object.values(CaseStatus)) expect([...STAGES, 'CLOSED']).toContain(stageOf(s));
    expect(stageOf('DOCUMENTS_PENDING')).toBe('DOCUMENTS');
    expect(stageOf('CONTRACT_SIGNED')).toBe('CONTRACT');
    expect(stageOf('EMBASSY_REVIEW')).toBe('EMBASSY_DOCS');
    expect(stageOf('DECISION_PENDING')).toBe('DECISION');
    expect(stageOf('APPROVED')).toBe('APPROVED');
    expect(stageOf('REJECTED')).toBe('CLOSED');
    expect(stageOf('CANCELLED')).toBe('CLOSED');
  });

  it('progress is monotonic over the happy path and 0 for a closed case', () => {
    const order: CaseStatus[] = ['DOCUMENTS_PENDING', 'DOCUMENTS_REVIEW', 'CONTRACT_SENT', 'EMBASSY_DOCUMENTS', 'APPOINTMENT_SCHEDULED', 'DECISION_PENDING', 'APPROVED'];
    const pct = order.map((s) => progressOf(stageOf(s)).percent);
    expect([...pct].sort((a, b) => a - b)).toEqual(pct);
    expect(pct.at(-1)).toBe(100);
    expect(progressOf('CLOSED')).toMatchObject({ step: 0, percent: 0 });
  });

  it('tokens: 43 chars, random, stored as sha256', () => {
    const t = newTrackToken();
    expect(t).toMatch(TRACK_TOKEN_RE);
    expect(newTrackToken()).not.toBe(t);
    expect(hashTrackToken(t)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('expiry is 90 days; revoked or expired links are inactive', () => {
    const now = new Date('2026-12-24T00:00:00Z');
    const exp = expiryFrom(now);
    expect((exp.getTime() - now.getTime()) / 86_400_000).toBe(LINK_TTL_DAYS);
    expect(linkActive({ revokedAt: null, expiresAt: exp }, now)).toBe(true);
    expect(linkActive({ revokedAt: now, expiresAt: exp }, now)).toBe(false);
    expect(linkActive({ revokedAt: null, expiresAt: exp }, new Date(exp.getTime() + 1))).toBe(false);
  });

  it('first name and label cleaning', () => {
    expect(firstNameOf('  Elçin  Quliyev ')).toBe('Elçin');
    expect(cleanLabel('  Anam   ')).toBe('Anam');
    expect(cleanLabel('x'.repeat(100))).toHaveLength(60);
  });
});
