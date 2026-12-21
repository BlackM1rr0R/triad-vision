/**
 * The rejection note of the document review, written in the CLIENT's language: a ready-made reason adds its sentence
 * to the text field, picking it again takes the sentence out, and staff may edit everything in between. Pure
 * (tests: rejectText.test.ts).
 */
export const NOTE_MAX = 1000; // server limit of `note`

const sentence = (s: string) => (/[.!?…]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);

/** The reason's sentence is (still) in the text; an edited sentence counts as the staff member's own words. */
export const hasReason = (text: string, reason: string) => text.includes(sentence(reason));

export const toggleReason = (text: string, reason: string): string => {
  const s = sentence(reason);
  if (text.includes(s)) return text.replace(s, ' ').replace(/[ \t]{2,}/g, ' ').trim();
  const base = text.trim();
  return base ? `${sentence(base)} ${s}` : s;
};
