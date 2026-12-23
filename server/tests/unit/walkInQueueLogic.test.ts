import { describe, expect, it } from 'vitest';
import { DEFAULT_MINUTES, MAX_MINUTES, MIN_MINUTES, TICKET_TOKEN_RE, averageMinutes, cleanFirstName, estimateWait, hashTicketToken, isOpen, newTicketToken, nextNumber, peopleAhead, queueDayKey, retentionExpired } from '../../src/lib/walkInQueue/logic.js';

describe('walk-in queue logic', () => {
  it('numbers start at 1 and count up', () => {
    expect(nextNumber(null)).toBe(1);
    expect(nextNumber(undefined)).toBe(1);
    expect(nextNumber(0)).toBe(1);
    expect(nextNumber(7)).toBe(8);
  });

  it('the queue day is the Baku calendar day (UTC+4)', () => {
    expect(queueDayKey(new Date('2026-12-24T19:59:00Z'))).toBe('2026-12-24'); // 23:59 Baku
    expect(queueDayKey(new Date('2026-12-24T20:00:00Z'))).toBe('2026-12-25'); // 00:00 Baku
  });

  it('counts only waiting tickets with a lower number as ahead', () => {
    const open = [
      { number: 1, status: 'CALLED' },
      { number: 2, status: 'WAITING' },
      { number: 3, status: 'WAITING' },
      { number: 4, status: 'WAITING' },
    ];
    expect(peopleAhead(4, open)).toBe(2);
    expect(peopleAhead(2, open)).toBe(0);
  });

  it('estimates the wait from the served average, clamped', () => {
    expect(averageMinutes([])).toBe(DEFAULT_MINUTES);
    const t = (m: number) => ({ calledAt: new Date(0), doneAt: new Date(m * 60000) });
    expect(averageMinutes([t(10), t(20)])).toBe(15);
    expect(averageMinutes([t(1)])).toBe(MIN_MINUTES);
    expect(averageMinutes([t(90)])).toBe(MAX_MINUTES);
    expect(averageMinutes([{ calledAt: null, doneAt: null }])).toBe(DEFAULT_MINUTES);
    expect(estimateWait(3, 8)).toBe(24);
    expect(estimateWait(-1, 8)).toBe(0);
  });

  it('tokens are random, 43 chars, and stored as sha256', () => {
    const a = newTicketToken();
    expect(a).toMatch(TICKET_TOKEN_RE);
    expect(newTicketToken()).not.toBe(a);
    expect(hashTicketToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashTicketToken(a)).toBe(hashTicketToken(a));
    expect(hashTicketToken(a)).not.toContain(a);
  });

  it('open statuses, retention and name cleaning', () => {
    expect(isOpen('WAITING')).toBe(true);
    expect(isOpen('CALLED')).toBe(true);
    expect(isOpen('DONE')).toBe(false);
    const now = new Date('2026-12-24T10:00:00Z');
    expect(retentionExpired(new Date('2026-11-25T10:00:00Z'), now)).toBe(false);
    expect(retentionExpired(new Date('2026-11-23T10:00:00Z'), now)).toBe(true);
    expect(cleanFirstName('  Əli   Vəli  ')).toBe('Əli Vəli');
  });
});
