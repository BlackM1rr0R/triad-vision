import { useEffect, useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { ArrowDown, ArrowUp, ArrowUpDown, Briefcase, Calculator, MapPin, TrendingUp } from 'lucide-react';
import { PageHero } from '@/components/layout/PageHero';
import { Germany } from '@/components/illustrations';
import { cityCoords, makeProjection } from '@/components/about/geo';
import { GERMAN_STATES } from '@/components/growth/germanyStates';
import { api } from '@/lib/api';
import { PROFESSION_HUBS, type ProfessionHubSlug } from '@/lib/professionHubs';
import { registerCopy } from '@/i18n';
import { pagesCitySavings } from '@/i18n/pagesCitySavings';
import { pagesProfessionHubs } from '@/i18n/pagesProfessionHubs';
import { usePageTitle } from '@/lib/usePageTitle';

registerCopy(pagesCitySavings);
registerCopy(pagesProfessionHubs);

/*
 * /city-savings — "Hansı alman şəhərində nə qədər qənaət edərəm?": the first-month budget's monthly maths for every
 * city at once (GET /api/budget/compare, server lib/budget/compare.ts), on an SVG map of Germany (no map API) and in
 * a sortable table, in EUR or AZN (CBAR rate). Estimates only.
 */

type Household = 'single' | 'couple' | 'family';
type Housing = 'wg' | 'flat' | 'company';
type Range = [number, number];
interface Row {
  slug: string;
  name: string;
  state: string | null;
  sizeClass: string;
  income: number;
  net: number;
  costs: Range;
  rent: Range;
  savings: Range;
  savingsMid: number;
  savingsRate: number;
}
interface Compare {
  rows: Row[];
  spread: { best: string; worst: string; month: number; year: number } | null;
  rate: { rate: number; date: string } | null;
}
type SortKey = 'name' | 'rent' | 'costs' | 'net' | 'savings' | 'rate';

const proj = makeProjection({ w: 5.7, e: 15.2, s: 47.15, n: 55.15 }, 460, 18);
const mid = (r: Range) => (r[0] + r[1]) / 2;
const salaryMid = (slug: ProfessionHubSlug) => {
  const s = PROFESSION_HUBS.find((h) => h.slug === slug)?.salary;
  return s ? Math.round((s[0] + s[1]) / 2 / 50) * 50 : 2800;
};
const SORT_VALUE: Record<SortKey, (r: Row) => number | string> = {
  name: (r) => r.name,
  rent: (r) => mid(r.rent),
  costs: (r) => mid(r.costs),
  net: (r) => r.income,
  savings: (r) => r.savingsMid,
  rate: (r) => r.savingsRate,
};

/** Debounced copy of a value (typing a salary does not fire a request per key). */
const useDebounced = <T,>(value: T, ms = 350) => {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return v;
};

export default function CitySavings() {
  const { t, i18n } = useTranslation();
  const id = useId();
  const c = (k: string, o?: Record<string, unknown>) => String(t(`citySavings.${k}`, o));
  usePageTitle(c('title'));

  const [profession, setProfession] = useState<ProfessionHubSlug | ''>('warehouse');
  const [gross, setGross] = useState(() => salaryMid('warehouse'));
  const [household, setHousehold] = useState<Household>('single');
  const [housing, setHousing] = useState<Housing>('wg');
  const [currency, setCurrency] = useState<'EUR' | 'AZN'>('EUR');
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'savings', dir: 'desc' });
  const [selected, setSelected] = useState<string | null>(null);
  const q = useDebounced({ gross, household, housing });

  const query = useQuery({
    queryKey: ['city-savings', q],
    queryFn: async () =>
      (await api.get<Compare>('/budget/compare', { params: { gross: q.gross || 0, household: q.household, housing: q.housing, children: q.household === 'family' ? 1 : 0 } })).data,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
  });
  const data = query.data;
  const rate = data?.rate?.rate ?? null;
  const azn = currency === 'AZN' && !!rate;
  const lng = i18n.resolvedLanguage ?? 'az';
  const nf = useMemo(() => new Intl.NumberFormat(lng === 'az' ? 'ru-RU' : lng, { maximumFractionDigits: 0 }), [lng]);
  const money = (eur: number) => (azn ? `${nf.format(Math.round(eur * rate!))} ₼` : `${nf.format(Math.round(eur))} €`);
  const range = (r: Range) => (Math.round(r[0]) === Math.round(r[1]) ? money(r[0]) : `${money(r[0])} – ${money(r[1])}`);

  const rows = useMemo(() => {
    const list = [...(data?.rows ?? [])];
    const val = SORT_VALUE[sort.key];
    list.sort((a, b) => {
      const x = val(a);
      const y = val(b);
      const d = typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number);
      return sort.dir === 'asc' ? d : -d;
    });
    return list;
  }, [data, sort]);
  const byName = new Map((data?.rows ?? []).map((r) => [r.slug, r]));
  const best = data?.rows[0];
  const spread = data?.spread;
  const deficit = (data?.rows ?? []).some((r) => r.savings[0] < 0);
  const max = Math.max(1, ...(data?.rows ?? []).map((r) => r.savingsMid));
  const net = data?.rows[0]?.net;

  const dots = (data?.rows ?? [])
    .map((r) => {
      const ll = cityCoords(r.name) ?? cityCoords(r.name.split(' ')[0]);
      return ll ? { r, xy: proj.project(ll) } : null;
    })
    .filter((x): x is { r: Row; xy: [number, number] } => !!x);

  const choose = (slug: string) => {
    setSelected((s) => (s === slug ? null : slug));
    requestAnimationFrame(() => document.getElementById(`${id}-row-${slug}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  };
  const head = (key: SortKey, label: string, align: 'left' | 'right' = 'right') => {
    const on = sort.key === key;
    const Icon = !on ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
    return (
      <th scope="col" aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={clsx('px-3 py-2.5 font-semibold whitespace-nowrap', align === 'right' ? 'text-right' : 'text-left')}>
        <button
          type="button"
          className="inline-flex min-h-9 items-center gap-1 rounded-md hover:text-link"
          onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 'asc' ? 'desc' : 'asc') : key === 'name' ? 'asc' : 'desc' }))}
          aria-label={c('table.sortBy', { column: label })}
        >
          {label} <Icon className="size-3.5 text-muted" aria-hidden />
        </button>
      </th>
    );
  };
  const chip = (active: boolean) => clsx('inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold transition-colors', active ? 'border-primary bg-primary text-primary-contrast' : 'border-line bg-card text-ink hover:border-line-strong');

  return (
    <>
      <PageHero title={c('title')} subtitle={c('subtitle')} illustration={<Germany />} crumb={{ to: '/tools', label: t('siteNav.tools') }} />

      <section className="section-sm">
        <div className="container-x">
          <form className="card grid gap-5 rounded-3xl p-5 sm:p-7 lg:grid-cols-[1.1fr_1fr_1fr]" aria-label={c('form.label')} onSubmit={(e) => e.preventDefault()}>
            <div className="space-y-4">
              <div>
                <label htmlFor={`${id}-prof`} className="label">
                  {c('form.profession')}
                </label>
                <select
                  id={`${id}-prof`}
                  className="input"
                  value={profession}
                  onChange={(e) => {
                    const v = e.target.value as ProfessionHubSlug | '';
                    setProfession(v);
                    if (v) setGross(salaryMid(v));
                  }}
                >
                  {PROFESSION_HUBS.map((h) => (
                    <option key={h.slug} value={h.slug}>
                      {t(`profHub.hubs.${h.slug}.chip`)}
                    </option>
                  ))}
                  <option value="">{c('form.professionAny')}</option>
                </select>
              </div>
              <div>
                <label htmlFor={`${id}-gross`} className="label">
                  {c('form.gross')}
                </label>
                <input
                  id={`${id}-gross`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={30000}
                  step={50}
                  className="input"
                  value={gross || ''}
                  onChange={(e) => {
                    setGross(Math.max(0, Math.min(30000, Number(e.target.value) || 0)));
                    setProfession('');
                  }}
                  aria-describedby={`${id}-gross-hint`}
                />
                <p id={`${id}-gross-hint`} className="mt-1 text-xs text-muted" aria-live="polite">
                  {net != null ? c('form.netHint', { net: money(net) }) : c('form.grossHint')}
                </p>
              </div>
            </div>
            <fieldset>
              <legend className="label">{c('form.household')}</legend>
              <div className="flex flex-wrap gap-2">
                {(['single', 'couple', 'family'] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={household === h}
                    className={chip(household === h)}
                    onClick={() => {
                      setHousehold(h);
                      if (h === 'family' && housing === 'wg') setHousing('flat');
                    }}
                  >
                    {c(`form.households.${h}`)}
                  </button>
                ))}
              </div>
              <p className="label mt-4" id={`${id}-housing`}>
                {c('form.housing')}
              </p>
              <div className="flex flex-wrap gap-2" role="group" aria-labelledby={`${id}-housing`}>
                {(['wg', 'flat', 'company'] as const).map((h) => (
                  <button key={h} type="button" aria-pressed={housing === h} disabled={h === 'wg' && household === 'family'} className={clsx(chip(housing === h), 'disabled:opacity-50')} onClick={() => setHousing(h)}>
                    {c(`form.housings.${h}`)}
                  </button>
                ))}
              </div>
            </fieldset>
            <div>
              <p className="label" id={`${id}-cur`}>
                {c('form.currency')}
              </p>
              <div className="inline-flex gap-1 rounded-full border border-line bg-card p-1" role="group" aria-labelledby={`${id}-cur`}>
                {(['EUR', 'AZN'] as const).map((k) => (
                  <button key={k} type="button" aria-pressed={currency === k} disabled={k === 'AZN' && !rate} className={clsx('min-h-10 rounded-full px-4 text-sm font-semibold disabled:opacity-50', currency === k ? 'bg-primary text-primary-contrast' : 'text-ink hover:bg-sunken')} onClick={() => setCurrency(k)}>
                    {k === 'EUR' ? '€ EUR' : '₼ AZN'}
                  </button>
                ))}
              </div>
              {data?.rate && <p className="mt-2 text-xs text-muted">{c('rateNote', { date: data.rate.date, rate: data.rate.rate.toFixed(4) })}</p>}
              <div className="mt-4 flex flex-col gap-2 text-sm">
                <Link to="/budget" className="inline-flex min-h-9 items-center gap-1.5 font-semibold text-link hover:underline">
                  <Calculator className="size-4" aria-hidden /> {c('budgetLink')}
                </Link>
                <Link to="/jobs" className="inline-flex min-h-9 items-center gap-1.5 font-semibold text-link hover:underline">
                  <Briefcase className="size-4" aria-hidden /> {c('vacanciesLink')}
                </Link>
              </div>
            </div>
          </form>

          {/* Headline: reserved height, so the layout does not jump when the numbers arrive. */}
          <div className="mt-6 min-h-[4.5rem]" aria-live="polite">
            {best && (
              <div className="flex items-start gap-3 rounded-2xl border border-line bg-sunken p-4">
                <TrendingUp className="mt-0.5 size-5 shrink-0 text-success-fg" aria-hidden />
                <div className="text-sm">
                  <p className="font-display text-base font-semibold text-ink">{c('headline.best', { city: best.name, amount: money(best.savingsMid) })}</p>
                  {spread && (
                    <p className="mt-0.5 text-muted">
                      {c('headline.spread', { best: byName.get(spread.best)?.name, worst: byName.get(spread.worst)?.name, month: money(spread.month), year: money(spread.year) })}
                    </p>
                  )}
                  {deficit && <p className="mt-0.5 font-semibold text-danger-fg">{c('headline.deficit')}</p>}
                </div>
              </div>
            )}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
            <figure className="card rounded-3xl p-4 sm:p-6 lg:sticky lg:top-24">
              <figcaption className="font-display text-lg font-semibold text-ink">{c('map.title')}</figcaption>
              <div className="relative mx-auto mt-3 w-full max-w-[460px]" style={{ aspectRatio: `${proj.width} / ${proj.height}` }}>
                <svg viewBox={`0 0 ${proj.width} ${proj.height}`} className="absolute inset-0 size-full" role="group" aria-label={c('map.label')}>
                  {GERMAN_STATES.map((s) => (
                    <g key={s.code} aria-hidden>
                      {s.rings.map((ring, i) => (
                        <path key={i} d={proj.path(ring)} className="fill-sunken stroke-line-strong" strokeWidth={1.1} strokeLinejoin="round" />
                      ))}
                    </g>
                  ))}
                  {dots.map(({ r, xy: [x, y] }) => {
                    const neg = r.savingsMid < 0;
                    const share = neg ? 1 : Math.max(0.25, r.savingsMid / max);
                    const on = selected === r.slug;
                    return (
                      <g
                        key={r.slug}
                        role="button"
                        tabIndex={0}
                        aria-pressed={on}
                        aria-label={c('map.pin', { city: r.name, amount: money(r.savingsMid) })}
                        className="cursor-pointer outline-none [&:focus-visible>circle:first-child]:stroke-ink"
                        onClick={() => choose(r.slug)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            choose(r.slug);
                          }
                        }}
                      >
                        <circle cx={x} cy={y} r={on ? 13 : 10} className={clsx('stroke-card transition-[r] motion-reduce:transition-none', neg ? 'fill-danger-fg' : 'fill-primary')} fillOpacity={neg ? 0.9 : share} strokeWidth={on ? 3 : 2} />
                        <text x={x} y={y - 15} textAnchor="middle" className="pointer-events-none fill-ink text-[10px] font-semibold" aria-hidden>
                          {r.name.replace(' am Main', '')}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted" aria-hidden>
                <span>{c('map.legendLow')}</span>
                <span className="h-2 flex-1 rounded-full bg-gradient-to-r from-primary/25 to-primary" />
                <span>{c('map.legendHigh')}</span>
              </div>
              <p className="mt-2 text-xs text-muted">{c('map.hint')}</p>
            </figure>

            <div className="card overflow-hidden rounded-3xl">
              <div className="relative overflow-x-auto">
                <table className="w-full min-w-[40rem] text-sm">
                  <caption className="px-4 pt-4 pb-2 text-left sm:px-5">
                    <span className="block font-display text-lg font-semibold text-ink">{c('table.title')}</span>
                    <span className="block text-xs text-muted">{c('table.caption', { currency: azn ? 'AZN' : 'EUR' })}</span>
                  </caption>
                  <thead className="border-y border-line bg-sunken text-xs text-muted">
                    <tr>
                      {head('name', c('table.city'), 'left')}
                      {head('rent', c('table.rent'))}
                      {head('costs', c('table.costs'))}
                      {head('net', c('table.net'))}
                      {head('savings', c('table.savings'))}
                      {head('rate', c('table.rate'))}
                      <th scope="col" className="px-3 py-2.5 text-left font-semibold">
                        <span className="sr-only">{c('table.links')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody aria-busy={query.isFetching}>
                    {!data
                      ? Array.from({ length: 8 }, (_, i) => (
                          <tr key={i} className="border-b border-line">
                            <td colSpan={7} className="px-4 py-3">
                              <span className="block h-5 animate-pulse rounded bg-sunken motion-reduce:animate-none" />
                            </td>
                          </tr>
                        ))
                      : rows.map((r) => (
                          <tr key={r.slug} id={`${id}-row-${r.slug}`} className={clsx('border-b border-line transition-colors', selected === r.slug ? 'bg-highlight/15' : 'hover:bg-sunken/60')}>
                            <th scope="row" className="px-3 py-2.5 text-left font-semibold text-ink">
                              <button type="button" className="inline-flex min-h-9 items-center gap-1.5 text-left hover:text-link" onClick={() => setSelected((s) => (s === r.slug ? null : r.slug))} aria-pressed={selected === r.slug}>
                                <MapPin className="size-3.5 shrink-0 text-muted" aria-hidden /> {r.name}
                              </button>
                            </th>
                            <td className="px-3 py-2.5 text-right whitespace-nowrap text-muted tabular-nums">{range(r.rent)}</td>
                            <td className="px-3 py-2.5 text-right whitespace-nowrap text-ink tabular-nums">{range(r.costs)}</td>
                            <td className="px-3 py-2.5 text-right whitespace-nowrap text-ink tabular-nums">{money(r.income)}</td>
                            <td className={clsx('px-3 py-2.5 text-right font-semibold whitespace-nowrap tabular-nums', r.savings[0] < 0 ? 'text-danger-fg' : 'text-success-fg')}>{range(r.savings)}</td>
                            <td className="px-3 py-2.5 text-right whitespace-nowrap text-muted tabular-nums">{Math.round(r.savingsRate * 100)}%</td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              <span className="flex gap-3 text-xs font-semibold">
                                {r.sizeClass === 'METRO' && (
                                  <Link to={`/cities/${r.slug}`} className="text-link hover:underline">
                                    {c('table.cityPage')}
                                  </Link>
                                )}
                                <Link to={`/jobs?city=${encodeURIComponent(r.name)}`} className="text-link hover:underline">
                                  {c('table.jobs')}
                                </Link>
                              </span>
                            </td>
                          </tr>
                        ))}
                  </tbody>
                </table>
              </div>
              {query.isError && !data && (
                <div className="p-5 text-center text-sm">
                  <p className="text-danger-fg">{c('error')}</p>
                  <button type="button" className="btn-secondary mt-3" onClick={() => void query.refetch()}>
                    {c('retry')}
                  </button>
                </div>
              )}
              <p className="border-t border-line px-4 py-3 text-xs text-muted sm:px-5">{c('disclaimer', { taxClass: household === 'single' ? 'I' : 'III' })}</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
