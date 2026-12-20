// Pure progress logic of the German course (no React, no network). Item ids: `lesson:<unitId>:<lessonId>`, `quiz:<unitId>`.
import type { QuizQuestion, Unit } from './units';

export const PASS_RATIO = 0.7;

export const lessonItemId = (unitId: string, lessonId: string) => `lesson:${unitId}:${lessonId}`;
export const quizItemId = (unitId: string) => `quiz:${unitId}`;

export const unitItemIds = (unit: Unit): string[] => [...unit.lessons.map((l) => lessonItemId(unit.id, l.id)), quizItemId(unit.id)];

type Done = ReadonlySet<string> | readonly string[];
const has = (done: Done, id: string) => (Array.isArray(done) ? (done as readonly string[]).includes(id) : (done as ReadonlySet<string>).has(id));

export type Progress = { done: number; total: number; pct: number };
const make = (done: number, total: number): Progress => ({ done, total, pct: total === 0 ? 0 : Math.round((done / total) * 100) });

export const unitProgress = (unit: Unit, doneIds: Done): Progress => {
  const ids = unitItemIds(unit);
  return make(ids.filter((id) => has(doneIds, id)).length, ids.length);
};

export const courseProgress = (units: readonly Unit[], doneIds: Done): Progress => {
  let done = 0;
  let total = 0;
  for (const u of units) {
    const p = unitProgress(u, doneIds);
    done += p.done;
    total += p.total;
  }
  return make(done, total);
};

/** Passing needs at least 70 % of the maximum. */
export const quizPassed = (score: number, max: number): boolean => max > 0 && score / max >= PASS_RATIO;

/** First unit is open; a later unit opens when the quiz of the previous unit is done (passed). */
export const unitUnlocked = (units: readonly Unit[], index: number, doneIds: Done): boolean => {
  if (index <= 0) return true;
  const prev = units[index - 1];
  return !!prev && has(doneIds, quizItemId(prev.id));
};

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Consecutive calendar days with activity, ending today or yesterday (local date). */
export const streak = (dates: readonly string[], today: Date): number => {
  const days = new Set<string>();
  for (const s of dates) {
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) days.add(dayKey(d));
  }
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(cursor))) {
    n += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
};

/** answers: chosen option index per question id. Unanswered counts as wrong. */
export const gradeQuiz = (quiz: readonly QuizQuestion[], answers: Readonly<Record<string, number>>): { score: number; max: number; passed: boolean; wrong: string[] } => {
  const wrong: string[] = [];
  let score = 0;
  for (const q of quiz) {
    if (answers[q.id] === q.correct) score += 1;
    else wrong.push(q.id);
  }
  return { score, max: quiz.length, passed: quizPassed(score, quiz.length), wrong };
};
