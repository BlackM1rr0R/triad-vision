/**
 * Pure date rules of the automatic greetings (lib/greetings). "Today" is the calendar day in Baku. Date-only fields
 * (birth date, work start) are stored as midnight UTC, so their UTC calendar day is used; timestamps (the visa
 * approval = case closedAt) are converted to the Baku day.
 */
export type GreetingKind = 'birthday' | 'visa' | 'work';
export interface Day {
  y: number;
  m: number;
  d: number;
}

const BAKU = 'Asia/Baku';

export const bakuDay = (at: Date): Day => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: BAKU, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(at);
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: n('year'), m: n('month'), d: n('day') };
};
export const bakuHour = (at: Date) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: BAKU, hour: '2-digit', hourCycle: 'h23' }).format(at));
export const utcDay = (at: Date): Day => ({ y: at.getUTCFullYear(), m: at.getUTCMonth() + 1, d: at.getUTCDate() });

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
/** 29 February is celebrated on 28 February in other years. */
const sameMonthDay = (event: Day, today: Day) => {
  if (event.m === 2 && event.d === 29 && !isLeap(today.y)) return today.m === 2 && today.d === 28;
  return event.m === today.m && event.d === today.d;
};

/** Age reached today when it is the birthday, else null (no greeting for nonsense dates or under 16). */
export const birthdayAge = (birthDate: Date | null | undefined, now: Date): number | null => {
  if (!birthDate || Number.isNaN(birthDate.getTime())) return null;
  const b = utcDay(birthDate);
  const today = bakuDay(now);
  if (!sameMonthDay(b, today)) return null;
  const age = today.y - b.y;
  return age >= 16 && age <= 100 ? age : null;
};

/** Full years since the visa approval when today is its anniversary (1, 2, …), else null. */
export const visaAnniversaryYears = (approvedAt: Date | null | undefined, now: Date): number | null => {
  if (!approvedAt || Number.isNaN(approvedAt.getTime())) return null;
  const a = bakuDay(approvedAt);
  const today = bakuDay(now);
  if (!sameMonthDay(a, today)) return null;
  const years = today.y - a.y;
  return years >= 1 && years <= 30 ? years : null;
};

/** True on the first work day itself (only that day; a missed day is not sent later). */
export const isFirstWorkDay = (startDate: Date | null | undefined, now: Date): boolean => {
  if (!startDate || Number.isNaN(startDate.getTime())) return false;
  const s = utcDay(startDate);
  const today = bakuDay(now);
  return s.y === today.y && s.m === today.m && s.d === today.d;
};

/** ReminderLog key: one greeting of a kind per subject (client / case) and year. */
export const greetingKey = (kind: GreetingKind, subjectId: string, year: number) => `greeting:${kind}:${subjectId}:${year}`;

/** Greetings go out from 09:00 Baku time (the job runs hourly; the key keeps it to once a day). */
export const GREETING_HOUR = 9;
export const greetingWindowOpen = (now: Date) => bakuHour(now) >= GREETING_HOUR;
