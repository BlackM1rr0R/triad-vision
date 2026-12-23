import { describe, expect, it } from 'vitest';
import { ACTIVE_TTL_MS, SIGNAL_MAX_BYTES, WAITING_TTL_MS, counterpart, expiryDate, isExpired, isParticipant, senderMaySend, validateSignal } from '../../src/lib/screenHelp/logic';

const t0 = new Date('2026-12-25T10:00:00Z');
const at = (ms: number) => new Date(t0.getTime() + ms);

describe('session expiry', () => {
  it('waiting sessions expire after 10 minutes from creation', () => {
    const s = { status: 'WAITING', createdAt: t0, startedAt: null };
    expect(isExpired(s, at(WAITING_TTL_MS))).toBe(false);
    expect(isExpired(s, at(WAITING_TTL_MS + 1))).toBe(true);
    expect(expiryDate(s)).toEqual(at(WAITING_TTL_MS));
  });
  it('active sessions expire after 60 minutes from the start, not from creation', () => {
    const s = { status: 'ACTIVE', createdAt: t0, startedAt: at(5 * 60 * 1000) };
    expect(isExpired(s, at(5 * 60 * 1000 + ACTIVE_TTL_MS))).toBe(false);
    expect(isExpired(s, at(5 * 60 * 1000 + ACTIVE_TTL_MS + 1))).toBe(true);
  });
  it('ended sessions count as expired', () => {
    expect(isExpired({ status: 'ENDED', createdAt: t0, startedAt: null }, t0)).toBe(true);
  });
});

describe('participants', () => {
  const s = { clientId: 'c1', staffId: 's1' };
  it('finds the other side and refuses outsiders', () => {
    expect(counterpart(s, 'c1')).toBe('s1');
    expect(counterpart(s, 's1')).toBe('c1');
    expect(counterpart(s, 'x')).toBeNull();
    expect(isParticipant(s, 'x')).toBe(false);
    expect(isParticipant({ clientId: 'c1', staffId: null }, 'c1')).toBe(true);
    expect(counterpart({ clientId: 'c1', staffId: null }, 'c1')).toBeNull();
  });
  it('only the client sends offers and only staff send answers', () => {
    expect(senderMaySend(s, 'c1', 'offer')).toBe(true);
    expect(senderMaySend(s, 's1', 'offer')).toBe(false);
    expect(senderMaySend(s, 's1', 'answer')).toBe(true);
    expect(senderMaySend(s, 'c1', 'answer')).toBe(false);
    expect(senderMaySend(s, 'c1', 'candidate')).toBe(true);
  });
});

describe('validateSignal', () => {
  it('accepts offer / answer / candidate / end only', () => {
    expect(validateSignal({ type: 'offer', data: { sdp: 'v=0' } }).ok).toBe(true);
    expect(validateSignal({ type: 'answer', data: { sdp: 'v=0' } }).ok).toBe(true);
    expect(validateSignal({ type: 'candidate', data: { candidate: 'candidate:1' } }).ok).toBe(true);
    expect(validateSignal({ type: 'candidate', data: {} }).ok).toBe(true); // end-of-candidates
    expect(validateSignal({ type: 'end' }).ok).toBe(true);
    for (const type of ['control', 'mouse', 'key', '', 5, null]) expect(validateSignal({ type, data: {} }).ok).toBe(false);
  });
  it('rejects missing, non-object or malformed data', () => {
    expect(validateSignal(null).ok).toBe(false);
    expect(validateSignal([]).ok).toBe(false);
    expect(validateSignal({ type: 'offer' }).ok).toBe(false);
    expect(validateSignal({ type: 'offer', data: 'sdp' }).ok).toBe(false);
    expect(validateSignal({ type: 'offer', data: { sdp: '' } }).ok).toBe(false);
    expect(validateSignal({ type: 'candidate', data: { candidate: 5 } }).ok).toBe(false);
  });
  it('limits the size to 16 KB', () => {
    expect(validateSignal({ type: 'offer', data: { sdp: 'x'.repeat(SIGNAL_MAX_BYTES - 100) } }).ok).toBe(true);
    const big = validateSignal({ type: 'offer', data: { sdp: 'x'.repeat(SIGNAL_MAX_BYTES + 1) } });
    expect(big).toEqual({ ok: false, error: 'SIGNAL_TOO_LARGE' });
  });
});
