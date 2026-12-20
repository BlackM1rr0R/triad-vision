import { describe, expect, it } from 'vitest';
import {
  STAFF_AUTHOR_NAME,
  authorView,
  cleanText,
  containsProfanity,
  displayName,
  extractLinks,
  isAllowedLink,
  isBanned,
  textProblem,
} from '../../src/lib/forum/policy.js';

/** Client forum "İcma" (lib/forum/policy): author privacy, text filters, bans. */
describe('forum author privacy', () => {
  it('shows first name + initial only, staff as Triad Vision', () => {
    expect(displayName({ firstName: 'Elçin Rauf', lastName: 'məmmədov' })).toBe('Elçin M.');
    expect(displayName({ firstName: 'Aysel', lastName: '' })).toBe('Aysel');
    expect(displayName(null)).toBeNull();
    const users = new Map([['u1', { firstName: 'Aysel', lastName: 'Quliyeva' }]]);
    expect(authorView({ authorId: 'u1', asStaff: false }, users, 'u1')).toEqual({ name: 'Aysel Q.', staff: false, me: true });
    expect(authorView({ authorId: 'staff1', asStaff: true }, users, 'u1')).toEqual({ name: STAFF_AUTHOR_NAME, staff: true, me: false });
    // deleted account: no name at all
    expect(authorView({ authorId: 'gone', asStaff: false }, users, null).name).toBeNull();
  });

  it('never carries more than name / staff / me', () => {
    const users = new Map([['u1', { firstName: 'Aysel', lastName: 'Quliyeva', email: 'a@x.az', phone: '+994501234567', passportNumber: 'C1234567' } as never]]);
    const v = authorView({ authorId: 'u1', asStaff: false }, users, null);
    expect(Object.keys(v).sort()).toEqual(['me', 'name', 'staff']);
    expect(JSON.stringify(v)).not.toMatch(/Quliyeva|a@x\.az|994|C1234567/);
  });
});

describe('forum text checks', () => {
  it('cleans control characters, trailing spaces and long gaps', () => {
    expect(cleanText('  Salam\u200b  \r\n\r\n\r\n\r\nnecəsiniz?  ')).toBe('Salam\n\nnecəsiniz?');
  });

  it('allows links only to our site and official sources (max 2)', () => {
    expect(isAllowedLink('https://www.make-it-in-germany.com/de/visum')).toBe(true);
    expect(isAllowedLink('https://baku.diplo.de/az-de')).toBe(true);
    expect(isAllowedLink('triad-vision.de/jobs')).toBe(true);
    expect(isAllowedLink('https://cheap-visa.xyz')).toBe(false);
    expect(isAllowedLink('https://diplo.de.evil.com')).toBe(false);
    expect(extractLinks('bax: https://bamf.de və www.goethe.de')).toHaveLength(2);
    expect(textProblem('Yoxlayın https://bamf.de')).toBeNull();
    expect(textProblem('Viza tez: https://cheap-visa.xyz')).toBe('LINK_NOT_ALLOWED');
    expect(textProblem('https://bamf.de https://goethe.de https://diplo.de')).toBe('TOO_MANY_LINKS');
  });

  it('keeps contact details out of public posts', () => {
    expect(textProblem('Mənə yazın: +994 50 123 45 67')).toBe('CONTACT_DETAILS');
    expect(textProblem('Nömrəm 050 123 45 67')).toBe('CONTACT_DETAILS');
    expect(textProblem('e-poçt: aysel@example.org')).not.toBeNull();
    expect(textProblem('Mən 2026-cı ildə 3 ay gözlədim, 120 EUR ödədim')).toBeNull();
  });

  it('refuses basic profanity in several languages without hitting innocent words', () => {
    expect(containsProfanity('sən axmaqsan, siktir')).toBe(true);
    expect(containsProfanity('This is SH1T')).toBe(true);
    expect(containsProfanity('ну ты сука')).toBe(true);
    expect(containsProfanity('Şikayət etmək istəyirəm, sikayet formu harada?')).toBe(false);
    expect(containsProfanity('Göteborq yox, Göttingen')).toBe(false);
    expect(textProblem('siktir', { staff: true })).toBe('PROFANITY');
  });

  it('spots shouting and repeated characters; staff may post links', () => {
    expect(textProblem('VİZA ÇOX TEZ ALINIR BURADA YAZIN HAMIYA DEYİN!!!')).toBe('SPAM');
    expect(textProblem('salammmmmmmmmmmmmmmmmmm')).toBe('SPAM');
    expect(textProblem('Ətraflı: https://example.com/guide', { staff: true })).toBeNull();
  });
});

describe('forum bans', () => {
  it('a ban holds until its end; no end = permanent', () => {
    const now = new Date('2026-12-20T10:00:00Z');
    expect(isBanned(null, now)).toBe(false);
    expect(isBanned({ bannedAt: now, bannedUntil: null }, now)).toBe(true);
    expect(isBanned({ bannedAt: now, bannedUntil: new Date('2026-12-21T00:00:00Z') }, now)).toBe(true);
    expect(isBanned({ bannedAt: now, bannedUntil: new Date('2026-12-19T00:00:00Z') }, now)).toBe(false);
    expect(isBanned({ bannedAt: null, bannedUntil: null }, now)).toBe(false);
  });
});
