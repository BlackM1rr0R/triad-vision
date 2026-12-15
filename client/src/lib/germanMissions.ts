/**
 * German missions that handle national visas (embassy / consulate general), for the "Yer" suggestions of the embassy
 * appointment form. Names only (no addresses: staff may add them in the free text). Labels per language.
 */
type L = { az: string; de: string; en: string; ru: string };
export interface MissionGroup {
  code: string;
  /** IANA zone of the missions (the appointment time is entered and shown in it; lib/appointmentTz). */
  tz: string;
  country: L;
  missions: L[];
}

const m = (de: string, az: string, en: string, ru: string): L => ({ az, de, en, ru });

export const GERMAN_MISSIONS: MissionGroup[] = [
  { code: 'AZ', tz: 'Asia/Baku', country: { az: 'Azərbaycan', de: 'Aserbaidschan', en: 'Azerbaijan', ru: 'Азербайджан' }, missions: [m('Deutsche Botschaft Baku', 'Almaniya səfirliyi, Bakı', 'German Embassy Baku', 'Посольство Германии в Баку')] },
  { code: 'GE', tz: 'Asia/Tbilisi', country: { az: 'Gürcüstan', de: 'Georgien', en: 'Georgia', ru: 'Грузия' }, missions: [m('Deutsche Botschaft Tiflis', 'Almaniya səfirliyi, Tiflis', 'German Embassy Tbilisi', 'Посольство Германии в Тбилиси')] },
  {
    code: 'TR', tz: 'Europe/Istanbul',
    country: { az: 'Türkiyə', de: 'Türkei', en: 'Türkiye', ru: 'Турция' },
    missions: [
      m('Deutsche Botschaft Ankara', 'Almaniya səfirliyi, Ankara', 'German Embassy Ankara', 'Посольство Германии в Анкаре'),
      m('Deutsches Generalkonsulat Istanbul', 'Almaniya baş konsulluğu, İstanbul', 'German Consulate General Istanbul', 'Генконсульство Германии в Стамбуле'),
      m('Deutsches Generalkonsulat Izmir', 'Almaniya baş konsulluğu, İzmir', 'German Consulate General Izmir', 'Генконсульство Германии в Измире'),
    ],
  },
  { code: 'UA', tz: 'Europe/Kyiv', country: { az: 'Ukrayna', de: 'Ukraine', en: 'Ukraine', ru: 'Украина' }, missions: [m('Deutsche Botschaft Kyiv', 'Almaniya səfirliyi, Kiyev', 'German Embassy Kyiv', 'Посольство Германии в Киеве')] },
  {
    code: 'RU', tz: 'Europe/Moscow',
    country: { az: 'Rusiya', de: 'Russland', en: 'Russia', ru: 'Россия' },
    missions: [
      m('Deutsche Botschaft Moskau', 'Almaniya səfirliyi, Moskva', 'German Embassy Moscow', 'Посольство Германии в Москве'),
      m('Deutsches Generalkonsulat St. Petersburg', 'Almaniya baş konsulluğu, Sankt-Peterburq', 'German Consulate General St. Petersburg', 'Генконсульство Германии в Санкт-Петербурге'),
    ],
  },
  {
    code: 'KZ', tz: 'Asia/Almaty',
    country: { az: 'Qazaxıstan', de: 'Kasachstan', en: 'Kazakhstan', ru: 'Казахстан' },
    missions: [
      m('Deutsche Botschaft Astana', 'Almaniya səfirliyi, Astana', 'German Embassy Astana', 'Посольство Германии в Астане'),
      m('Deutsches Generalkonsulat Almaty', 'Almaniya baş konsulluğu, Almatı', 'German Consulate General Almaty', 'Генконсульство Германии в Алматы'),
    ],
  },
  { code: 'UZ', tz: 'Asia/Tashkent', country: { az: 'Özbəkistan', de: 'Usbekistan', en: 'Uzbekistan', ru: 'Узбекистан' }, missions: [m('Deutsche Botschaft Taschkent', 'Almaniya səfirliyi, Daşkənd', 'German Embassy Tashkent', 'Посольство Германии в Ташкенте')] },
  { code: 'AM', tz: 'Asia/Yerevan', country: { az: 'Ermənistan', de: 'Armenien', en: 'Armenia', ru: 'Армения' }, missions: [m('Deutsche Botschaft Eriwan', 'Almaniya səfirliyi, İrəvan', 'German Embassy Yerevan', 'Посольство Германии в Ереване')] },
  { code: 'IR', tz: 'Asia/Tehran', country: { az: 'İran', de: 'Iran', en: 'Iran', ru: 'Иран' }, missions: [m('Deutsche Botschaft Teheran', 'Almaniya səfirliyi, Tehran', 'German Embassy Tehran', 'Посольство Германии в Тегеране')] },
];

export interface MissionOption {
  value: string;
  tz: string;
  label: string;
  country: string;
}

/** Groups for the combobox: `first` (country code, default AZ) comes first; entries filtered by the typed text. */
export const missionGroups = (lang: string, query: string, first = 'AZ'): { country: string; options: MissionOption[] }[] => {
  const k = (['az', 'de', 'en', 'ru'] as const).find((x) => x === lang) ?? 'az';
  const q = query.trim().toLocaleLowerCase();
  const ordered = [...GERMAN_MISSIONS].sort((a, b) => Number(b.code === first) - Number(a.code === first));
  return ordered
    .map((g) => ({
      country: g.country[k],
      options: g.missions
        .map((x) => ({ value: x[k], label: x[k], country: g.country[k], tz: g.tz }))
        .filter((o) => !q || o.label.toLocaleLowerCase().includes(q) || o.country.toLocaleLowerCase().includes(q)),
    }))
    .filter((g) => g.options.length);
};

/**
 * Cod 95 (Berufskraftfahrerqualifikation) in Lithuania: generic driver-training-centre places for the "Yer" combobox of
 * the Cod 95 appointment (free text allowed). All in Europe/Vilnius.
 */
const centre = (city: L): L => ({
  az: `${city.az} — sürücü tədris mərkəzi`,
  de: `${city.de} — Fahrschulzentrum`,
  en: `${city.en} — driver training centre`,
  ru: `${city.ru} — учебный центр водителей`,
});
export const CODE95_PLACES: MissionGroup[] = [
  {
    code: 'LT',
    tz: 'Europe/Vilnius',
    country: { az: 'Litva', de: 'Litauen', en: 'Lithuania', ru: 'Литва' },
    missions: [
      centre({ az: 'Kaunas', de: 'Kaunas', en: 'Kaunas', ru: 'Каунас' }),
      centre({ az: 'Vilnius', de: 'Vilnius', en: 'Vilnius', ru: 'Вильнюс' }),
      centre({ az: 'Klaipėda', de: 'Klaipėda', en: 'Klaipėda', ru: 'Клайпеда' }),
      centre({ az: 'Šiauliai', de: 'Šiauliai', en: 'Šiauliai', ru: 'Шяуляй' }),
    ],
  },
];

/** Combobox groups of the Cod 95 places (filtered by the typed text). */
export const code95PlaceGroups = (lang: string, query: string): { country: string; options: MissionOption[] }[] => {
  const k = (['az', 'de', 'en', 'ru'] as const).find((x) => x === lang) ?? 'az';
  const q = query.trim().toLocaleLowerCase();
  return CODE95_PLACES.map((g) => ({
    country: g.country[k],
    options: g.missions.map((x) => ({ value: x[k], label: x[k], country: g.country[k], tz: g.tz })).filter((o) => !q || o.label.toLocaleLowerCase().includes(q)),
  })).filter((g) => g.options.length);
};
