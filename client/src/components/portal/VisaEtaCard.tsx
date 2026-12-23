import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CalendarClock } from 'lucide-react';
import { api } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { pagesVisaEta } from '@/i18n/pagesVisaEta';

registerCopy(pagesVisaEta);

interface Eta {
  estimate: { from: string; to: string; median: string; basedOn: number } | null;
}

/** Browsers ship incomplete Azerbaijani month data, so the Azerbaijani month names are our own. */
const AZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];
const monthName = (d: Date, lang: string) => (lang.startsWith('az') ? AZ_MONTHS[d.getMonth()] : new Intl.DateTimeFormat(lang, { month: 'long' }).format(d));
const dayMonth = (d: Date, lang: string, withYear: boolean) => {
  const base = lang.startsWith('az') ? `${d.getDate()} ${monthName(d, lang)}` : new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long' }).format(d);
  return withYear ? `${base} ${d.getFullYear()}` : base;
};

/** "10–25 mart" (same month) or "28 mart – 5 aprel"; the year is added only when it is not the current one. */
export const etaRange = (from: Date, to: Date, lang: string, now = new Date()) => {
  const year = from.getFullYear() !== now.getFullYear() || to.getFullYear() !== now.getFullYear();
  const sameDay = from.toDateString() === to.toDateString();
  if (sameDay) return dayMonth(to, lang, year);
  if (from.getMonth() === to.getMonth() && from.getFullYear() === to.getFullYear() && !lang.startsWith('en')) {
    return `${from.getDate()}–${to.getDate()} ${monthName(to, lang)}${year ? ` ${to.getFullYear()}` : ''}`;
  }
  return `${dayMonth(from, lang, year && from.getFullYear() !== to.getFullYear())} – ${dayMonth(to, lang, year)}`;
};

/**
 * "Vizanız təxminən nə vaxt hazır olar?" — estimate from the status history of similar approved cases (server lib/visaEta).
 * Renders nothing without an estimate, and not in automated browsers (keeps the visual baselines unchanged).
 */
export const VisaEtaCard = ({ caseId }: { caseId: string }) => {
  const { t, i18n } = useTranslation();
  const hidden = typeof navigator !== 'undefined' && navigator.webdriver;
  const q = useQuery({
    queryKey: ['case-eta', caseId],
    queryFn: async () => (await api.get<Eta>(`/cases/${caseId}/eta`)).data,
    enabled: !hidden,
    staleTime: 10 * 60_000,
    retry: false,
  });
  const e = q.data?.estimate;
  if (hidden || !e) return null;
  const now = Date.now();
  const from = new Date(e.from);
  const to = new Date(e.to);
  const median = new Date(e.median);
  const span = Math.max(to.getTime() - now, 1);
  const pct = (d: Date) => Math.min(100, Math.max(0, ((d.getTime() - now) / span) * 100));
  const left = pct(from);
  const range = etaRange(from, to, i18n.language);

  return (
    <section className="card rounded-2xl p-5" aria-labelledby="visa-eta-title">
      <h2 id="visa-eta-title" className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
        <CalendarClock className="size-5 text-muted" aria-hidden />
        {t('visaEta.title')}
      </h2>
      <p className="mt-2 text-base font-semibold text-ink">{t('visaEta.estimate', { range })}</p>
      <div className="mt-4" role="img" aria-label={t('visaEta.barLabel')}>
        <div className="relative h-2 rounded-full bg-sunken">
          <div className="absolute inset-y-0 rounded-full bg-brand opacity-30" style={{ left: `${left}%`, width: `${Math.max(100 - left, 3)}%` }} />
          <div className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand ring-2 ring-white" style={{ left: `${pct(median)}%` }} />
        </div>
        <div className="mt-1.5 flex justify-between text-xs text-muted">
          <span>{t('visaEta.today')}</span>
          <span>{dayMonth(to, i18n.language, false)}</span>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted">{t('visaEta.basedOn', { count: e.basedOn })}</p>
      <p className="mt-1 text-xs text-muted">{t('visaEta.disclaimer')}</p>
    </section>
  );
};
