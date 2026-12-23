/**
 * "Ekranımı göstər": pure helpers shared by the client card and the staff viewer. The video is peer to peer (WebRTC);
 * offer / answer / ICE go through the API (POST …/signal) and come back as the realtime event `help.signal`.
 * Free public STUN only, no TURN: some networks block the connection (the UI then asks to call the office).
 */
export const STUN_URL = 'stun:stun.l.google.com:19302';
export const ICE_SERVERS: { urls: string }[] = [{ urls: STUN_URL }];
/** No connection after this long = most likely a blocking network (no TURN relay). */
export const CONNECT_TIMEOUT_MS = 20_000;

export type SignalType = 'offer' | 'answer' | 'candidate' | 'end';
const TYPES: readonly SignalType[] = ['offer', 'answer', 'candidate', 'end'];

export interface RelayedSignal {
  sessionId: string;
  type: SignalType;
  data: Record<string, unknown> | null;
  reason?: string;
}

/** Reads a `help.signal` realtime payload; null for anything unexpected (wrong session, unknown type, bad data). */
export const parseRelay = (payload: unknown, sessionId: string | null): RelayedSignal | null => {
  if (!payload || typeof payload !== 'object' || !sessionId) return null;
  const p = payload as Record<string, unknown>;
  if (p.sessionId !== sessionId || typeof p.type !== 'string' || !(TYPES as readonly string[]).includes(p.type)) return null;
  const data = p.data && typeof p.data === 'object' && !Array.isArray(p.data) ? (p.data as Record<string, unknown>) : null;
  if ((p.type === 'offer' || p.type === 'answer') && typeof data?.sdp !== 'string') return null;
  return { sessionId, type: p.type as SignalType, data, reason: typeof p.reason === 'string' ? p.reason : undefined };
};

/** The JSON of a local ICE candidate that is sent to the other side (the empty end-of-candidates event is dropped). */
export const candidatePayload = (c: { candidate?: string; sdpMid?: string | null; sdpMLineIndex?: number | null; usernameFragment?: string | null } | null) =>
  c && c.candidate ? { candidate: c.candidate, sdpMid: c.sdpMid ?? null, sdpMLineIndex: c.sdpMLineIndex ?? null, usernameFragment: c.usernameFragment ?? null } : null;

/**
 * Candidates that arrive before the remote description is set are held back and applied once it is
 * (the other side starts sending candidates right after its offer / answer).
 */
export class CandidateBuffer<T> {
  private ready = false;
  private held: T[] = [];
  constructor(private readonly apply: (c: T) => void | Promise<void>) {}
  push(c: T) {
    if (this.ready) void this.apply(c);
    else this.held.push(c);
  }
  /** The remote description is set: apply everything held back, and pass later candidates straight through. */
  open() {
    this.ready = true;
    const list = this.held;
    this.held = [];
    list.forEach((c) => void this.apply(c));
  }
  get pending() {
    return this.held.length;
  }
}

export type Link = 'connecting' | 'connected' | 'blocked';
/** Maps RTCPeerConnection.connectionState to what the UI says. */
export const linkState = (state: string): Link => (state === 'connected' ? 'connected' : state === 'failed' || state === 'closed' || state === 'disconnected' ? 'blocked' : 'connecting');

/** Screen capture is only offered where the browser can do it (not on most phones). */
export const screenShareSupported = () =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function' && typeof RTCPeerConnection !== 'undefined';
