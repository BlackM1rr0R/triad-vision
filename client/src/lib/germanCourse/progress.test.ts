import { describe, expect, it } from 'vitest';
import { courseProgress, gradeQuiz, lessonItemId, quizItemId, quizPassed, streak, unitProgress, unitUnlocked } from './progress';
import { GERMAN_UNITS } from './units';

const u0 = GERMAN_UNITS[0]!;

describe('german course content', () => {
  it('has valid ids and sizes', () => {
    expect(GERMAN_UNITS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(GERMAN_UNITS.map((u) => u.id)).size).toBe(GERMAN_UNITS.length);
    for (const u of GERMAN_UNITS) {
      expect(u.id).toMatch(/^[a-z0-9-]+$/);
      expect(u.lessons.length).toBeGreaterThanOrEqual(2);
      expect(u.quiz.length).toBeGreaterThanOrEqual(6);
      for (const l of u.lessons) {
        expect(l.items.length).toBeGreaterThanOrEqual(8);
        for (const i of l.items) expect(i.de && i.az && i.en && i.ru).toBeTruthy();
      }
      for (const q of u.quiz) {
        for (const lang of ['az', 'de', 'en', 'ru'] as const) {
          expect(q.options[lang]).toHaveLength(4);
          expect(new Set(q.options[lang]).size).toBe(4);
        }
        expect(q.correct).toBeGreaterThanOrEqual(0);
        expect(q.correct).toBeLessThan(4);
      }
    }
  });
});

describe('progress', () => {
  it('counts lessons and quiz of a unit', () => {
    const done = new Set([lessonItemId(u0.id, u0.lessons[0]!.id)]);
    expect(unitProgress(u0, done)).toEqual({ done: 1, total: u0.lessons.length + 1, pct: Math.round((1 / (u0.lessons.length + 1)) * 100) });
    expect(courseProgress(GERMAN_UNITS, new Set()).pct).toBe(0);
  });

  it('reaches 100 % when everything is done', () => {
    const all = new Set(GERMAN_UNITS.flatMap((u) => [...u.lessons.map((l) => lessonItemId(u.id, l.id)), quizItemId(u.id)]));
    expect(courseProgress(GERMAN_UNITS, all)).toMatchObject({ pct: 100 });
  });

  it('quiz passes at 70 %', () => {
    expect(quizPassed(5, 7)).toBe(true);
    expect(quizPassed(4, 7)).toBe(false);
    expect(quizPassed(7, 10)).toBe(true);
    expect(quizPassed(0, 0)).toBe(false);
  });

  it('unlocks the next unit after the previous quiz', () => {
    expect(unitUnlocked(GERMAN_UNITS, 0, new Set())).toBe(true);
    expect(unitUnlocked(GERMAN_UNITS, 1, new Set())).toBe(false);
    expect(unitUnlocked(GERMAN_UNITS, 1, new Set([quizItemId(u0.id)]))).toBe(true);
    expect(unitUnlocked(GERMAN_UNITS, 2, new Set([quizItemId(u0.id)]))).toBe(false);
  });

  it('grades a quiz', () => {
    const all = Object.fromEntries(u0.quiz.map((q) => [q.id, q.correct]));
    expect(gradeQuiz(u0.quiz, all)).toMatchObject({ score: u0.quiz.length, passed: true, wrong: [] });
    const g = gradeQuiz(u0.quiz, {});
    expect(g.score).toBe(0);
    expect(g.passed).toBe(false);
    expect(g.wrong).toHaveLength(u0.quiz.length);
  });
});

describe('streak', () => {
  const today = new Date(2026, 5, 10, 15, 0);
  const at = (m: number, d: number) => new Date(2026, m, d, 12, 0).toISOString();
  it('counts consecutive days ending today', () => {
    expect(streak([at(5, 10), at(5, 9), at(5, 8)], today)).toBe(3);
  });
  it('may end yesterday', () => {
    expect(streak([at(5, 9), at(5, 8)], today)).toBe(2);
  });
  it('is 0 after a gap of a day or more', () => {
    expect(streak([at(5, 8)], today)).toBe(0);
    expect(streak([], today)).toBe(0);
  });
  it('stops at a gap and ignores duplicates / bad dates', () => {
    expect(streak([at(5, 10), at(5, 10), at(5, 8), 'nope'], today)).toBe(1);
  });
});
