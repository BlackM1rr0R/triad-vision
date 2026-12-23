import { describe, expect, it } from 'vitest';
import { SCENES, choose, initialState, next, progressPct, retry, score, verdict, type StoryState } from './engine';

const rightOf = (i: number) => SCENES[i].choices.find((c) => c.correct)!.id;
const wrongOf = (i: number) => SCENES[i].choices.find((c) => !c.correct)!.id;

describe('story data', () => {
  it('has 7 scenes with 2-3 choices and exactly one right choice each', () => {
    expect(SCENES).toHaveLength(7);
    for (const s of SCENES) {
      expect(s.choices.length).toBeGreaterThanOrEqual(2);
      expect(s.choices.length).toBeLessThanOrEqual(3);
      expect(s.choices.filter((c) => c.correct)).toHaveLength(1);
    }
    expect(new Set(SCENES.map((s) => s.id)).size).toBe(7);
  });
});

describe('transitions', () => {
  it('a right choice shows its explanation, then next advances', () => {
    let s = choose(initialState(), rightOf(0));
    expect(s).toMatchObject({ scene: 0, phase: 'right', picked: rightOf(0), missed: [] });
    s = next(s);
    expect(s).toMatchObject({ scene: 1, phase: 'choosing', picked: null });
  });
  it('a wrong choice stays on the scene, records the miss, and retry returns to choosing', () => {
    let s = choose(initialState(), wrongOf(0));
    expect(s).toMatchObject({ scene: 0, phase: 'wrong', missed: [SCENES[0].id] });
    expect(next(s)).toBe(s); // cannot skip a scene after a wrong choice
    s = retry(s);
    expect(s).toMatchObject({ scene: 0, phase: 'choosing', picked: null, missed: [SCENES[0].id] });
    s = choose(s, wrongOf(0)); // wrong again: counted once
    expect(s.missed).toEqual([SCENES[0].id]);
  });
  it('ignores unknown choices and choices outside the choosing phase', () => {
    const s0 = initialState();
    expect(choose(s0, 'zzz')).toBe(s0);
    const right = choose(s0, rightOf(0));
    expect(choose(right, wrongOf(0))).toBe(right);
    expect(retry(s0)).toBe(s0);
  });
  it('ends after the last scene', () => {
    let s: StoryState = initialState();
    for (let i = 0; i < SCENES.length; i++) s = next(choose(s, rightOf(i)));
    expect(s.phase).toBe('end');
    expect(s.scene).toBe(SCENES.length);
    expect(progressPct(s)).toBe(100);
  });
});

describe('score', () => {
  it('counts scenes solved at the first try', () => {
    let s: StoryState = initialState();
    for (let i = 0; i < SCENES.length; i++) {
      if (i === 2 || i === 4) s = retry(choose(s, wrongOf(i)));
      s = next(choose(s, rightOf(i)));
    }
    expect(score(s)).toBe(5);
    expect(s.missed).toEqual([SCENES[2].id, SCENES[4].id]);
  });
  it('verdict thresholds', () => {
    expect(verdict(7, 7)).toBe('high');
    expect(verdict(6, 7)).toBe('high');
    expect(verdict(4, 7)).toBe('mid');
    expect(verdict(3, 7)).toBe('low');
  });
  it('progress grows with each solved scene', () => {
    expect(progressPct(initialState())).toBe(0);
    expect(progressPct(choose(initialState(), rightOf(0)))).toBe(14);
  });
});
