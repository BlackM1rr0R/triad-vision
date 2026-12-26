import { describe, expect, it } from 'vitest';
import { isSharePath, shareTarget, shareUrl } from './sharePage';

describe('share links', () => {
  it('carry the channel and drop whatever the visitor had in the address', () => {
    expect(shareUrl('https://x.de/de/guides/a?token=1&utm_source=google#b', 'telegram')).toBe('https://x.de/de/guides/a?utm_source=telegram&utm_medium=share');
    expect(shareUrl('https://x.de/a', 'copy')).toContain('utm_source=share');
    const wa = new URL(shareTarget('whatsapp', 'https://x.de/a', 'İş & viza'));
    expect(wa.searchParams.get('text')).toBe('İş & viza\nhttps://x.de/a?utm_source=whatsapp&utm_medium=share');
  });
  it('only public content pages', () => {
    const tool = (p: string) => p === '/salary-calculator';
    for (const p of ['/guides/a', '/for/cook', '/jobs', '/salary-calculator', '/glossary/ihk']) expect(isSharePath(p, tool), p).toBe(true);
    for (const p of ['/', '/account', '/account/cases/1', '/login', '/news/a', '/partner/x', '/sign/tok']) expect(isSharePath(p, tool), p).toBe(false);
  });
});
