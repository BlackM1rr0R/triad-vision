import { describe, expect, it } from 'vitest';
import { shouldRescueFromJunk, spamScoreOf } from '../../src/lib/mail/junkRescue.js';

const own = 'triad-vision.de';
const ar = (r: string) => `mail.triad-vision.de; ${r}`;

describe('junk rescue (authenticated mail of big providers is not spam)', () => {
  it('rescues a Gmail message with dmarc=pass from our own Authentication-Results', () => {
    expect(shouldRescueFromJunk({ fromAddr: 'Someone@Gmail.com', authenticationResults: ar('spf=pass smtp.mailfrom=gmail.com; dkim=pass header.d=gmail.com; dmarc=pass header.from=gmail.com'), ownDomain: own })).toBe(true);
  });
  it('accepts spf+dkim pass when there is no dmarc verdict, and other providers', () => {
    expect(shouldRescueFromJunk({ fromAddr: 'a@mail.ru', authenticationResults: ar('spf=pass; dkim=pass'), ownDomain: own })).toBe(true);
    expect(shouldRescueFromJunk({ fromAddr: 'a@outlook.com', authenticationResults: ar('spf=pass'), ownDomain: own })).toBe(false);
  });
  it('keeps unauthenticated, failing, other-domain and very spammy mail in Junk', () => {
    expect(shouldRescueFromJunk({ fromAddr: 'a@gmail.com', authenticationResults: null, ownDomain: own })).toBe(false);
    expect(shouldRescueFromJunk({ fromAddr: 'a@gmail.com', authenticationResults: ar('dmarc=fail'), ownDomain: own })).toBe(false);
    expect(shouldRescueFromJunk({ fromAddr: 'a@shady.example', authenticationResults: ar('dmarc=pass'), ownDomain: own })).toBe(false);
    expect(shouldRescueFromJunk({ fromAddr: 'a@gmail.com', authenticationResults: ar('dmarc=pass'), spamStatus: 'Yes, score=25.0', ownDomain: own })).toBe(false);
  });
  it('ignores an Authentication-Results header written by the sender (authserv-id is not ours)', () => {
    expect(shouldRescueFromJunk({ fromAddr: 'a@gmail.com', authenticationResults: 'evil.example; dmarc=pass', ownDomain: own })).toBe(false);
    // Only the topmost header (prepended by our MTA) counts: a forged one further down, even with our authserv-id, is ignored.
    expect(shouldRescueFromJunk({ fromAddr: 'a@gmail.com', authenticationResults: [ar('dmarc=pass'), 'evil.example; dmarc=pass'], ownDomain: own })).toBe(true);
    expect(shouldRescueFromJunk({ fromAddr: 'a@gmail.com', authenticationResults: [ar('dmarc=fail'), ar('dmarc=pass')], ownDomain: own })).toBe(false);
    expect(shouldRescueFromJunk({ fromAddr: 'a@gmail.com', authenticationResults: ['eviltriad-vision.de; dmarc=pass'], ownDomain: own })).toBe(false);
  });
  it('a sender marked "Spam deyil" is trusted unless authentication failed', () => {
    expect(shouldRescueFromJunk({ fromAddr: 'x@company.de', trustedSenders: ['x@company.de'], ownDomain: own })).toBe(true);
    expect(shouldRescueFromJunk({ fromAddr: 'x@company.de', trustedSenders: ['x@company.de'], authenticationResults: ar('dmarc=fail'), ownDomain: own })).toBe(false);
    expect(shouldRescueFromJunk({ fromAddr: 'x@company.de', trustedSenders: [], ownDomain: own })).toBe(false);
  });
  it('reads the score from X-Spam-Status', () => {
    expect(spamScoreOf('Yes, score=7.5 required=5.0')).toBe(7.5);
    expect(spamScoreOf(null)).toBeNull();
  });
});
