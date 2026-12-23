/**
 * "Ekranımı göstər" (live screen-share help) — pure logic: session expiry, who may signal, signal validation.
 * The video never touches the server (WebRTC, peer to peer); only small offer / answer / ICE messages are relayed
 * through the realtime bus and are never stored.
 */
export const SESSION_STATUSES = ['WAITING', 'ACTIVE', 'ENDED'] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];
export const WAITING_TTL_MS = 10 * 60 * 1000;
export const ACTIVE_TTL_MS = 60 * 60 * 1000;
/** A signal (SDP offer / answer / ICE candidate) is a few KB; anything bigger is refused. */
export const SIGNAL_MAX_BYTES = 16 * 1024;
export const SIGNAL_TYPES = ['offer', 'answer', 'candidate', 'end'] as const;
export type SignalType = (typeof SIGNAL_TYPES)[number];

export interface SessionLike {
  status: string;
  createdAt: Date;
  startedAt: Date | null;
  clientId: string;
  staffId: string | null;
}

/** True when the session is past its lifetime (waiting 10 min from creation, active 60 min from start). */
export const isExpired = (s: Pick<SessionLike, 'status' | 'createdAt' | 'startedAt'>, now = new Date()) => {
  if (s.status === 'WAITING') return now.getTime() - s.createdAt.getTime() > WAITING_TTL_MS;
  if (s.status === 'ACTIVE') return now.getTime() - (s.startedAt ?? s.createdAt).getTime() > ACTIVE_TTL_MS;
  return true; // ENDED
};

export const expiryDate = (s: Pick<SessionLike, 'status' | 'createdAt' | 'startedAt'>) =>
  s.status === 'WAITING' ? new Date(s.createdAt.getTime() + WAITING_TTL_MS) : new Date((s.startedAt ?? s.createdAt).getTime() + ACTIVE_TTL_MS);

/** The other side of a session for a sender, or null when the sender is not a participant. */
export const counterpart = (s: Pick<SessionLike, 'clientId' | 'staffId'>, userId: string): string | null => {
  if (userId === s.clientId) return s.staffId;
  if (s.staffId && userId === s.staffId) return s.clientId;
  return null;
};
export const isParticipant = (s: Pick<SessionLike, 'clientId' | 'staffId'>, userId: string) => userId === s.clientId || (!!s.staffId && userId === s.staffId);

export interface Signal {
  type: SignalType;
  data?: unknown;
}

/** Validates a signal body: allowed type, JSON-able data, at most SIGNAL_MAX_BYTES. Returns the clean signal or an error code. */
export const validateSignal = (body: unknown): { ok: true; signal: Signal } | { ok: false; error: 'BAD_SIGNAL' | 'SIGNAL_TOO_LARGE' } => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'BAD_SIGNAL' };
  const { type, data } = body as { type?: unknown; data?: unknown };
  if (typeof type !== 'string' || !(SIGNAL_TYPES as readonly string[]).includes(type)) return { ok: false, error: 'BAD_SIGNAL' };
  if (type === 'end') return { ok: true, signal: { type: 'end' } };
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'BAD_SIGNAL' };
  let size = 0;
  try {
    size = Buffer.byteLength(JSON.stringify(data), 'utf8');
  } catch {
    return { ok: false, error: 'BAD_SIGNAL' };
  }
  if (size > SIGNAL_MAX_BYTES) return { ok: false, error: 'SIGNAL_TOO_LARGE' };
  // The offer comes from the client's browser, the answer from staff; each carries an `sdp` string, a candidate a `candidate` string.
  const d = data as Record<string, unknown>;
  if ((type === 'offer' || type === 'answer') && (typeof d.sdp !== 'string' || !d.sdp)) return { ok: false, error: 'BAD_SIGNAL' };
  if (type === 'candidate' && d.candidate !== undefined && typeof d.candidate !== 'string') return { ok: false, error: 'BAD_SIGNAL' };
  return { ok: true, signal: { type: type as SignalType, data } };
};

/** Direction rule: only the client's browser sends the offer (it owns the stream), only staff send the answer. */
export const senderMaySend = (s: Pick<SessionLike, 'clientId'>, userId: string, type: SignalType) => {
  if (type === 'offer') return userId === s.clientId;
  if (type === 'answer') return userId !== s.clientId;
  return true;
};
