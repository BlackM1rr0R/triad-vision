/**
 * Self-study progress of static cabinet content (no server-side content, no AI):
 *   interview  — interview simulator: question ids ("q:<questionId>") and checklist ticks ("check:<key>")
 *   german     — German course A1 → A2: "lesson:<unit>:<lesson>", "quiz:<unit>" (score / max of the best pass)
 *   lifeguide  — "Almaniyada həyat kitabçası": first-month steps ("step:<key>")
 * Answers (voice recordings, typed text) are never sent: they stay in the browser.
 */
export const LEARNING_AREAS = ['interview', 'german', 'lifeguide'] as const;
export type LearningArea = (typeof LEARNING_AREAS)[number];
export const isLearningArea = (v: unknown): v is LearningArea => typeof v === 'string' && (LEARNING_AREAS as readonly string[]).includes(v);

/** Item ids: lower-case letters, digits and : _ - (cuid question ids included), at most 60 characters. */
export const ITEM_ID_RE = /^[a-z0-9][a-z0-9:_-]{0,59}$/;
export const isItemId = (v: unknown): v is string => typeof v === 'string' && ITEM_ID_RE.test(v);

/** At most this many rows per client and area (protects against scripted spam). */
export const MAX_ITEMS_PER_AREA = 500;

/** Clamped score / max; null when not given or nonsense. */
export const clampScore = (score: unknown, max: unknown): { score: number | null; max: number | null } => {
  const m = typeof max === 'number' && Number.isFinite(max) ? Math.min(1000, Math.max(1, Math.round(max))) : null;
  if (typeof score !== 'number' || !Number.isFinite(score) || m === null) return { score: null, max: null };
  return { score: Math.min(m, Math.max(0, Math.round(score))), max: m };
};

/** Keeps the better of two results (by ratio); a missing new score never removes an old one. */
export const bestScore = (prev: { score: number | null; max: number | null } | null, next: { score: number | null; max: number | null }) => {
  if (next.score === null || next.max === null) return prev && prev.score !== null ? { score: prev.score, max: prev.max } : next;
  if (!prev || prev.score === null || prev.max === null) return next;
  return next.score / next.max >= prev.score / prev.max ? next : { score: prev.score, max: prev.max };
};
