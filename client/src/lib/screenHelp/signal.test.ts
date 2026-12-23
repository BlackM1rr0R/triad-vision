import { describe, expect, it, vi } from 'vitest';
import { CandidateBuffer, ICE_SERVERS, candidatePayload, linkState, parseRelay } from './signal';

describe('ICE servers', () => {
  it('uses free public STUN only (no TURN)', () => {
    expect(ICE_SERVERS).toEqual([{ urls: 'stun:stun.l.google.com:19302' }]);
  });
});

describe('parseRelay', () => {
  const ok = { sessionId: 's1', type: 'offer', data: { sdp: 'v=0' } };
  it('accepts a well-formed signal of the current session', () => {
    expect(parseRelay(ok, 's1')).toMatchObject({ sessionId: 's1', type: 'offer' });
    expect(parseRelay({ sessionId: 's1', type: 'end', reason: 'EXPIRED' }, 's1')).toMatchObject({ type: 'end', reason: 'EXPIRED', data: null });
    expect(parseRelay({ sessionId: 's1', type: 'candidate', data: { candidate: 'x' } }, 's1')?.data).toEqual({ candidate: 'x' });
  });
  it('rejects another session, unknown types, missing sdp and junk', () => {
    expect(parseRelay(ok, 's2')).toBeNull();
    expect(parseRelay(ok, null)).toBeNull();
    expect(parseRelay({ sessionId: 's1', type: 'control', data: {} }, 's1')).toBeNull();
    expect(parseRelay({ sessionId: 's1', type: 'answer', data: {} }, 's1')).toBeNull();
    expect(parseRelay({ sessionId: 's1', type: 'offer', data: 'sdp' }, 's1')).toBeNull();
    expect(parseRelay(null, 's1')).toBeNull();
    expect(parseRelay('x', 's1')).toBeNull();
  });
});

describe('candidatePayload', () => {
  it('serialises a candidate and drops the end-of-candidates event', () => {
    expect(candidatePayload({ candidate: 'candidate:1', sdpMid: '0', sdpMLineIndex: 0 })).toEqual({ candidate: 'candidate:1', sdpMid: '0', sdpMLineIndex: 0, usernameFragment: null });
    expect(candidatePayload({ candidate: '' })).toBeNull();
    expect(candidatePayload(null)).toBeNull();
  });
});

describe('CandidateBuffer', () => {
  it('holds candidates until the remote description is set, then applies them in order', () => {
    const apply = vi.fn();
    const b = new CandidateBuffer<string>(apply);
    b.push('a');
    b.push('b');
    expect(apply).not.toHaveBeenCalled();
    expect(b.pending).toBe(2);
    b.open();
    expect(apply.mock.calls.map((c) => c[0])).toEqual(['a', 'b']);
    b.push('c');
    expect(apply).toHaveBeenLastCalledWith('c');
    expect(b.pending).toBe(0);
  });
});

describe('linkState', () => {
  it('maps connection states to what the UI says', () => {
    expect(linkState('new')).toBe('connecting');
    expect(linkState('connecting')).toBe('connecting');
    expect(linkState('connected')).toBe('connected');
    expect(linkState('failed')).toBe('blocked');
    expect(linkState('disconnected')).toBe('blocked');
  });
});
