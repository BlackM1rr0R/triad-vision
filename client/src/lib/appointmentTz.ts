/**
 * Time zone of an appointment (embassy / Cod 95 in Lithuania): staff enter the wall time of the place, the server
 * stores the instant + the place's IANA zone (server: lib/caseAppointment/tz.ts). Every display shows the time in that
 * zone with a label ("16:00, Bakı vaxtı") — never in the reader's browser zone. Old appointments have no zone: Baku.
 * Pure (no React): unit-tested in appointmentTz.test.ts.
 */

export const DEFAULT_APPOINTMENT_TZ = 'Asia/Baku';
export const CODE95_TZ = 'Europe/Vilnius';

type Lang = 'az' | 'de' | 'en' | 'ru' | 'tr' | 'uk';

const CITY: Record<string, Record<Lang, string>> = {
  'Asia/Baku': { az: 'Bakı', de: 'Baku', en: 'Baku', ru: 'Баку', tr: 'Bakü', uk: 'Баку' },
  'Asia/Tbilisi': { az: 'Tiflis', de: 'Tiflis', en: 'Tbilisi', ru: 'Тбилиси', tr: 'Tiflis', uk: 'Тбілісі' },
  'Europe/Istanbul': { az: 'Türkiyə', de: 'Türkei', en: 'Türkiye', ru: 'Турция', tr: 'Türkiye', uk: 'Туреччина' },
  'Europe/Kyiv': { az: 'Kiyev', de: 'Kyjiw', en: 'Kyiv', ru: 'Киев', tr: 'Kiev', uk: 'Київ' },
  'Europe/Moscow': { az: 'Moskva', de: 'Moskau', en: 'Moscow', ru: 'Москва', tr: 'Moskova', uk: 'Москва' },
  'Asia/Almaty': { az: 'Qazaxıstan', de: 'Kasachstan', en: 'Kazakhstan', ru: 'Казахстан', tr: 'Kazakistan', uk: 'Казахстан' },
  'Asia/Tashkent': { az: 'Daşkənd', de: 'Taschkent', en: 'Tashkent', ru: 'Ташкент', tr: 'Taşkent', uk: 'Ташкент' },
  'Asia/Yerevan': { az: 'İrəvan', de: 'Eriwan', en: 'Yerevan', ru: 'Ереван', tr: 'Erivan', uk: 'Єреван' },
  'Asia/Tehran': { az: 'Tehran', de: 'Teheran', en: 'Tehran', ru: 'Тегеран', tr: 'Tahran', uk: 'Тегеран' },
  'Europe/Vilnius': { az: 'Litva', de: 'Litauen', en: 'Lithuania', ru: 'Литва', tr: 'Litvanya', uk: 'Литва' },
};

const WORDS: Record<string, string[]> = {
  'Asia/Baku': ['baku', 'bakı', 'баку', 'bakü'],
  'Asia/Tbilisi': ['tiflis', 'tbilisi', 'тбилиси', 'тбілісі'],
  'Europe/Istanbul': ['ankara', 'istanbul', 'i̇stanbul', 'izmir', 'i̇zmir', 'анкар', 'стамбул', 'измир'],
  'Europe/Kyiv': ['kyiv', 'kiyev', 'kiew', 'kyjiw', 'киев', 'київ'],
  'Europe/Moscow': ['moskva', 'moskau', 'moscow', 'москв', 'petersburg', 'peterburq', 'петербург'],
  'Asia/Almaty': ['astana', 'almaty', 'almatı', 'астан', 'алмат'],
  'Asia/Tashkent': ['taschkent', 'tashkent', 'daşkənd', 'ташкент'],
  'Asia/Yerevan': ['eriwan', 'yerevan', 'rəvan', 'ереван'],
  'Asia/Tehran': ['teheran', 'tehran', 'тегеран'],
  'Europe/Vilnius': ['vilnius', 'kaunas', 'klaipėda', 'klaipeda', 'šiauliai', 'siauliai', 'panevėžys', 'litva', 'litauen', 'lithuania', 'литв', 'вильнюс', 'каунас'],
};

export const isAppointmentTz = (tz: unknown): tz is string => typeof tz === 'string' && Object.prototype.hasOwnProperty.call(CITY, tz);

/** Stored zone or the default (old appointments: Asia/Baku). */
export const apptTz = (tz: string | null | undefined, fallback = DEFAULT_APPOINTMENT_TZ) => (isAppointmentTz(tz) ? tz : fallback);

/** Zone of a free-text place (mission names in any language, city names); no match → `fallback` (Asia/Baku). */
export const tzForPlace = (place: string | null | undefined, fallback = DEFAULT_APPOINTMENT_TZ): string => {
  const p = (place ?? '').toLocaleLowerCase();
  if (p) for (const [tz, words] of Object.entries(WORDS)) if (words.some((w) => p.includes(w))) return tz;
  return fallback;
};

const langOf = (lang: string): Lang => {
  const l = lang.slice(0, 2);
  return (['az', 'de', 'en', 'ru', 'tr', 'uk'] as const).find((x) => x === l) ?? 'az';
};

/** "Bakı vaxtı" / "Ortszeit Baku" / "Baku time" / "время Баку" / "Bakü saati" / "час Баку". */
export const tzLabel = (tz: string | null | undefined, lang: string) => {
  const l = langOf(lang);
  const city = CITY[apptTz(tz)][l];
  return { az: `${city} vaxtı`, de: `Ortszeit ${city}`, en: `${city} time`, ru: `время ${city}`, tr: `${city} saati`, uk: `час ${city}` }[l];
};

const INTL: Record<Lang, string> = { az: 'az-Latn-AZ', de: 'de-DE', en: 'en-GB', ru: 'ru-RU', tr: 'tr-TR', uk: 'uk-UA' };
const AZ_MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avq', 'sen', 'okt', 'noy', 'dek'];
const pad = (n: number) => String(n).padStart(2, '0');

/** Wall-clock parts of `at` in `tz`. */
export const wallParts = (at: Date | string, tz: string | null | undefined) => {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: apptTz(tz), hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(at));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { y: get('year'), m: get('month'), d: get('day'), h: get('hour') % 24, mi: get('minute') };
};

/** Value for the form inputs: "YYYY-MM-DDTHH:mm" as the wall time at the place ('' without a date). */
export const wallInput = (at: Date | string | null | undefined, tz: string | null | undefined) => {
  if (!at) return '';
  const p = wallParts(at, tz);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}`;
};

/** "21 dek 2026, 16:00, Bakı vaxtı" (`label` false: without the zone label). */
export const fmtAppointment = (at: Date | string, tz: string | null | undefined, lang: string, opts: { label?: boolean; full?: boolean } = {}) => {
  const zone = apptTz(tz);
  const l = langOf(lang);
  let text: string;
  if (l === 'az' && !opts.full) {
    const p = wallParts(at, zone);
    text = `${pad(p.d)} ${AZ_MONTHS[p.m - 1]} ${p.y}, ${pad(p.h)}:${pad(p.mi)}`;
  } else {
    text = new Intl.DateTimeFormat(INTL[l], opts.full ? { dateStyle: 'full', timeStyle: 'short', timeZone: zone } : { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: zone }).format(new Date(at));
  }
  return opts.label === false ? text : `${text}, ${tzLabel(zone, l)}`;
};
