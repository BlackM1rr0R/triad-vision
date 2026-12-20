import { describe, expect, it } from 'vitest';
import { consentChange, monthsToVisa, storyPublicName, storyPublishBlockers, type StoryForRules } from '../../src/lib/caseStories/rules.js';

const base: StoryForRules = {
  quote: 'Triad Vision komandası sənədlərimi hazırladı, indi Münhendə işləyirəm.',
  firstName: 'elvin',
  lastName: 'Məmmədov',
  photoUrl: null,
  videoUrl: null,
  consentAt: new Date('2026-12-01'),
  consentQuote: true,
  consentPhoto: false,
  consentVideo: false,
  consentFullName: false,
  withdrawnAt: null,
};

describe('storyPublicName', () => {
  it('shows first name + initial without the full-name consent', () => {
    expect(storyPublicName(base)).toBe('Elvin M.');
    expect(storyPublicName({ ...base, firstName: 'Aysel Nur' })).toBe('Aysel M.');
  });
  it('shows the full name only with the consent', () => {
    expect(storyPublicName({ ...base, consentFullName: true })).toBe('Elvin Məmmədov');
  });
  it('works without a surname', () => {
    expect(storyPublicName({ ...base, lastName: null })).toBe('Elvin');
  });
});

describe('storyPublishBlockers', () => {
  it('passes a consented story', () => {
    expect(storyPublishBlockers(base)).toEqual([]);
  });
  it('needs a recorded quote consent', () => {
    expect(storyPublishBlockers({ ...base, consentAt: null })).toContain('CONSENT_MISSING');
    expect(storyPublishBlockers({ ...base, consentQuote: false })).toContain('CONSENT_MISSING');
  });
  it('blocks a withdrawn consent', () => {
    expect(storyPublishBlockers({ ...base, withdrawnAt: new Date() })).toContain('CONSENT_WITHDRAWN');
  });
  it('blocks photo / video without their own consent', () => {
    expect(storyPublishBlockers({ ...base, photoUrl: '/uploads/a.webp' })).toEqual(['PHOTO_WITHOUT_CONSENT']);
    expect(storyPublishBlockers({ ...base, videoUrl: 'https://youtu.be/abcdefghijk' })).toEqual(['VIDEO_WITHOUT_CONSENT']);
    expect(storyPublishBlockers({ ...base, photoUrl: '/uploads/a.webp', consentPhoto: true })).toEqual([]);
  });
  it('blocks passport numbers, contacts and the surname in the quote', () => {
    expect(storyPublishBlockers({ ...base, quote: `${base.quote} Pasportum C01234567 idi.` })).toContain('QUOTE_HAS_ID_NUMBER');
    expect(storyPublishBlockers({ ...base, quote: `${base.quote} Yazın: elvin@example.com` })).toContain('QUOTE_HAS_CONTACT');
    expect(storyPublishBlockers({ ...base, quote: `${base.quote} — Elvin Məmmədov` })).toContain('QUOTE_HAS_SURNAME');
    expect(storyPublishBlockers({ ...base, quote: `${base.quote} — Elvin Məmmədov`, consentFullName: true })).toEqual([]);
  });
  it('checks the quote length and the name', () => {
    expect(storyPublishBlockers({ ...base, quote: 'Qısa' })).toContain('QUOTE_TOO_SHORT');
    expect(storyPublishBlockers({ ...base, firstName: '  ' })).toContain('NAME_REQUIRED');
  });
});

describe('consentChange', () => {
  const none = { quote: false, photo: false, video: false, fullName: false };
  it('needs a confirmation for the first consent', () => {
    expect(consentChange(null, { ...none, quote: true }, false)).toBe('CONFIRMATION_REQUIRED');
    expect(consentChange(null, { ...none, quote: true }, true)).toEqual({ stamp: true });
    expect(consentChange(null, none, false)).toEqual({ stamp: false });
  });
  it('needs a confirmation to widen the scope, not to narrow it', () => {
    expect(consentChange(base, { ...none, quote: true, photo: true }, false)).toBe('CONFIRMATION_REQUIRED');
    expect(consentChange(base, { ...none, quote: true, photo: true }, true)).toEqual({ stamp: true });
    expect(consentChange({ ...base, consentPhoto: true }, { ...none, quote: true }, false)).toEqual({ stamp: false });
    expect(consentChange(base, { ...none, quote: true }, true)).toEqual({ stamp: false });
  });
  it('treats a withdrawn consent as none', () => {
    expect(consentChange({ ...base, withdrawnAt: new Date() }, { ...none, quote: true }, false)).toBe('CONFIRMATION_REQUIRED');
    expect(consentChange({ ...base, withdrawnAt: new Date() }, { ...none, quote: true }, true)).toEqual({ stamp: true });
  });
});

describe('monthsToVisa', () => {
  it('rounds partial months up', () => {
    expect(monthsToVisa(new Date('2026-01-15'), new Date('2026-03-10'))).toBe(2);
    expect(monthsToVisa(new Date('2026-01-15'), new Date('2026-03-15'))).toBe(2);
    expect(monthsToVisa(new Date('2026-01-15'), new Date('2026-01-20'))).toBe(1);
  });
  it('is null when a date is missing or reversed', () => {
    expect(monthsToVisa(null, new Date())).toBeNull();
    expect(monthsToVisa(new Date('2026-05-01'), new Date('2026-04-01'))).toBeNull();
  });
});
