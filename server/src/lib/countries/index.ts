import { PASSPORT_COUNTRIES, type PassportCountry } from '../passport/number.js';

/**
 * Countries of our candidates (pure, no database). Azerbaijan is the default and keeps today's behaviour everywhere;
 * the "international" countries (candidates who write in English: Pakistan, India, Nigeria, Bangladesh, Egypt, the
 * Philippines, Kenya) get their own public pages (lib/countryPages), the German missions there as embassy suggestion
 * (client/src/lib/germanMissions.ts) and a few extra, optional checklist items (lib/docsIntel/requirementTemplates.ts).
 *
 * The home country is the passport country chosen at sign-up (User.homeCountry; OTHER / none = null).
 */
export const INTERNATIONAL_COUNTRIES = ['PK', 'IN', 'NG', 'BD', 'EG', 'PH', 'KE'] as const;
export type InternationalCountry = (typeof INTERNATIONAL_COUNTRIES)[number];

export const DEFAULT_HOME_COUNTRY = 'AZ';

export const isInternationalCountry = (code: string | null | undefined): code is InternationalCountry =>
  !!code && (INTERNATIONAL_COUNTRIES as readonly string[]).includes(code);

/** The stored home country of a sign-up passport country (OTHER / unknown → null). */
export const homeCountryOf = (passportCountry: string | null | undefined): Exclude<PassportCountry, 'OTHER'> | null =>
  passportCountry && passportCountry !== 'OTHER' && (PASSPORT_COUNTRIES as readonly string[]).includes(passportCountry)
    ? (passportCountry as Exclude<PassportCountry, 'OTHER'>)
    : null;

/** DEFAULT = the Azerbaijani list exactly as before; INTERNATIONAL = + the optional items below. */
export type ChecklistVariant = 'DEFAULT' | 'INTERNATIONAL';
export const checklistVariantOf = (homeCountry: string | null | undefined): ChecklistVariant => (isInternationalCountry(homeCountry) ? 'INTERNATIONAL' : 'DEFAULT');

type L10n = { az: string; de: string; en: string; ru: string };
interface ExtraRequirement {
  key: string;
  required: false;
  title: L10n;
  description?: L10n;
}

/** Optional checklist items for international candidates (never required: the embassy's own list decides). */
export const INTERNATIONAL_REQUIREMENTS: Record<'INITIAL' | 'EMBASSY', ExtraRequirement[]> = {
  INITIAL: [
    {
      key: 'ENGLISH_CERT',
      required: false,
      title: { az: 'İngilis dili sertifikatı (varsa)', de: 'Englisch-Sprachnachweis (falls vorhanden)', en: 'English language certificate (if any)', ru: 'Сертификат по английскому языку (если есть)' },
      description: { az: 'Məsələn, IELTS və ya TOEFL.', de: 'Zum Beispiel IELTS oder TOEFL.', en: 'For example IELTS or TOEFL.', ru: 'Например, IELTS или TOEFL.' },
    },
    {
      key: 'ZAB_STATEMENT',
      required: false,
      title: { az: 'ZAB müqayisə arayışı (ali təhsil varsa)', de: 'Zeugnisbewertung der ZAB (bei Hochschulabschluss)', en: 'ZAB statement of comparability (university degree)', ru: 'Заключение ZAB о сопоставимости (при высшем образовании)' },
      description: {
        az: 'Diplomunuz anabin bazasında yoxdursa və ya "H+" deyilsə lazım ola bilər.',
        de: 'Kann nötig sein, wenn der Abschluss in anabin fehlt oder nicht mit „H+“ bewertet ist.',
        en: 'May be needed when your degree is not listed in anabin or not rated “H+”.',
        ru: 'Может понадобиться, если диплома нет в anabin или он не отмечен «H+».',
      },
    },
  ],
  EMBASSY: [
    {
      key: 'MISSION_CHECKLIST',
      required: false,
      title: { az: 'Səfirliyin öz sənəd siyahısı', de: 'Checkliste Ihrer Auslandsvertretung', en: 'Your German mission’s own checklist', ru: 'Список документов вашего посольства' },
      description: {
        az: 'Səfirliyin saytındakı siyahını yükləyin: ölkəyə görə əlavə sənəd və ya sənədlərin yoxlanması tələb oluna bilər. Qərarı səfirlik verir.',
        de: 'Laden Sie die Liste von der Website der Vertretung hoch: je nach Land können weitere Unterlagen oder eine Urkundenüberprüfung verlangt werden. Die Vertretung entscheidet.',
        en: 'Upload the list from the mission’s website: depending on the country, extra documents or a document verification may be required. The embassy decides.',
        ru: 'Загрузите список с сайта представительства: в зависимости от страны могут потребоваться дополнительные документы или их проверка. Решение принимает посольство.',
      },
    },
  ],
};

/** The international items a list does not have yet (by key), numbered after it. */
export const missingInternationalRequirements = (stage: 'INITIAL' | 'EMBASSY', keys: (string | null)[], start: number) => {
  const have = new Set(keys.filter(Boolean));
  return INTERNATIONAL_REQUIREMENTS[stage]
    .filter((r) => !have.has(r.key))
    .map((r, i) => ({ key: r.key, title: r.title, description: r.description, required: r.required, sortOrder: start + i }));
};
