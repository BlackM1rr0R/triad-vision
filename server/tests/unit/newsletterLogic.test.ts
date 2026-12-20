import { describe, expect, it } from 'vitest';
import { bakuMonth, maskEmail, pick, readItems, shouldAutoDraft, subscriberToken, tickBudget, verifySubscriberToken } from '../../src/lib/newsletter/logic.js';
import { NEWSLETTER_MAIL, mailLocale, monthLabel } from '../../src/lib/newsletter/texts.js';

/** Monthly newsletter (lib/newsletter): signed links, schedule, batching, texts. */
describe('newsletter links', () => {
  it('signs subscriber ids and refuses tampered tokens', () => {
    const t = subscriberToken('clsubscriber00001');
    expect(verifySubscriberToken(t)).toBe('clsubscriber00001');
    expect(verifySubscriberToken(t.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')))).toBeNull();
    expect(verifySubscriberToken('clsubscriber00002.' + t.split('.')[1])).toBeNull();
    expect(verifySubscriberToken(`${t}.x`)).toBeNull();
    expect(verifySubscriberToken(42)).toBeNull();
    expect(maskEmail('aysel@example.org')).toBe('ay•••@example.org');
  });
});

describe('newsletter schedule and batching', () => {
  it('drafts once on the first days of the Baku month', () => {
    // 31 Dec 21:00 UTC = 1 Jan 01:00 in Baku
    const jan1 = new Date('2026-12-31T21:00:00Z');
    expect(bakuMonth(jan1)).toBe('2027-01');
    expect(shouldAutoDraft(jan1, [])).toBe(true);
    expect(shouldAutoDraft(jan1, ['2027-01'])).toBe(false);
    expect(shouldAutoDraft(new Date('2027-01-10T10:00:00Z'), [])).toBe(false);
  });

  it('spreads the per-minute rate over the ticks', () => {
    expect(tickBudget(60)).toBe(30);
    expect(tickBudget(1)).toBe(1);
    expect(tickBudget(600, 10_000)).toBe(100);
  });

  it('reads stored items defensively and picks the language', () => {
    expect(readItems(null)).toEqual({ vacancies: [], posts: [] });
    expect(readItems({ vacancies: [{ slug: 'a', title: {}, city: null }, { nope: 1 }], posts: 'x' }).vacancies).toHaveLength(1);
    expect(pick({ az: 'Sürücü', de: 'Fahrer' }, 'en')).toBe('Fahrer');
    expect(pick({ az: 'Sürücü' }, 'az')).toBe('Sürücü');
  });
});

describe('newsletter texts', () => {
  it('has every text in az / de / en / ru; tr → az, uk → ru', () => {
    for (const l of ['az', 'de', 'en', 'ru'] as const) {
      for (const [k, v] of Object.entries(NEWSLETTER_MAIL[l])) expect(typeof v === 'function' ? v('2026-12') : v, `${l}.${k}`).toBeTruthy();
    }
    expect(mailLocale('tr')).toBe('az');
    expect(mailLocale('uk')).toBe('ru');
    expect(monthLabel('2026-12', 'az')).toBe('Dekabr 2026');
    expect(NEWSLETTER_MAIL.az.confirmBody).not.toMatch(/\bemail\b|e-mail/i);
  });
});
