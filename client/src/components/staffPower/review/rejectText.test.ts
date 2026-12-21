import { describe, expect, it } from 'vitest';
import { hasReason, toggleReason } from './rejectText';

describe('rejection note', () => {
  it('adds a reason as a sentence and takes it out again', () => {
    const one = toggleReason('', 'Dokument nicht lesbar');
    expect(one).toBe('Dokument nicht lesbar.');
    const two = toggleReason(one, 'Es fehlen Seiten');
    expect(two).toBe('Dokument nicht lesbar. Es fehlen Seiten.');
    expect(hasReason(two, 'Es fehlen Seiten')).toBe(true);
    expect(toggleReason(two, 'Dokument nicht lesbar')).toBe('Es fehlen Seiten.');
  });
  it('keeps the words the staff member typed', () => {
    const text = toggleReason('Bitte Seite 2', 'Es fehlen Seiten');
    expect(text).toBe('Bitte Seite 2. Es fehlen Seiten.');
    expect(toggleReason(text, 'Es fehlen Seiten')).toBe('Bitte Seite 2.');
  });
  it('an edited sentence is no longer a picked reason', () => {
    expect(hasReason('Es fehlen Seiten 3 und 4.', 'Es fehlen Seiten')).toBe(false);
  });
});
