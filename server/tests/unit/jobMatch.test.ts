import { describe, expect, it } from 'vitest';
import { answersSchema, rankVacancies, scoreVacancy, type QuizAnswers, type QuizVacancy } from '../../src/lib/jobMatch/score.js';

const NOW = new Date('2026-12-01T00:00:00Z');
const base: QuizAnswers = { area: 'truck-driver', experience: 'y3_5', german: 'B1', family: 'alone', region: 'any', start: 'now' };
const vac = (over: Partial<QuizVacancy> = {}): QuizVacancy => ({ profession: 'LKW-Fahrer', germanLevel: 'A2', minExperience: 2, city: 'Hamburg', employmentType: 'FULL_TIME', closesAt: null, ...over });

describe('job-match quiz scoring', () => {
  it('a perfect fit scores 100 and explains why', () => {
    const r = scoreVacancy({ ...base, region: 'Hamburg' }, vac(), NOW)!;
    expect(r.score).toBe(100);
    expect(r.reasons).toEqual(expect.arrayContaining(['PROFESSION', 'GERMAN_OK', 'EXPERIENCE_OK', 'REGION', 'START_OK']));
  });

  it('a chosen profession area is a hard filter; "any" is not', () => {
    expect(scoreVacancy(base, vac({ profession: 'Koch' }), NOW)).toBeNull();
    expect(scoreVacancy(base, vac({ profession: null }), NOW)).toBeNull();
    expect(scoreVacancy({ ...base, area: 'any' }, vac({ profession: 'Koch' }), NOW)).not.toBeNull();
  });

  it('German level: one level short is a partial score, more is a gap', () => {
    const ok = scoreVacancy({ ...base, german: 'A2' }, vac({ germanLevel: 'A2' }), NOW)!.score;
    const one = scoreVacancy({ ...base, german: 'A1' }, vac({ germanLevel: 'A2' }), NOW)!;
    const two = scoreVacancy({ ...base, german: 'none' }, vac({ germanLevel: 'A2' }), NOW)!;
    expect(ok).toBeGreaterThan(one.score);
    expect(one.score).toBeGreaterThan(two.score);
    expect(two.reasons).toContain('GERMAN_GAP');
  });

  it('experience below the minimum lowers the score', () => {
    const ok = scoreVacancy({ ...base, experience: 'y3_5' }, vac({ minExperience: 3 }), NOW)!.score;
    const low = scoreVacancy({ ...base, experience: 'none' }, vac({ minExperience: 3 }), NOW)!;
    expect(low.score).toBeLessThan(ok);
    expect(low.reasons).toContain('EXPERIENCE_GAP');
  });

  it('a family scores seasonal work lower than steady work; someone alone does not mind', () => {
    const seasonal = vac({ employmentType: 'SEASONAL' });
    expect(scoreVacancy({ ...base, family: 'family' }, seasonal, NOW)!.score).toBeLessThan(scoreVacancy({ ...base, family: 'family' }, vac(), NOW)!.score);
    expect(scoreVacancy({ ...base, family: 'alone' }, seasonal, NOW)!.score).toBe(scoreVacancy({ ...base, family: 'alone' }, vac(), NOW)!.score);
  });

  it('a vacancy that closes before the start date loses the start points', () => {
    const soon = vac({ closesAt: new Date('2027-01-10T00:00:00Z') });
    expect(scoreVacancy({ ...base, start: 'later' }, soon, NOW)!.reasons).not.toContain('START_OK');
    expect(scoreVacancy({ ...base, start: 'now' }, soon, NOW)!.reasons).toContain('START_OK');
  });

  it('ranks best first, drops weak matches and vacancies without a free place, and caps the list', () => {
    const list = [
      { id: 'a', ...vac() },
      { id: 'b', ...vac({ germanLevel: 'B2', minExperience: 8 }) },
      { id: 'full', ...vac() },
      { id: 'cook', ...vac({ profession: 'Koch' }) },
    ];
    const ranked = rankVacancies(base, list, (id) => (id === 'full' ? 0 : 3), 6, NOW);
    expect(ranked.map((r) => r.vacancy.id)).toEqual(['a', 'b']);
    expect(ranked[0].score).toBeGreaterThanOrEqual(ranked[1].score);
    expect(rankVacancies(base, list, () => 1, 1, NOW)).toHaveLength(1);
  });

  it('the answers schema accepts the six answers only', () => {
    expect(answersSchema.safeParse(base).success).toBe(true);
    expect(answersSchema.safeParse({ ...base, area: 'astronaut' }).success).toBe(false);
    expect(answersSchema.safeParse({ ...base, german: 'C2' }).success).toBe(false);
    expect(answersSchema.safeParse({ ...base, email: 'a@b.de' }).success).toBe(false); // no personal data accepted
  });
});
