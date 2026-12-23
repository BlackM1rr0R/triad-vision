/**
 * Live success ticker (home page) — pure logic. Anonymised: only the kind of event, a profession label, a generic
 * German city and the time rounded down to the hour. Never names, ids, employers or case numbers. Fewer than
 * MIN_EVENTS events in the window → an empty list (a single event would be easy to attribute to a person).
 */
export const FEED_DAYS = 30;
export const MAX_EVENTS = 10;
export const MIN_EVENTS = 3;
export const CACHE_TTL_MS = 10 * 60_000;

export type FeedKind = 'VISA_APPROVED' | 'ARRIVED';

export interface RawEvent {
  kind: FeedKind;
  profession?: string | null;
  city?: string | null;
  at: Date;
}

export interface FeedEvent {
  kind: FeedKind;
  profession: string | null;
  city: string | null;
  /** ISO time, rounded down to the full hour. */
  at: string;
}

/** Letters, spaces, hyphens, dots, slashes and brackets only (no digits, e-mail or URL fragments), at most `max` characters. */
const LABEL_RE = /^[\p{L}][\p{L}\s\-./()&]*$/u;
export const cleanLabel = (raw: string | null | undefined, max = 60): string | null => {
  const s = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!s || s.length > max || !LABEL_RE.test(s)) return null;
  return s;
};

export const roundToHour = (d: Date) => new Date(Math.floor(d.getTime() / 3_600_000) * 3_600_000);
export const windowStart = (now: Date) => new Date(now.getTime() - FEED_DAYS * 86_400_000);

/** Newest first, last 30 days only, at most 10, anonymised; [] below the threshold. */
export const buildFeed = (events: readonly RawEvent[], now = new Date()): FeedEvent[] => {
  const since = windowStart(now).getTime();
  const recent = events.filter((e) => e.at.getTime() >= since && e.at.getTime() <= now.getTime()).sort((a, b) => b.at.getTime() - a.at.getTime());
  if (recent.length < MIN_EVENTS) return [];
  return recent.slice(0, MAX_EVENTS).map((e) => ({
    kind: e.kind,
    profession: cleanLabel(e.profession),
    city: cleanLabel(e.city, 40),
    at: roundToHour(e.at).toISOString(),
  }));
};

/** Tiny in-memory cache with an injectable clock. */
export const makeCache = <T>(ttlMs = CACHE_TTL_MS) => {
  let hit: { at: number; value: T } | null = null;
  return {
    async get(load: () => Promise<T>, now = Date.now()): Promise<T> {
      if (hit && now - hit.at < ttlMs) return hit.value;
      const value = await load();
      hit = { at: now, value };
      return value;
    },
    clear() {
      hit = null;
    },
  };
};
