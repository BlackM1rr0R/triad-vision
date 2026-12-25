/** Language of the AI mail analysis (summary / purpose / reply draft). Pure: unit-tested. */
export const ANALYSIS_LANGS = ['az', 'de', 'en', 'ru', 'tr', 'uk'] as const;
export type AnalysisLang = (typeof ANALYSIS_LANGS)[number];

export const ANALYSIS_LANG_NAME: Record<AnalysisLang, string> = {
  az: 'Azerbaijani',
  de: 'German',
  en: 'English',
  ru: 'Russian',
  tr: 'Turkish',
  uk: 'Ukrainian',
};

export const isAnalysisLang = (v: unknown): v is AnalysisLang => typeof v === 'string' && (ANALYSIS_LANGS as readonly string[]).includes(v);

/** The language asked for explicitly, else the staff member's admin UI language, else Azerbaijani (the default). */
export const resolveAnalysisLanguage = (requested: unknown, userLocale: unknown): AnalysisLang => {
  if (isAnalysisLang(requested)) return requested;
  if (isAnalysisLang(userLocale)) return userLocale;
  return 'az';
};

/** Appended to the triage system prompt: summary and purpose follow the reader's language; the draft stays in the mail's language. */
export const outputLanguageInstruction = (lang: AnalysisLang): string =>
  `\n\nOutput language: write "summary" and "intent" in ${ANALYSIS_LANG_NAME[lang]} (this replaces the rule about the e-mail's own language and the English intent). "summaryEn" stays English. "replyDraft" stays in the e-mail's own language, because it is sent back to the sender.`;

export type LangVariant = {
  text: string;
  intent: string;
  replyDraft?: { language: string; subject: string; body: string } | null;
};

/** The cached variant for a language, or null (a repeat view then costs no AI call). */
export const cachedVariant = (summary: { byLang?: Record<string, LangVariant> } | null | undefined, lang: AnalysisLang): LangVariant | null => summary?.byLang?.[lang] ?? null;
