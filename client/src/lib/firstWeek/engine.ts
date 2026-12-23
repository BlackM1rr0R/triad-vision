/**
 * "Almaniyada ilk həftə" (/first-week): branching story engine. Pure functions, no copy: the scenes' texts live in
 * i18n/pagesFirstWeek.ts (key firstWeek.scenes.<id>). A right choice shows its short explanation and then advances; a wrong
 * choice shows a friendly explanation and offers "try again". The score counts scenes solved on the first try.
 */
export interface SceneChoice {
  id: string;
  correct: boolean;
}
export interface Scene {
  id: string;
  emoji: string;
  /** Tailwind gradient classes of the scene's "illustration". */
  gradient: string;
  choices: SceneChoice[];
}

export const SCENES: Scene[] = [
  { id: 'airport', emoji: '✈️', gradient: 'from-sky-500 to-indigo-600', choices: [{ id: 'a', correct: false }, { id: 'b', correct: true }, { id: 'c', correct: false }] },
  { id: 'anmeldung', emoji: '🏛️', gradient: 'from-amber-500 to-orange-600', choices: [{ id: 'a', correct: true }, { id: 'b', correct: false }, { id: 'c', correct: false }] },
  { id: 'bank', emoji: '🏦', gradient: 'from-emerald-500 to-teal-600', choices: [{ id: 'a', correct: false }, { id: 'b', correct: false }, { id: 'c', correct: true }] },
  { id: 'work', emoji: '🛠️', gradient: 'from-rose-500 to-pink-600', choices: [{ id: 'a', correct: false }, { id: 'b', correct: true }, { id: 'c', correct: false }] },
  { id: 'ticket', emoji: '🚆', gradient: 'from-violet-500 to-purple-600', choices: [{ id: 'a', correct: true }, { id: 'b', correct: false }, { id: 'c', correct: false }] },
  { id: 'doctor', emoji: '🩺', gradient: 'from-cyan-500 to-blue-600', choices: [{ id: 'a', correct: false }, { id: 'b', correct: false }, { id: 'c', correct: true }] },
  { id: 'weekend', emoji: '🌳', gradient: 'from-lime-500 to-green-600', choices: [{ id: 'a', correct: false }, { id: 'b', correct: true }, { id: 'c', correct: false }] },
];

export type Phase = 'choosing' | 'wrong' | 'right' | 'end';

export interface StoryState {
  /** Index of the current scene (SCENES.length once finished). */
  scene: number;
  phase: Phase;
  /** The choice just made (shown with its explanation in the phases wrong / right). */
  picked: string | null;
  /** Scenes in which at least one wrong choice was made (scene ids). */
  missed: string[];
}

export const initialState = (): StoryState => ({ scene: 0, phase: 'choosing', picked: null, missed: [] });

const current = (s: StoryState, scenes: Scene[]) => scenes[s.scene];

/** The player picks a choice. Only valid while choosing; anything else leaves the state unchanged. */
export const choose = (s: StoryState, choiceId: string, scenes: Scene[] = SCENES): StoryState => {
  if (s.phase !== 'choosing') return s;
  const scene = current(s, scenes);
  const choice = scene?.choices.find((c) => c.id === choiceId);
  if (!scene || !choice) return s;
  if (choice.correct) return { ...s, phase: 'right', picked: choice.id };
  return { ...s, phase: 'wrong', picked: choice.id, missed: s.missed.includes(scene.id) ? s.missed : [...s.missed, scene.id] };
};

/** After a wrong choice: back to the same scene (the page keeps the wrong choice greyed out). */
export const retry = (s: StoryState): StoryState => (s.phase === 'wrong' ? { ...s, phase: 'choosing', picked: null } : s);

/** After a right choice: next scene, or the end screen after the last one. */
export const next = (s: StoryState, scenes: Scene[] = SCENES): StoryState => {
  if (s.phase !== 'right') return s;
  const scene = s.scene + 1;
  return scene >= scenes.length ? { ...s, scene, phase: 'end', picked: null } : { ...s, scene, phase: 'choosing', picked: null };
};

/** Scenes solved at the first try. */
export const score = (s: StoryState, scenes: Scene[] = SCENES) => scenes.length - s.missed.length;

export type Verdict = 'high' | 'mid' | 'low';
export const verdict = (points: number, total: number): Verdict => (points >= total - 1 ? 'high' : points >= Math.ceil(total / 2) ? 'mid' : 'low');

/** Progress 0–100 (the end screen is 100). */
export const progressPct = (s: StoryState, scenes: Scene[] = SCENES) => Math.round((Math.min(s.scene + (s.phase === 'right' ? 1 : 0), scenes.length) / scenes.length) * 100);
