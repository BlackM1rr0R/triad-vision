import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { BookOpen, Check, Clock, Cloud, ExternalLink, Landmark, MapPin, PlaneTakeoff, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { useLearningProgress } from '@/lib/learningProgress';
import { GUIDE_STEPS, guideProgress, mapsSearch, resolveCityGuide, stepItemId } from '@/lib/lifeGuide';
import { useAuth } from '@/lib/auth';
import { registerCopy } from '@/i18n';
import { pagesFirstWeeks } from '@/i18n/pagesFirstWeeks';
import { BAKU_TZ, BERLIN_TZ, zoneDifferenceMinutes } from '@/components/world/twinTime';
import { RingGauge } from '@/components/charts';
import { useCountdowns, WEATHER_ICON } from './CountdownCards';
import { pagesClientPlus } from '@/i18n/pagesClientPlus';

registerCopy(pagesFirstWeeks);
registerCopy(pagesClientPlus); // weather icon names (cplus.countdown.icon.*)

const legacyKey = (userId: string) => `tv_first30:${userId}`;
/** Ticks of the earlier browser-only version (moved to the server once). */
const readLegacy = (userId: string): string[] => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(legacyKey(userId)) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

/**
 * "Almaniyada həyat kitabçası" / first 30 days: the first errands in month order with a short how-to, the official page
 * (the city's own portal for the Anmeldung in the big cities, lib/lifeGuide) and a Google Maps search in the client's
 * destination city. Ticks are saved on the server (area "lifeguide"); while staff view the cabinet as the client
 * (read-only impersonation) nothing is written. `full`: the /account/life-guide page (weeks, all steps open on demand);
 * `locked`: before the visa decision the steps can be read but not ticked.
 */
export const First30DaysCard = ({ className, full = false, locked = false }: { className?: string; full?: boolean; locked?: boolean }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const city = useCountdowns().data?.city ?? null;
  const guide = useMemo(() => resolveCityGuide(city), [city]);
  const progress = useLearningProgress('lifeguide');
  const readOnly = progress.readOnly || locked;
  const [open, setOpen] = useState<string | null>(null);
  const done = useMemo(() => new Set([...progress.items.keys()]), [progress.items]);

  // One-time move of the old browser ticks to the server.
  const { complete, isLoading } = progress;
  useEffect(() => {
    if (!userId || isLoading || progress.readOnly) return;
    const legacy = readLegacy(userId);
    if (!legacy.length) return;
    try {
      localStorage.removeItem(legacyKey(userId));
    } catch {
      /* storage blocked */
    }
    legacy.filter((k) => GUIDE_STEPS.some((s) => s.key === k)).forEach((k) => void complete(stepItemId(k)).catch(() => undefined));
  }, [userId, isLoading, progress.readOnly, complete]);

  const toggle = (key: string) => {
    if (readOnly) return;
    const id = stepItemId(key);
    (done.has(id) ? progress.undo(id) : progress.complete(id)).catch(() => toast.error(t('fw.first30.saveError')));
  };

  const stats = guideProgress(done);
  const weeks = full ? ([1, 2, 3, 4] as const) : ([null] as const);
  return (
    <section className={clsx('card p-5 sm:p-6', className)} aria-labelledby="first30-title" data-tour="portal-first30">
      <div className="flex items-start gap-4">
        <RingGauge value={stats.done} max={stats.total} size={64} stroke={7} label={t('fw.first30.title')} center={`${stats.done}/${stats.total}`} />
        <div className="min-w-0">
          <h2 id="first30-title" className="type-card-title">
            {t('fw.first30.title')}
          </h2>
          <p className="mt-1 text-sm text-muted">{guide.city ? t('fw.first30.cityKnown', { city: guide.city }) : full ? t('fw.first30.cityUnknown') : t('fw.first30.sub')}</p>
          <p className="mt-1 text-xs font-semibold text-muted">{t('fw.first30.progress', { done: stats.done, total: stats.total })}</p>
          {stats.next && !readOnly && (
            <p className="mt-1 text-xs text-ink/85">
              {t('fw.first30.next')}: <span className="font-semibold">{t(`fw.first30.items.${stats.next}.title`)}</span>
            </p>
          )}
        </div>
      </div>
      {weeks.map((week) => {
        const steps = guide.steps.filter((s) => week === null || s.week === week);
        return (
          <div key={week ?? 'all'} className="mt-4">
            {week !== null && <h3 className="mb-2 text-xs font-bold tracking-wide text-muted uppercase">{t('fw.first30.week', { n: week })}</h3>}
            <ul className="divide-y divide-line rounded-2xl border border-line">
              {steps.map((s) => {
                const isDone = done.has(stepItemId(s.key));
                const expanded = open === s.key;
                return (
                  <li key={s.key} className="px-3 py-2.5">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isDone}
                        aria-label={t(`fw.first30.items.${s.key}.title`)}
                        disabled={readOnly || progress.busy}
                        onClick={() => toggle(s.key)}
                        className={clsx(
                          'grid size-7 shrink-0 place-items-center rounded-lg border-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed',
                          isDone ? 'border-success bg-success text-white' : 'border-line-strong bg-card',
                        )}
                      >
                        {isDone && <Check className="size-4" aria-hidden />}
                      </button>
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => setOpen(expanded ? null : s.key)}
                        className={clsx('min-h-10 min-w-0 flex-1 text-left text-sm font-semibold outline-none focus-visible:underline', isDone ? 'text-muted line-through' : 'text-ink')}
                      >
                        {t(`fw.first30.items.${s.key}.title`)}
                      </button>
                    </div>
                    {expanded && (
                      <div className="mt-2 space-y-1 pl-10">
                        <p className="text-sm leading-relaxed text-ink/85">{t(`fw.first30.items.${s.key}.how`)}</p>
                        {s.transport && <p className="text-xs text-muted">{t('fw.first30.transport', { name: s.transport })}</p>}
                        <div className="flex flex-wrap gap-x-4">
                          {s.officialUrl && (
                            <a href={s.officialUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-link hover:underline">
                              <Landmark className="size-4" aria-hidden /> {t('fw.first30.official')} <ExternalLink className="size-3.5" aria-hidden />
                            </a>
                          )}
                          <a href={s.mapUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-link hover:underline">
                            <MapPin className="size-4" aria-hidden /> {guide.city ? t('fw.first30.mapIn', { city: guide.city }) : t('fw.first30.map')} <ExternalLink className="size-3.5" aria-hidden />
                          </a>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      <p className="mt-3 text-xs text-muted">{progress.readOnly ? t('fw.first30.readOnly') : t('fw.first30.note')}</p>
      {!full && (
        <Link to="/account/life-guide" className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-link hover:underline">
          <BookOpen className="size-4" aria-hidden /> {t('fw.first30.openGuide')}
        </Link>
      )}
    </section>
  );
};

interface CityProfile {
  city: string;
  lat: number;
  lng: number;
  weather: { temp: number | null; icon: keyof typeof WEATHER_ICON; isDay: boolean } | null;
  flight: { km: number; minutes: number };
}

/** "My Germany": weather now, time difference to Baku, approximate flight time and a community / restaurant map search. */
export const MyGermanyCard = ({ className }: { className?: string }) => {
  const { t, i18n } = useTranslation();
  const city = useCountdowns().data?.city ?? null;
  const q = useQuery({
    queryKey: ['city-profile', city],
    queryFn: async () => (await api.get<{ profile: CityProfile | null }>('/life/city-profile', { params: { city } })).data.profile,
    enabled: !!city,
    staleTime: 30 * 60_000,
    retry: false,
  });
  const diffH = useMemo(() => zoneDifferenceMinutes(new Date(), BAKU_TZ, BERLIN_TZ) / 60, []);
  if (!city) return null;
  const p = q.data ?? null;
  const name = p?.city ?? city;
  const hm = (minutes: number) => t('fw.myde.hm', { h: Math.floor(minutes / 60), m: minutes % 60 });
  const WIcon = p?.weather ? (WEATHER_ICON[p.weather.icon] ?? Cloud) : Cloud;
  const km = p ? new Intl.NumberFormat(i18n.resolvedLanguage ?? 'az').format(p.flight.km) : '';
  return (
    <section className={clsx('card p-5 sm:p-6', className)} aria-labelledby="myde-title">
      <h2 id="myde-title" className="type-card-title flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl chip-sky">
          <MapPin className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 truncate">{t('fw.myde.title', { city: name })}</span>
      </h2>
      <p className="mt-1 text-sm text-muted">{t('fw.myde.sub')}</p>
      <dl className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-sunken p-3">
          <dt className="flex items-center gap-1.5 text-xs font-semibold text-muted">
            <WIcon className="size-4" aria-hidden /> {t('fw.myde.weather')}
          </dt>
          <dd className="mt-1 font-display text-xl font-semibold text-ink tabular-nums">
            {p?.weather?.temp != null ? `${p.weather.temp}°C` : q.isPending ? '…' : '–'}
          </dd>
          {p && !p.weather && <dd className="text-xs text-muted">{t('fw.myde.weatherNone')}</dd>}
        </div>
        <div className="rounded-xl bg-sunken p-3">
          <dt className="flex items-center gap-1.5 text-xs font-semibold text-muted">
            <Clock className="size-4" aria-hidden /> {t('fw.myde.time')}
          </dt>
          <dd className="mt-1 text-sm font-semibold text-ink">{diffH > 0 ? t('fw.myde.timeValue', { h: diffH }) : t('fw.myde.timeSame')}</dd>
        </div>
        <div className="rounded-xl bg-sunken p-3">
          <dt className="flex items-center gap-1.5 text-xs font-semibold text-muted">
            <PlaneTakeoff className="size-4" aria-hidden /> {t('fw.myde.flight')}
          </dt>
          <dd className="mt-1 text-sm font-semibold text-ink">{p ? t('fw.myde.flightValue', { time: hm(p.flight.minutes) }) : q.isPending ? '…' : '–'}</dd>
        </div>
      </dl>
      {p && <p className="mt-2 text-xs text-muted">{t('fw.myde.flightNote', { km })}</p>}
      <a
        href={mapsSearch(`Azerbaijani restaurant ${name}`)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-link hover:underline"
      >
        <Users className="size-4" aria-hidden /> {t('fw.myde.community')} <ExternalLink className="size-3.5" aria-hidden />
        <span className="sr-only"> ({t('fw.myde.communityHint')})</span>
      </a>
    </section>
  );
};
