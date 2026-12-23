import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, PlaneLanding } from 'lucide-react';
import { api } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { pagesSuccessTicker } from '@/i18n/pagesSuccessTicker';

registerCopy(pagesSuccessTicker);

interface FeedEvent {
  kind: 'VISA_APPROVED' | 'ARRIVED';
  profession: string | null;
  city: string | null;
  at: string;
}

const ROTATE_MS = 5000;
const HOUR = 3_600_000;

/** "2 hours ago" in the page language (Intl.RelativeTimeFormat), hours up to two days, then days. */
export const relativeTime = (iso: string, lang: string, now = Date.now()) => {
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  const hours = Math.max(0, Math.round((now - new Date(iso).getTime()) / HOUR));
  return hours < 48 ? rtf.format(-Math.max(hours, 1), 'hour') : rtf.format(-Math.round(hours / 24), 'day');
};

const useReducedMotion = () => {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
};

const Line = ({ e, lang }: { e: FeedEvent; lang: string }) => {
  const { t } = useTranslation();
  const Icon = e.kind === 'ARRIVED' ? PlaneLanding : BadgeCheck;
  const parts = [t(`successTicker.${e.kind}`), e.city ? t('successTicker.inCity', { city: e.city }) : '', e.profession ? t('successTicker.profession', { profession: e.profession }) : ''].filter(Boolean);
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <Icon className="size-4 shrink-0 text-success-fg" aria-hidden />
      <span className="min-w-0 truncate">{parts.join(' · ')}</span>
      <span className="shrink-0 text-xs text-muted">{relativeTime(e.at, lang)}</span>
    </span>
  );
};

/** The ticker itself (fetch + rotation). Auto-rotates every 5 s; with "reduce motion" the (up to 3) newest events are listed statically. No live region: a rotating text would be read out over and over. */
export default function SuccessTickerView() {
  const { t, i18n } = useTranslation();
  const reduced = useReducedMotion();
  const q = useQuery({
    queryKey: ['success-feed'],
    queryFn: async () => (await api.get<{ events: FeedEvent[] }>('/public/success-feed')).data.events,
    staleTime: 10 * 60_000,
    retry: false,
  });
  const events = q.data ?? [];
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduced || events.length < 2) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setI((n) => (n + 1) % events.length);
    }, ROTATE_MS);
    return () => window.clearInterval(id);
  }, [reduced, events.length]);

  if (!events.length) return null;
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'az';
  return (
    <section aria-label={t('successTicker.label')} className="container-x py-3">
      <div className="mx-auto flex max-w-3xl items-center gap-3 rounded-full border border-line bg-card px-4 py-2 text-sm text-ink shadow-sm">
        <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-muted">{t('successTicker.label')}</span>
        {reduced ? (
          <ul className="min-w-0 space-y-1">
            {events.slice(0, 3).map((e, n) => (
              <li key={n} className="min-w-0">
                <Line e={e} lang={lang} />
              </li>
            ))}
          </ul>
        ) : (
          <div key={i} className="min-w-0 flex-1 transition-opacity duration-500">
            <Line e={events[i % events.length]!} lang={lang} />
          </div>
        )}
      </div>
    </section>
  );
}
