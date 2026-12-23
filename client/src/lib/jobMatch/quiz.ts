/**
 * "Sizə uyğun iş" quiz (client side, /job-match): the question order and the links after the result.
 * The matching itself runs on the server (server/src/lib/jobMatch/score.ts); nothing is stored.
 */
export const QUESTIONS = ['area', 'experience', 'german', 'family', 'region', 'start'] as const;
export type QuestionKey = (typeof QUESTIONS)[number];
export type QuizAnswers = Record<QuestionKey, string>;

/** Quiz profession area → "Start here" profession (client/src/lib/startPlan/rules.ts PROFESSIONS). */
const PLAN_PROFESSION: Record<string, string> = {
  'truck-driver': 'truck-driver',
  courier: 'courier',
  warehouse: 'warehouse',
  cook: 'cook',
  hospitality: 'hospitality',
  nurse: 'nurse',
  electrician: 'electrician',
  'construction-worker': 'construction-worker',
  agriculture: 'agriculture',
};
const PLAN_LEVEL: Record<string, string> = { none: 'none', A1: 'a1', A2: 'a2', B1: 'b1', B2: 'b2' };

/** Register link and the prefilled personal plan (/start/plan?w=…&p=…&l=…, the wizard's own query format). */
export const ctaLinks = (a: Partial<QuizAnswers>) => ({
  register: '/register',
  plan: `/start/plan?${new URLSearchParams({ w: 'worker', p: PLAN_PROFESSION[a.area ?? ''] ?? 'other', l: PLAN_LEVEL[a.german ?? ''] ?? 'none' }).toString()}`,
});
