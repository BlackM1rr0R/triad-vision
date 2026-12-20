import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/db.js', () => ({ prisma: {} }));
const { bestScore, clampScore, isItemId, isLearningArea } = await import('../../src/lib/learningProgress/index.js');
const { isRepeatSpam, unreadCount } = await import('../../src/lib/livechat/core.js');

describe('learning progress', () => {
  it('accepts known areas and safe item ids only', () => {
    expect(isLearningArea('german')).toBe(true);
    expect(isLearningArea('admin')).toBe(false);
    expect(isItemId('lesson:a1-greetings:vocab')).toBe(true);
    expect(isItemId('q:clx9abc123')).toBe(true);
    expect(isItemId('Lesson')).toBe(false);
    expect(isItemId('../x')).toBe(false);
    expect(isItemId('a'.repeat(61))).toBe(false);
  });

  it('clamps scores and keeps the best result', () => {
    expect(clampScore(9, 7)).toEqual({ score: 7, max: 7 });
    expect(clampScore(-1, 5)).toEqual({ score: 0, max: 5 });
    expect(clampScore(3, undefined)).toEqual({ score: null, max: null });
    expect(bestScore({ score: 6, max: 7 }, { score: 5, max: 7 })).toEqual({ score: 6, max: 7 });
    expect(bestScore({ score: 4, max: 7 }, { score: 7, max: 7 })).toEqual({ score: 7, max: 7 });
    expect(bestScore({ score: 4, max: 7 }, { score: null, max: null })).toEqual({ score: 4, max: 7 });
    expect(bestScore(null, { score: null, max: null })).toEqual({ score: null, max: null });
  });
});

describe('live chat helpers', () => {
  const at = (m: number) => new Date(Date.UTC(2027, 0, 1, 10, m));
  const msgs = [
    { author: 'VISITOR', body: 'Salam', createdAt: at(1) },
    { author: 'STAFF', body: 'Salam!', createdAt: at(2) },
    { author: 'VISITOR', body: 'Sual', createdAt: at(3) },
    { author: 'AI', body: 'Cavab', createdAt: at(4) },
  ] as never[];

  it('counts unread messages of the other side after the read receipt', () => {
    expect(unreadCount({ messages: msgs, acceptedAt: at(0) }, 'STAFF', null)).toBe(2);
    expect(unreadCount({ messages: msgs, acceptedAt: at(0) }, 'STAFF', at(2))).toBe(1);
    expect(unreadCount({ messages: msgs, acceptedAt: null }, 'VISITOR', at(3))).toBe(1);
    expect(unreadCount({ messages: msgs, acceptedAt: null }, 'VISITOR', null)).toBe(2);
  });

  it('refuses the same visitor text a third time in a row', () => {
    const same = [
      { author: 'VISITOR', body: 'buy now' },
      { author: 'VISITOR', body: 'Buy  now' },
    ];
    expect(isRepeatSpam(same, 'buy now')).toBe(true);
    expect(isRepeatSpam(same, 'something else')).toBe(false);
    expect(isRepeatSpam([{ author: 'VISITOR', body: 'hi' }], 'hi')).toBe(false);
  });
});
