import { describe, expect, it } from 'vitest';
import { COMPARE_KEYS, documentReadiness, parseCompareIds, serializeCompareCandidate, type CompareFacts } from '../../src/lib/employerCompare.js';

const facts = (over: Partial<CompareFacts> = {}): CompareFacts => ({
  applicationId: 'app_000001',
  user: { firstName: 'Ali', lastName: 'Məmmədov', profession: 'Sürücü', experienceYears: 5, germanLevel: 'B1', drivingLicence: 'CE' },
  vacancyTitle: { az: 'LKW' },
  applicationStatus: 'PROPOSED',
  germanCertificate: true,
  docs: { accepted: 3, total: 4, approved: false },
  stage: 'documents',
  introVideo: { id: 'vid_1', durationSec: 30, hasPoster: false },
  ...over,
});

describe('employer compare serializer', () => {
  it('carries exactly the whitelisted keys and anonymises the name', () => {
    const out = serializeCompareCandidate(facts());
    expect(Object.keys(out).sort()).toEqual([...COMPARE_KEYS].sort());
    expect(out.name).toBe('Ali M.');
    expect(out).toMatchObject({ profession: 'Sürücü', experienceYears: 5, germanLevel: 'B1', germanCertificate: true, drivingLicence: 'CE', documentReadiness: 75, stage: 'documents' });
  });

  it('never leaks contact, passport or identity fields, even when the input row has them', () => {
    const dirty = facts({
      user: { firstName: 'Ali', lastName: 'Məmmədov', profession: 'Sürücü', experienceYears: 5, germanLevel: 'B1', drivingLicence: 'CE', phone: '+994501112233', email: 'ali@example.com', passportNumber: 'AA1234567', birthDate: '1990-05-01', address: 'Nizami 10' } as never,
    });
    const json = JSON.stringify(serializeCompareCandidate(dirty));
    for (const bad of ['+994', 'ali@example.com', 'AA1234567', '1990-05-01', 'Nizami', 'Məmmədov', 'phone', 'email', 'passport', 'birthDate', 'address', 'userId']) expect(json).not.toContain(bad);
  });

  it('document readiness: share of accepted required documents, 100 with an approved visa, null without data', () => {
    expect(documentReadiness({ accepted: 1, total: 3, approved: false })).toBe(33);
    expect(documentReadiness({ accepted: 0, total: 3, approved: true })).toBe(100);
    expect(documentReadiness({ accepted: 0, total: 0, approved: false })).toBeNull();
    expect(documentReadiness(null)).toBeNull();
  });

  it('accepts 2–3 distinct valid ids only', () => {
    expect(parseCompareIds('abcdef1,abcdef2')).toHaveLength(2);
    expect(parseCompareIds('abcdef1,abcdef2,abcdef3')).toHaveLength(3);
    expect(() => parseCompareIds('abcdef1')).toThrow();
    expect(() => parseCompareIds('abcdef1,abcdef1')).toThrow();
    expect(() => parseCompareIds('abcdef1,abcdef2,abcdef3,abcdef4')).toThrow();
    expect(() => parseCompareIds('abcdef1,bad id!')).toThrow();
    expect(() => parseCompareIds(undefined)).toThrow();
  });
});
