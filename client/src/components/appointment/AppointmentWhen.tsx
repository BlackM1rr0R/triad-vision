import { Clock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { fmtAppointment } from '@/lib/appointmentTz';

/**
 * Embassy appointment "12 dek 2026, 09:00 · 3 gün qalıb" with a small clock (staff "Növbəti görüş" card, case summary,
 * client appointment card). The countdown words are kept here for the six UI languages (short, no plural rules needed
 * beyond en/de/ru/uk).
 */
const DAY = 86_400_000;

type Lang = 'az' | 'de' | 'en' | 'ru' | 'tr' | 'uk';
const ru3 = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10;
  const m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
};
const WORDS: Record<Lang, { today: string; tomorrow: string; left: (n: number) => string; passed: string }> = {
  az: { today: 'bu gün', tomorrow: 'sabah', left: (n) => `${n} gün qalıb`, passed: 'keçib' },
  de: { today: 'heute', tomorrow: 'morgen', left: (n) => `noch ${n} ${n === 1 ? 'Tag' : 'Tage'}`, passed: 'vorbei' },
  en: { today: 'today', tomorrow: 'tomorrow', left: (n) => `${n} ${n === 1 ? 'day' : 'days'} left`, passed: 'passed' },
  ru: { today: 'сегодня', tomorrow: 'завтра', left: (n) => `осталось ${n} ${ru3(n, 'день', 'дня', 'дней')}`, passed: 'прошёл' },
  tr: { today: 'bugün', tomorrow: 'yarın', left: (n) => `${n} gün kaldı`, passed: 'geçti' },
  uk: { today: 'сьогодні', tomorrow: 'завтра', left: (n) => `залишилось ${n} ${ru3(n, 'день', 'дні', 'днів')}`, passed: 'минув' },
};

/** Pure: calendar days from `now` to `at` (local midnight to midnight; negative = past). */
export const daysUntil = (at: Date, now = new Date()) => {
  const a = new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((a - b) / DAY);
};

/** Pure: "3 gün qalıb" / "sabah" / "bu gün" / "keçib". */
export const countdownText = (at: Date, lang: string, now = new Date()) => {
  const w = WORDS[(lang.slice(0, 2) as Lang)] ?? WORDS.az;
  if (at.getTime() < now.getTime()) return w.passed;
  const d = daysUntil(at, now);
  return d <= 0 ? w.today : d === 1 ? w.tomorrow : w.left(d);
};

/** `tz` = the place's zone (Case.appointmentTz): the time is shown in it with its label ("16:00, Bakı vaxtı"); none = Baku. */
export const AppointmentWhen = ({ at, tz, className, now, countdownOnly }: { at: string | Date; tz?: string | null; className?: string; now?: Date; countdownOnly?: boolean }) => {
  const { i18n } = useTranslation();
  const d = new Date(at);
  const past = d.getTime() < (now ?? new Date()).getTime();
  return (
    <span className={clsx('inline-flex flex-wrap items-center gap-x-1.5', className)} data-testid="appointment-when">
      {!countdownOnly && (
        <>
          <time dateTime={d.toISOString()} className="font-semibold">
            {fmtAppointment(d, tz, i18n.language || 'az')}
          </time>
          <span aria-hidden>·</span>
        </>
      )}
      <span className={clsx('inline-flex items-center gap-1 text-xs', past ? 'text-muted' : 'text-accent-fg')}>
        <Clock className="size-3.5" aria-hidden /> {countdownText(d, i18n.language || 'az', now)}
      </span>
    </span>
  );
};

export default AppointmentWhen;
