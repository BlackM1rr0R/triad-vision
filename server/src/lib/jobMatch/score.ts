import { z } from 'zod';
import { PROFESSION_HUBS, PROFESSION_HUB_SLUGS } from '../professionHubs.js';
import { canonicalProfession, germanRank } from '../matching.js';

/**
 * "Sizə uyğun iş" quiz (/job-match): pure, deterministic matching of six single-choice answers against OPEN public
 * vacancies. No AI, no stored answers, no personal data. The route (routes/jobMatch.ts) loads the vacancies and
 * serialises them with the same public serializer as the job board (employer names are never public).
 *
 * Weights (sum 100): profession 35 · German 25 · experience 15 · region 10 · family 10 · start 5.
 * A chosen profession area is a hard filter (vacancies of other professions are not listed).
 */

export const AREAS = [...PROFESSION_HUB_SLUGS, 'any'] as const;
export const EXPERIENCE = ['none', 'y1_2', 'y3_5', 'y6'] as const;
export const GERMAN = ['none', 'A1', 'A2', 'B1', 'B2'] as const;
export const FAMILY = ['alone', 'family'] as const;
export const START = ['now', 'm3', 'm6', 'later'] as const;

export const answersSchema = z
  .object({
    area: z.enum(AREAS),
    experience: z.enum(EXPERIENCE),
    german: z.enum(GERMAN),
    family: z.enum(FAMILY),
    /** 'any' or a city name as listed by the job board facets. */
    region: z.string().trim().min(1).max(80),
    start: z.enum(START),
  })
  .strict();
export type QuizAnswers = z.infer<typeof answersSchema>;

export const EXPERIENCE_YEARS: Record<(typeof EXPERIENCE)[number], number> = { none: 0, y1_2: 1, y3_5: 3, y6: 6 };
const START_MONTHS: Record<(typeof START)[number], number> = { now: 0, m3: 3, m6: 6, later: 9 };

export interface QuizVacancy {
  profession: string | null;
  germanLevel: string | null;
  minExperience: number | null;
  city: string | null;
  employmentType: string | null;
  closesAt: Date | null;
}

export type Reason = 'PROFESSION' | 'GERMAN_OK' | 'GERMAN_GAP' | 'EXPERIENCE_OK' | 'EXPERIENCE_GAP' | 'REGION' | 'FAMILY_STABLE' | 'START_OK';

export const areaProfessions = (area: QuizAnswers['area']): string[] | null =>
  area === 'any' ? null : [...new Set(PROFESSION_HUBS.filter((h) => h.slug === area).flatMap((h) => h.professions))];

const lowerCity = (s: string | null) => (s ?? '').trim().toLowerCase();

/** Score 0–100 and the reasons; `null` when the vacancy is excluded by the chosen profession area. */
export const scoreVacancy = (a: QuizAnswers, v: QuizVacancy, now = new Date()): { score: number; reasons: Reason[] } | null => {
  const reasons: Reason[] = [];
  let score = 0;

  const wanted = areaProfessions(a.area);
  if (wanted) {
    const own = canonicalProfession(v.profession);
    if (!own || !wanted.includes(own)) return null;
    score += 35;
    reasons.push('PROFESSION');
  } else score += 15;

  const need = v.germanLevel ? germanRank(v.germanLevel) : 0;
  const have = germanRank(a.german);
  if (need <= have) {
    score += 25;
    reasons.push('GERMAN_OK');
  } else if (need - have === 1) {
    score += 10;
    reasons.push('GERMAN_GAP');
  } else reasons.push('GERMAN_GAP');

  const years = EXPERIENCE_YEARS[a.experience];
  if (!v.minExperience || years >= v.minExperience) {
    score += 15;
    reasons.push('EXPERIENCE_OK');
  } else {
    if (v.minExperience - years <= 1) score += 7;
    reasons.push('EXPERIENCE_GAP');
  }

  if (a.region === 'any') score += 5;
  else if (lowerCity(v.city) === a.region.trim().toLowerCase() || lowerCity(v.city).includes(a.region.trim().toLowerCase())) {
    score += 10;
    reasons.push('REGION');
  }

  // A family prefers a stable job: seasonal work scores lower.
  if (a.family === 'alone' || v.employmentType !== 'SEASONAL') {
    score += 10;
    if (a.family === 'family') reasons.push('FAMILY_STABLE');
  } else score += 2;

  // Someone who can start only later should not be shown a vacancy that closes before that.
  const startAt = new Date(now.getTime());
  startAt.setMonth(startAt.getMonth() + START_MONTHS[a.start]);
  if (!v.closesAt || v.closesAt >= startAt) {
    score += 5;
    reasons.push('START_OK');
  }

  return { score: Math.min(100, score), reasons };
};

export const MIN_SCORE = 40;

export const rankVacancies = <T extends QuizVacancy & { id: string }>(a: QuizAnswers, vacancies: T[], free: (id: string) => number, limit = 6, now = new Date()) =>
  vacancies
    .flatMap((v) => {
      const r = scoreVacancy(a, v, now);
      return r && r.score >= MIN_SCORE && free(v.id) > 0 ? [{ vacancy: v, ...r }] : [];
    })
    .sort((x, y) => y.score - x.score)
    .slice(0, limit);
