import { describe, expect, it } from 'vitest';
import type { PrepQuestion } from './types';
import { answerHints, checkItemId, questionItemId, recorderMime, simulatorOrder } from './simulator';

const q = (id: string, category: string, sortOrder = 0): PrepQuestion => ({ id, kind: 'EMBASSY', category, question: { az: id, de: id, en: id, ru: id }, answerDe: '', tips: null, visaTypes: null, sortOrder });

describe('interview simulator', () => {
  it('orders questions like an embassy interview, unknown categories last', () => {
    const order = simulatorOrder([q('c', 'plans'), q('x', 'custom'), q('b', 'salary', 2), q('a', 'personal'), q('b0', 'salary', 1)]).map((i) => i.id);
    expect(order).toEqual(['a', 'b0', 'b', 'c', 'x']);
  });

  it('item ids fit the progress API', () => {
    expect(questionItemId('clxABC123')).toBe('q:clxabc123');
    expect(checkItemId('passport')).toBe('check:passport');
  });

  it('gives local hints on typed answers', () => {
    expect(answerHints('  ', 'personal')).toEqual(['empty']);
    expect(answerHints('Ich heiße', 'personal')).toEqual(['tooShort']);
    expect(answerHints('Ich verdiene brutto im Monat genug Geld', 'salary')).toEqual(['addNumber']);
    expect(answerHints('Ich verdiene 2800 Euro brutto im Monat', 'salary')).toEqual(['good']);
    expect(answerHints('ich wohne in einer wohnung', 'accommodation')).toContain('addName');
    expect(answerHints('Ich wohne in München in einer Wohnung', 'accommodation')).toEqual(['good']);
    expect(answerHints(Array(90).fill('wort').join(' '), 'personal')).toContain('tooLong');
  });

  it('picks a supported recording format', () => {
    expect(recorderMime((t) => t === 'audio/mp4')).toBe('audio/mp4');
    expect(recorderMime(() => false)).toBe('');
  });
});
