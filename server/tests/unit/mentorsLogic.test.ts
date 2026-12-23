import { describe, expect, it } from 'vitest';
import { CaseStatus } from '@prisma/client';
import { MAX_PENDING_PER_MENTEE, cleanText, displayName, isEligible, normalizeContact, requestRefusal } from '../../src/lib/mentors/logic.js';

describe('mentor eligibility', () => {
  it('only an approved visa (or a completed arrival) qualifies', () => {
    const open = (Object.values(CaseStatus) as CaseStatus[]).filter((s) => s !== 'APPROVED');
    for (const s of open) expect(isEligible({ statuses: [s] }), s).toBe(false);
    expect(isEligible({ statuses: ['APPROVED'] })).toBe(true);
    expect(isEligible({ statuses: ['DOCUMENTS_PENDING', 'APPROVED'] })).toBe(true);
    expect(isEligible({ statuses: [], arrivalCompleted: true })).toBe(true);
    expect(isEligible({ statuses: [] })).toBe(false);
  });
});

describe('mentor privacy helpers', () => {
  it('shows first name and surname initial only', () => {
    expect(displayName('Aysel', 'Məmmədova')).toBe('Aysel M.');
    expect(displayName('Aysel Nur', 'ələkbərov')).toBe('Aysel Ə.');
    expect(displayName('Aysel', '')).toBe('Aysel');
  });
  it('validates the contact by kind', () => {
    expect(normalizeContact('PHONE', '+994 51 414 14 01')).toBe('+994 51 414 14 01');
    expect(normalizeContact('WHATSAPP', '0514141401')).toBe('0514141401');
    expect(normalizeContact('PHONE', 'call me')).toBeNull();
    expect(normalizeContact('TELEGRAM', 'aysel_k')).toBe('@aysel_k');
    expect(normalizeContact('TELEGRAM', '@aysel_k')).toBe('@aysel_k');
    expect(normalizeContact('TELEGRAM', '@a')).toBeNull();
  });
  it('trims and caps free text', () => {
    expect(cleanText('  a   b  ', 10)).toBe('a b');
    expect(cleanText('x'.repeat(400), 300)).toHaveLength(300);
  });
});

describe('mentor request limits', () => {
  const ok = { self: false, mentorActive: true, pending: 0, duplicate: false };
  it('allows a normal request', () => expect(requestRefusal(ok)).toBeNull());
  it('refuses self, inactive mentors, duplicates and a 4th pending request', () => {
    expect(requestRefusal({ ...ok, self: true })).toBe('MENTOR_SELF');
    expect(requestRefusal({ ...ok, mentorActive: false })).toBe('MENTOR_NOT_FOUND');
    expect(requestRefusal({ ...ok, duplicate: true })).toBe('REQUEST_EXISTS');
    expect(requestRefusal({ ...ok, pending: MAX_PENDING_PER_MENTEE - 1 })).toBeNull();
    expect(requestRefusal({ ...ok, pending: MAX_PENDING_PER_MENTEE })).toBe('TOO_MANY_PENDING');
    expect(MAX_PENDING_PER_MENTEE).toBe(3);
  });
});
