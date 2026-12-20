import type { Locale } from '@prisma/client';
import { zonedToUtc } from '../ics.js';

/**
 * Time zone of an appointment (embassy / Cod 95 in Lithuania). Staff enter the wall time of the place ("16:00" at
 * the German embassy in Baku); it is stored as a UTC instant plus the place's IANA zone (Case.appointmentTz,
 * Code95Application.appointmentTz), and shown to everyone in that zone with a label ("16:00, Bakı vaxtı") — never
 * in the reader's browser zone. Pure (no database).
 */

export const DEFAULT_APPOINTMENT_TZ = 'Asia/Baku';
export const CODE95_TZ = 'Europe/Vilnius';

/** Zones of the places offered (client/src/lib/germanMissions.ts, Cod 95 places) with their names per language. */
export const APPOINTMENT_TZ: Record<string, { words: string[]; city: Record<Locale, string> }> = {
  'Asia/Baku': { words: ['baku', 'bakı', 'баку', 'bakü'], city: { az: 'Bakı', de: 'Baku', en: 'Baku', ru: 'Баку' } },
  'Asia/Tbilisi': { words: ['tiflis', 'tbilisi', 'тбилиси'], city: { az: 'Tiflis', de: 'Tiflis', en: 'Tbilisi', ru: 'Тбилиси' } },
  'Europe/Istanbul': { words: ['ankara', 'istanbul', 'i̇stanbul', 'izmir', 'i̇zmir', 'анкар', 'стамбул', 'измир'], city: { az: 'Türkiyə', de: 'Türkei', en: 'Türkiye', ru: 'Турция' } },
  'Europe/Kyiv': { words: ['kyiv', 'kiyev', 'kiew', 'kyjiw', 'киев', 'київ'], city: { az: 'Kiyev', de: 'Kyjiw', en: 'Kyiv', ru: 'Киев' } },
  'Europe/Moscow': { words: ['moskva', 'moskau', 'moscow', 'москв', 'petersburg', 'peterburq', 'петербург'], city: { az: 'Moskva', de: 'Moskau', en: 'Moscow', ru: 'Москва' } },
  'Asia/Almaty': { words: ['astana', 'almaty', 'almatı', 'астан', 'алмат'], city: { az: 'Qazaxıstan', de: 'Kasachstan', en: 'Kazakhstan', ru: 'Казахстан' } },
  'Asia/Tashkent': { words: ['taschkent', 'tashkent', 'daşkənd', 'ташкент'], city: { az: 'Daşkənd', de: 'Taschkent', en: 'Tashkent', ru: 'Ташкент' } },
  'Asia/Yerevan': { words: ['eriwan', 'yerevan', 'rəvan', 'ереван'], city: { az: 'İrəvan', de: 'Eriwan', en: 'Yerevan', ru: 'Ереван' } },
  'Asia/Tehran': { words: ['teheran', 'tehran', 'тегеран'], city: { az: 'Tehran', de: 'Teheran', en: 'Tehran', ru: 'Тегеран' } },
  // International candidates (lib/countries): German missions in Pakistan, India, Nigeria, Bangladesh, Egypt, the Philippines, Kenya.
  'Asia/Karachi': { words: ['islamabad', 'slamabad', 'karachi', 'karaçi', 'исламабад', 'карачи', 'pakistan', 'пакистан'], city: { az: 'Pakistan', de: 'Pakistan', en: 'Pakistan', ru: 'Пакистан' } },
  'Asia/Kolkata': { words: ['delhi', 'dehli', 'mumbai', 'chennai', 'çennai', 'kolkata', 'kalkutta', 'bengaluru', 'benqaluru', 'bangalore', 'дели', 'мумба', 'ченна', 'калькутт', 'бангалор', 'бенгалуру', 'hindistan', 'indien', 'india', 'индия'], city: { az: 'Hindistan', de: 'Indien', en: 'India', ru: 'Индия' } },
  'Africa/Lagos': { words: ['abuja', 'abuca', 'lagos', 'laqos', 'абудж', 'лагос', 'nigeria', 'nigeriya', 'нигери'], city: { az: 'Nigeriya', de: 'Nigeria', en: 'Nigeria', ru: 'Нигерия' } },
  'Asia/Dhaka': { words: ['dhaka', 'dakka', 'dəkkə', 'дакк', 'bangladesh', 'banqladeş', 'бангладеш'], city: { az: 'Dəkkə', de: 'Dhaka', en: 'Dhaka', ru: 'Дакка' } },
  'Africa/Cairo': { words: ['kairo', 'cairo', 'qahirə', 'каир', 'egypt', 'ägypten', 'misir', 'египет'], city: { az: 'Qahirə', de: 'Kairo', en: 'Cairo', ru: 'Каир' } },
  'Asia/Manila': { words: ['manila', 'манил', 'philippin', 'filippin', 'филиппин'], city: { az: 'Manila', de: 'Manila', en: 'Manila', ru: 'Манила' } },
  'Africa/Nairobi': { words: ['nairobi', 'nayrobi', 'найроби', 'kenya', 'kenia', 'keniya', 'кения'], city: { az: 'Nayrobi', de: 'Nairobi', en: 'Nairobi', ru: 'Найроби' } },
  'Europe/Vilnius': {
    words: ['vilnius', 'kaunas', 'klaipėda', 'klaipeda', 'šiauliai', 'siauliai', 'panevėžys', 'litva', 'litauen', 'lithuania', 'литв', 'вильнюс', 'каунас'],
    city: { az: 'Litva', de: 'Litauen', en: 'Lithuania', ru: 'Литва' },
  },
};

export const isAppointmentTz = (tz: unknown): tz is string => typeof tz === 'string' && Object.prototype.hasOwnProperty.call(APPOINTMENT_TZ, tz);

/** Zone of a place text (mission names in any language, city names); free text without a match → Asia/Baku. */
export const tzForPlace = (place: string | null | undefined, fallback = DEFAULT_APPOINTMENT_TZ): string => {
  const p = (place ?? '').toLocaleLowerCase();
  if (p) for (const [tz, v] of Object.entries(APPOINTMENT_TZ)) if (v.words.some((w) => p.includes(w))) return tz;
  return fallback;
};

/** Stored zone or the default (old appointments have none: Asia/Baku). */
export const apptTz = (tz: string | null | undefined, fallback = DEFAULT_APPOINTMENT_TZ) => (isAppointmentTz(tz) ? tz : fallback);

const WALL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/;

/**
 * The appointment instant from the form: a wall time "YYYY-MM-DDTHH:mm" (no zone) is read in `tz`; an ISO string
 * with "Z" / an offset (older clients) stays as it is. null = not a date.
 */
export const appointmentInstant = (at: string, tz: string): Date | null => {
  const m = WALL.exec(at.trim());
  if (m) {
    const [y, mo, d, h, mi] = [+m[1], +m[2], +m[3], +m[4], +m[5]];
    // No roll-over: "2026-02-30T25:00" is not a date.
    const probe = new Date(Date.UTC(y, mo - 1, d, h, mi));
    if (h > 23 || mi > 59 || probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) return null;
    return zonedToUtc(y, mo, d, h, mi, tz);
  }
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** "Bakı vaxtı" / "Ortszeit Baku" / "Baku time" / "время Баку". */
export const tzLabel = (tz: string, locale: Locale) => {
  const city = APPOINTMENT_TZ[apptTz(tz)].city[locale] ?? APPOINTMENT_TZ[apptTz(tz)].city.az;
  return { az: `${city} vaxtı`, de: `Ortszeit ${city}`, en: `${city} time`, ru: `время ${city}` }[locale] ?? `${city} vaxtı`;
};

const INTL: Record<Locale, string> = { az: 'az-Latn-AZ', de: 'de-DE', en: 'en-GB', ru: 'ru-RU' };

/** Notifications / e-mails / SMS: "Bazar ertəsi, 21 dekabr 2026, 16:00 (Bakı vaxtı)". */
export const formatAppointment = (d: Date, tz: string | null | undefined, locale: Locale) => {
  const zone = apptTz(tz);
  return `${new Intl.DateTimeFormat(INTL[locale] ?? INTL.az, { dateStyle: 'full', timeStyle: 'short', timeZone: zone }).format(d)} (${tzLabel(zone, locale)})`;
};

/** Zod refinement for the form field: a wall time or an ISO instant (the zone does not change whether it is a date). */
export const isAppointmentAt = (at: string) => appointmentInstant(at, DEFAULT_APPOINTMENT_TZ) !== null;
