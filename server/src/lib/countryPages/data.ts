import type { InternationalCountry } from '../countries/index.js';

/**
 * Facts of the "International candidates" pages (/en/countries/<slug>, also /de and /ru): the German missions that
 * handle national (work) visas for each country and the passport number format our forms check
 * (lib/passport/number.ts). Names only: the binding information (responsibility by region, appointment channel,
 * checklists) is always on the mission's own website — the pages say so and link to the Federal Foreign Office.
 * The mission list mirrors client/src/lib/germanMissions.ts (embassy suggestion of the appointment form).
 */

export const COUNTRY_PAGE_LOCALES = ['en', 'de', 'ru'] as const;
export type CountryPageLocale = (typeof COUNTRY_PAGE_LOCALES)[number];
type T = Record<CountryPageLocale, string>;

export interface Mission {
  kind: 'EMBASSY' | 'CONSULATE';
  city: T;
}

export interface CountryFacts {
  slug: string;
  code: InternationalCountry;
  name: T;
  /** "in Pakistan" etc. where a language needs its own case (ru: "в Пакистане"). */
  inName: T;
  /** IANA zone of the missions. */
  tz: string;
  missions: Mission[];
  /** Example passport number the forms accept (lib/passport/number.ts). */
  passportExample: string;
  /** Country-specific note shown at the top of the missions section. */
  note: T;
}

const t = (en: string, de: string, ru: string): T => ({ en, de, ru });

export const COUNTRY_FACTS: CountryFacts[] = [
  {
    slug: 'pakistan',
    code: 'PK',
    name: t('Pakistan', 'Pakistan', 'Пакистан'),
    inName: t('in Pakistan', 'in Pakistan', 'в Пакистане'),
    tz: 'Asia/Karachi',
    missions: [
      { kind: 'EMBASSY', city: t('Islamabad', 'Islamabad', 'Исламабад') },
      { kind: 'CONSULATE', city: t('Karachi', 'Karachi', 'Карачи') },
    ],
    passportExample: 'AB1234567',
    note: t(
      'Germany has an embassy in Islamabad and a consulate general in Karachi. Which one handles your application depends on where you live — the missions’ website says which provinces belong to which mission.',
      'Deutschland hat eine Botschaft in Islamabad und ein Generalkonsulat in Karachi. Welche Vertretung zuständig ist, hängt von Ihrem Wohnort ab — die Website der Vertretungen nennt die Provinzen.',
      'В Германии есть посольство в Исламабаде и генеральное консульство в Карачи. Какое из них отвечает за ваше заявление, зависит от места проживания — на сайте представительств указано, какие провинции к кому относятся.',
    ),
  },
  {
    slug: 'india',
    code: 'IN',
    name: t('India', 'Indien', 'Индия'),
    inName: t('in India', 'in Indien', 'в Индии'),
    tz: 'Asia/Kolkata',
    missions: [
      { kind: 'EMBASSY', city: t('New Delhi', 'New Delhi', 'Нью-Дели') },
      { kind: 'CONSULATE', city: t('Mumbai', 'Mumbai', 'Мумбаи') },
      { kind: 'CONSULATE', city: t('Chennai', 'Chennai', 'Ченнаи') },
      { kind: 'CONSULATE', city: t('Kolkata', 'Kolkata', 'Калькутта') },
      { kind: 'CONSULATE', city: t('Bengaluru', 'Bengaluru', 'Бангалор') },
    ],
    passportExample: 'K1234567',
    note: t(
      'Germany has an embassy in New Delhi and consulates general in Mumbai, Chennai, Kolkata and Bengaluru. The responsible mission depends on the state you live in; visa applications in India are usually submitted through the channel the missions name on their website.',
      'Deutschland hat eine Botschaft in New Delhi und Generalkonsulate in Mumbai, Chennai, Kolkata und Bengaluru. Zuständig ist die Vertretung Ihres Bundesstaates; Visumanträge werden in Indien über den Weg gestellt, den die Vertretungen auf ihrer Website nennen.',
      'У Германии есть посольство в Нью-Дели и генеральные консульства в Мумбаи, Ченнаи, Калькутте и Бангалоре. Ответственное представительство зависит от штата проживания; заявления в Индии подаются тем способом, который указан на сайте представительств.',
    ),
  },
  {
    slug: 'nigeria',
    code: 'NG',
    name: t('Nigeria', 'Nigeria', 'Нигерия'),
    inName: t('in Nigeria', 'in Nigeria', 'в Нигерии'),
    tz: 'Africa/Lagos',
    missions: [
      { kind: 'EMBASSY', city: t('Abuja', 'Abuja', 'Абуджа') },
      { kind: 'CONSULATE', city: t('Lagos', 'Lagos', 'Лагос') },
    ],
    passportExample: 'A12345678',
    note: t(
      'Germany has an embassy in Abuja and a consulate general in Lagos. Which one is responsible depends on your state of residence — check the missions’ website before you prepare your appointment.',
      'Deutschland hat eine Botschaft in Abuja und ein Generalkonsulat in Lagos. Zuständig ist die Vertretung Ihres Bundesstaates — prüfen Sie das vor der Terminvorbereitung auf der Website der Vertretungen.',
      'У Германии есть посольство в Абудже и генеральное консульство в Лагосе. Ответственное представительство зависит от штата проживания — проверьте это на сайте представительств заранее.',
    ),
  },
  {
    slug: 'bangladesh',
    code: 'BD',
    name: t('Bangladesh', 'Bangladesch', 'Бангладеш'),
    inName: t('in Bangladesh', 'in Bangladesch', 'в Бангладеш'),
    tz: 'Asia/Dhaka',
    missions: [{ kind: 'EMBASSY', city: t('Dhaka', 'Dhaka', 'Дакка') }],
    passportExample: 'A12345678',
    note: t(
      'National visas for Germany are handled by the German Embassy in Dhaka. Its website lists the current appointment procedure and the checklist for each kind of visa.',
      'Nationale Visa für Deutschland bearbeitet die Deutsche Botschaft Dhaka. Ihre Website nennt das aktuelle Terminverfahren und die Checkliste für jede Visumart.',
      'Национальные визы в Германию оформляет посольство Германии в Дакке. На его сайте указан текущий порядок записи и список документов для каждого вида визы.',
    ),
  },
  {
    slug: 'egypt',
    code: 'EG',
    name: t('Egypt', 'Ägypten', 'Египет'),
    inName: t('in Egypt', 'in Ägypten', 'в Египте'),
    tz: 'Africa/Cairo',
    missions: [{ kind: 'EMBASSY', city: t('Cairo', 'Kairo', 'Каир') }],
    passportExample: 'A12345678',
    note: t(
      'National visas for Germany are handled by the German Embassy in Cairo. Its website lists the current appointment procedure and the checklists.',
      'Nationale Visa für Deutschland bearbeitet die Deutsche Botschaft Kairo. Ihre Website nennt das aktuelle Terminverfahren und die Checklisten.',
      'Национальные визы в Германию оформляет посольство Германии в Каире. На его сайте указан текущий порядок записи и списки документов.',
    ),
  },
  {
    slug: 'philippines',
    code: 'PH',
    name: t('Philippines', 'Philippinen', 'Филиппины'),
    inName: t('in the Philippines', 'auf den Philippinen', 'на Филиппинах'),
    tz: 'Asia/Manila',
    missions: [{ kind: 'EMBASSY', city: t('Manila', 'Manila', 'Манила') }],
    passportExample: 'P1234567A',
    note: t(
      'National visas for Germany are handled by the German Embassy in Manila. Its website lists the current appointment procedure and the checklists, including those for nursing professionals.',
      'Nationale Visa für Deutschland bearbeitet die Deutsche Botschaft Manila. Ihre Website nennt das aktuelle Terminverfahren und die Checklisten, auch für Pflegekräfte.',
      'Национальные визы в Германию оформляет посольство Германии в Маниле. На его сайте указан текущий порядок записи и списки документов, в том числе для медсестёр.',
    ),
  },
  {
    slug: 'kenya',
    code: 'KE',
    name: t('Kenya', 'Kenia', 'Кения'),
    inName: t('in Kenya', 'in Kenia', 'в Кении'),
    tz: 'Africa/Nairobi',
    missions: [{ kind: 'EMBASSY', city: t('Nairobi', 'Nairobi', 'Найроби') }],
    passportExample: 'AK1234567',
    note: t(
      'National visas for Germany are handled by the German Embassy in Nairobi. Its website lists the current appointment procedure and the checklists.',
      'Nationale Visa für Deutschland bearbeitet die Deutsche Botschaft Nairobi. Ihre Website nennt das aktuelle Terminverfahren und die Checklisten.',
      'Национальные визы в Германию оформляет посольство Германии в Найроби. На его сайте указан текущий порядок записи и списки документов.',
    ),
  },
];

export const countryFactsBySlug = (slug: string) => COUNTRY_FACTS.find((c) => c.slug === slug) ?? null;
export const countryFactsByCode = (code: string | null | undefined) => COUNTRY_FACTS.find((c) => c.code === code) ?? null;
export const isCountryPageLocale = (l: string | null | undefined): l is CountryPageLocale => !!l && (COUNTRY_PAGE_LOCALES as readonly string[]).includes(l);

/** Date the facts were last checked against the official sources (sitemap lastmod, "as of" line). */
/**
 * Public switch (owner decision 2026-12-21): the pages stay hidden until their facts are checked by hand against the
 * official sources. false → 404 everywhere, no sitemap entries. To publish: true here AND in
 * client/src/i18n/pagesCountries.ts (footer link), and set COUNTRY_PAGES_CHECKED to the day of the check.
 */
export const COUNTRY_PAGES_PUBLISHED: boolean = false;

export const COUNTRY_PAGES_CHECKED = '2026-12-20';
