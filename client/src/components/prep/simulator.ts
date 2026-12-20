import type { PrepQuestion } from './types';

/**
 * Embassy interview simulator (pure logic). Questions come from /api/interview-prep; the order follows a typical
 * German embassy interview for an employment visa: who you are → the job → employer → salary / contract →
 * accommodation → language → plans. Answers (typed text, voice recordings) never leave the browser; only the
 * "practised" marks are saved (area "interview", `q:<id>`, checklist `check:<key>`).
 */

export const SIM_CATEGORY_ORDER = ['personal', 'purpose', 'motivation', 'work', 'experience', 'qualification', 'employer', 'contract', 'salary', 'start', 'accommodation', 'language', 'finances', 'family', 'travel', 'plans', 'questions'];

/** Interview order: category order above (unknown categories last), then the admin's order. */
export const simulatorOrder = (items: PrepQuestion[]): PrepQuestion[] => {
  const rank = (c: string) => {
    const i = SIM_CATEGORY_ORDER.indexOf(c);
    return i === -1 ? SIM_CATEGORY_ORDER.length : i;
  };
  return [...items].sort((a, b) => rank(a.category) - rank(b.category) || a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
};

export const questionItemId = (id: string) => `q:${id.toLowerCase()}`;
export const checkItemId = (key: string) => `check:${key}`;

/** Interview-day checklist (copy `isim.check.<key>`). */
export const INTERVIEW_CHECKLIST = ['passport', 'appointment', 'contract', 'copies', 'photos', 'insurance', 'employer', 'salary', 'address', 'early'] as const;
export type ChecklistKey = (typeof INTERVIEW_CHECKLIST)[number];

/** Categories where the embassy expects concrete facts (numbers, names, an address). */
const NEEDS_FACTS: Record<string, 'number' | 'name'> = { salary: 'number', contract: 'number', start: 'number', accommodation: 'name', employer: 'name', finances: 'number' };

export type AnswerHint = 'empty' | 'tooShort' | 'tooLong' | 'addNumber' | 'addName' | 'good';

/**
 * Local, free feedback on a typed answer (no AI): length (the embassy wants short, clear answers: 1–4 sentences)
 * and, for some categories, whether a concrete fact is in it (a number such as the salary or the date; a name such
 * as the employer or the city).
 */
export const answerHints = (text: string, category: string): AnswerHint[] => {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return ['empty'];
  const out: AnswerHint[] = [];
  if (words.length < 4) out.push('tooShort');
  if (words.length > 80) out.push('tooLong');
  const need = NEEDS_FACTS[category];
  if (need === 'number' && !/\d/.test(text)) out.push('addNumber');
  // A name (employer, city, street): a capitalised word after the first one.
  if (need === 'name' && !/\p{Lu}[\p{L}-]{2,}/u.test(words.slice(1).join(' '))) out.push('addName');
  return out.length ? out : ['good'];
};

/** Best audio container the browser can record (MediaRecorder), or '' to let the browser choose. */
export const recorderMime = (isSupported: (t: string) => boolean) => ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => isSupported(t)) ?? '';
