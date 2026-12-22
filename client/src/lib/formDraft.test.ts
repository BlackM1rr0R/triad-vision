import { describe, expect, it } from 'vitest';
import { DRAFT_TTL_DAYS, draftKey, isEmptyDraft, parseDraft, SENSITIVE_KEY, stripSensitive } from './formDraft';

describe('stripSensitive', () => {
  it('never keeps passwords, passport / ID numbers or card and bank data', () => {
    const kept = stripSensitive({
      firstName: 'Əli',
      password: 'x',
      passwordConfirm: 'x',
      passportNumber: 'C1234567',
      nationalId: '123',
      idNumber: '5',
      finCode: 'ABC1234',
      cardNumber: '4111',
      cvv: '123',
      iban: 'DE00',
      note: 'ok',
    });
    expect(kept).toEqual({ firstName: 'Əli', note: 'ok' });
  });
  it('drops the form’s own omitted fields and non-plain values', () => {
    expect(stripSensitive({ a: 'x', b: 'y', c: { nested: 1 }, d: ['p', 'q'], e: [1, 2] }, ['b'])).toEqual({ a: 'x', d: ['p', 'q'] });
  });
  it('lets ordinary fields through', () => {
    for (const k of ['visaType', 'visaCategoryId', 'vacancyId', 'who', 'profession', 'note']) expect(SENSITIVE_KEY.test(k)).toBe(false);
  });
});

describe('isEmptyDraft', () => {
  it('empty, blank, false and empty lists are nothing to restore', () => {
    expect(isEmptyDraft({ a: '', b: '  ', c: false, d: [], e: null })).toBe(true);
    expect(isEmptyDraft({ a: '', b: 'WORK' })).toBe(false);
  });
});

describe('parseDraft', () => {
  const now = Date.UTC(2026, 11, 1);
  it('reads a fresh draft', () => {
    expect(parseDraft(JSON.stringify({ at: now - 1000, v: { a: 'x' } }), now)).toEqual({ a: 'x' });
  });
  it('ignores expired, broken or foreign values', () => {
    expect(parseDraft(JSON.stringify({ at: now - (DRAFT_TTL_DAYS + 1) * 86_400_000, v: { a: 'x' } }), now)).toBeNull();
    expect(parseDraft('{broken', now)).toBeNull();
    expect(parseDraft(JSON.stringify({ v: { a: 'x' } }), now)).toBeNull();
    expect(parseDraft(null, now)).toBeNull();
  });
});

describe('draftKey', () => {
  it('is per user and form', () => {
    expect(draftKey('u1', 'start-case')).toBe('tv_draft:u1:start-case');
    expect(draftKey(null, 'start-here')).toBe('tv_draft:anon:start-here');
  });
});
