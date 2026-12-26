import { describe, expect, it } from 'vitest';
import { isMissing } from './MissingPage';

describe('isMissing', () => {
  it('only an answer that says so (or an empty answer) is a missing page', () => {
    expect(isMissing(null)).toBe(true);
    for (const status of [400, 404, 410]) expect(isMissing({ response: { status } })).toBe(true);
  });
  it('a blocked request, a lost connection or a server error is not', () => {
    expect(isMissing(new Error('Network Error'))).toBe(false);
    for (const status of [429, 500, 502, 503]) expect(isMissing({ response: { status } })).toBe(false);
  });
});
