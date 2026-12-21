/**
 * "International candidates" (server lib/countryPages): the footer link in every site language and the UI labels
 * of the pages. The pages themselves exist in English, German and Russian only (their text comes from the server);
 * the other languages link to the English pages.
 */
const az = { countriesNav: { link: 'Digər ölkələrdən namizədlər', loading: 'Yüklənir…', missing: 'Bu səhifə yalnız ingilis, alman və rus dilindədir.' } };
const de: typeof az = { countriesNav: { link: 'Internationale Bewerber', loading: 'Wird geladen…', missing: 'Diese Seite gibt es nur auf Englisch, Deutsch und Russisch.' } };
const en: typeof az = { countriesNav: { link: 'International candidates', loading: 'Loading…', missing: 'This page is available in English, German and Russian only.' } };
const ru: typeof az = { countriesNav: { link: 'Кандидаты из других стран', loading: 'Загрузка…', missing: 'Эта страница есть только на английском, немецком и русском.' } };
const tr: typeof az = { countriesNav: { link: 'Uluslararası adaylar', loading: 'Yükleniyor…', missing: 'Bu sayfa yalnızca İngilizce, Almanca ve Rusça mevcut.' } };
const uk: typeof az = { countriesNav: { link: 'Кандидати з інших країн', loading: 'Завантаження…', missing: 'Ця сторінка є лише англійською, німецькою та російською.' } };

export const pagesCountries = { az, de, en, ru, tr, uk };

/** Languages the pages exist in (server lib/countryPages/data.ts COUNTRY_PAGE_LOCALES). */
export const COUNTRY_PAGE_LOCALES = ['en', 'de', 'ru'] as const;

/** Footer link on/off: same switch as COUNTRY_PAGES_PUBLISHED in server lib/countryPages/data.ts (hidden until the facts are checked). */
export const COUNTRY_PAGES_PUBLISHED: boolean = false;
