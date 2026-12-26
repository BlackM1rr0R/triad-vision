import { TopicLinks } from '@/components/seo/TopicLinks';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { ArrowRight, Building2, ChevronLeft, ChevronRight, Globe2, Search, SlidersHorizontal, X } from 'lucide-react';
import { api } from '@/lib/api';
import { usePageTitle } from '@/lib/usePageTitle';
import { registerCopy, registerLazyCopy } from '@/i18n';
import pagesJobs from '@/i18n/pagesJobs?lazy-copy';
import { pagesGermanyJobs } from '@/i18n/pagesGermanyJobs';
import { pagesHomeJobs } from '@/i18n/pagesHomeJobs';
import { PageHero } from '@/components/layout/PageHero';
import { Spinner } from '@/components/ui/Spinner';
import { Button, buttonClass } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Employer, Lost, SearchEmpty } from '@/components/illustrations';
import { SkeletonGrid } from '@/components/ui/Skeleton';
import { ComparableJobCard } from '@/components/jobs/CompareToggle';
import { CompareTray } from '@/components/jobs/CompareTray';
import { WriteUsCta } from '@/components/site/WriteUsCta'; // no vacancy: link to the single "Bizə yazın" form
import { isDeactivated } from '@/components/vacancyActive/DeactivatedBadge'; // deactivated vacancies: after the open ones, no apply
import { useJobLabels } from '@/components/jobs/labels';
import { VoiceSearchButton } from '@/components/jobs/VoiceSearchButton'; // microphone next to the search field (after mount, only where supported)
import { parseTranscript } from '@/lib/voiceSearch';
import { EMPLOYMENT_TYPES, GERMAN_LEVELS, SECTORS, type VacancyList } from '@/components/jobs/types';

registerLazyCopy(pagesJobs); // only the copy of the language in use, awaited before the page renders (vite/lazyCopy.ts)
registerCopy(pagesGermanyJobs);
registerCopy(pagesHomeJobs);

const HERO = 'https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&w=2000&q=70';
const SORTS = ['newest', 'salary', 'closing'] as const;
const FILTER_KEYS = ['search', 'sector', 'city', 'germanLevel', 'employmentType', 'salaryMin', 'sort'] as const;
const PAGE_SIZE = 12;

export default function Jobs() {
  const { t } = useTranslation();
  usePageTitle(t('jobsArea.board.title'));
  const L = useJobLabels();
  const [params, setParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState(params.get('search') ?? '');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const page = Math.max(1, Number(params.get('page')) || 1);

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: key !== 'page' });
  };

  // Voice search: the transcript fills the search field; a city named in it (from the filter options) sets the city filter.
  const onVoice = (text: string) => {
    const { search, city } = parseTranscript(text, data?.facets.cities.map((c) => c.value) ?? []);
    setSearchInput(search);
    const next = new URLSearchParams(params);
    if (search) next.set('search', search);
    else next.delete('search');
    if (city) next.set('city', city);
    next.delete('page');
    setParams(next, { replace: true });
  };

  // Debounced free-text search.
  useEffect(() => {
    const id = window.setTimeout(() => {
      if ((params.get('search') ?? '') !== searchInput.trim()) set('search', searchInput.trim() || null);
    }, 350);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const query = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || undefined]));
  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ['jobs', query, page],
    // closed=1: deactivated / expired vacancies stay listed after the open ones (server lib/vacancyActive.ts).
    queryFn: async () => (await api.get<VacancyList>('/vacancies', { params: { ...query, page, pageSize: PAGE_SIZE, closed: 1 } })).data,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const activeFilters = FILTER_KEYS.filter((k) => k !== 'sort' && k !== 'search' && params.get(k)).length;
  const openItems = data?.items.filter((v) => !isDeactivated(v)) ?? [];
  const offItems = data?.items.filter(isDeactivated) ?? [];

  const chipLabel = (k: string, v: string) =>
    k === 'sector' ? L.sector(v) : k === 'employmentType' ? L.employmentType(v) : k === 'germanLevel' ? t('jobsArea.common.germanMin', { level: v }) : k === 'salaryMin' ? `≥ ${v} €` : v;
  const activeChips = (['sector', 'city', 'germanLevel', 'employmentType', 'salaryMin'] as const).flatMap((k) => {
    const v = params.get(k);
    return v ? [{ key: k, label: chipLabel(k, v) }] : [];
  });

  const reset = () => {
    setSearchInput('');
    setParams(new URLSearchParams(), { replace: true });
  };

  const filters = (
    <div className="grid gap-4">
      <div>
        <label className="label" htmlFor="f-sector">{t('jobsArea.board.sector')}</label>
        <select id="f-sector" className="input" value={params.get('sector') ?? ''} onChange={(e) => set('sector', e.target.value || null)}>
          <option value="">{t('jobsArea.board.allSectors')}</option>
          {SECTORS.map((s) => {
            const n = data?.facets.sectors.find((f) => f.value === s)?.count;
            return (
              <option key={s} value={s}>
                {L.sector(s)}{n ? ` (${n})` : ''}
              </option>
            );
          })}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="f-city">{t('jobsArea.board.city')}</label>
        <select id="f-city" className="input" value={params.get('city') ?? ''} onChange={(e) => set('city', e.target.value || null)}>
          <option value="">{t('jobsArea.board.allCities')}</option>
          {params.get('city') && !data?.facets.cities.some((c) => c.value === params.get('city')) && <option value={params.get('city')!}>{params.get('city')}</option>}
          {data?.facets.cities.map((c) => (
            <option key={c.value} value={c.value}>
              {c.value} ({c.count})
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="f-german">{t('jobsArea.board.myGerman')}</label>
        <select id="f-german" className="input" value={params.get('germanLevel') ?? ''} onChange={(e) => set('germanLevel', e.target.value || null)}>
          <option value="">{t('jobsArea.board.anyGerman')}</option>
          {GERMAN_LEVELS.map((g) => (
            <option key={g} value={g}>
              {L.german(g)}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-muted">{t('jobsArea.board.myGermanHint')}</p>
      </div>
      <div>
        <label className="label" htmlFor="f-type">{t('jobsArea.board.type')}</label>
        <select id="f-type" className="input" value={params.get('employmentType') ?? ''} onChange={(e) => set('employmentType', e.target.value || null)}>
          <option value="">{t('jobsArea.board.anyType')}</option>
          {EMPLOYMENT_TYPES.map((e) => (
            <option key={e} value={e}>
              {L.employmentType(e)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="f-salary">{t('jobsArea.board.salaryMin')}</label>
        <select id="f-salary" className="input" value={params.get('salaryMin') ?? ''} onChange={(e) => set('salaryMin', e.target.value || null)}>
          <option value="">{t('jobsArea.board.anySalary')}</option>
          {[2000, 2500, 3000, 3500, 4000].map((n) => (
            <option key={n} value={n}>
              {t('jobsArea.common.salaryFrom', { value: L.euro(n) })}
            </option>
          ))}
        </select>
      </div>
      {activeFilters > 0 && (
        <button type="button" onClick={reset} className="inline-flex min-h-11 items-center gap-1.5 justify-self-start text-sm font-semibold text-link hover:text-link-hover">
          <X className="size-4" /> {t('jobsArea.board.reset')}
        </button>
      )}
    </div>
  );

  return (
    <>
      <PageHero title={t('jobsArea.board.title')} subtitle={t('jobsArea.board.subtitle')} image={HERO}>
        <form
          className="mt-7 flex max-w-2xl items-center gap-2 rounded-2xl border border-line-strong/70 bg-card p-2 shadow-[var(--tv-shadow-raised)] focus-within:border-focus focus-within:ring-[3px] focus-within:ring-focus/20"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            set('search', searchInput.trim() || null);
          }}
        >
          <Search className="ml-2 size-5 shrink-0 text-muted" aria-hidden />
          <label htmlFor="job-search" className="sr-only">{t('jobsArea.board.searchLabel')}</label>
          <input
            id="job-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t('jobsArea.board.searchPlaceholder')}
            className="min-h-11 min-w-0 flex-1 bg-transparent px-1 py-2.5 text-base text-ink outline-none placeholder:text-subtle"
          />
          <VoiceSearchButton onTranscript={onVoice} />
          <button type="submit" className={buttonClass({ className: 'h-11 shrink-0 px-4 sm:px-5' })}>
            {t('jobsArea.board.searchButton')}
          </button>
        </form>
      </PageHero>

      <section className="section-sm bg-sunken">
        <div className="container-x grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8">
          <aside className="hidden lg:block">
            <div className="card sticky top-28 rounded-3xl p-5">
              <p className="mb-4 flex items-center gap-2 text-sm font-semibold text-ink">
                <SlidersHorizontal className="size-4 text-muted" aria-hidden /> {t('jobsArea.board.filters')}
              </p>
              {filters}
            </div>
          </aside>

          <div className="min-w-0">
            {/* Phones: the result count, filter button and sort stay at the top while scrolling the list. */}
            <div className="sticky top-16 z-20 -mx-4 mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-sunken/95 px-4 py-2.5 backdrop-blur supports-[backdrop-filter]:bg-sunken/80 sm:top-[72px] sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
              <p className="flex items-center gap-2 text-sm text-muted" aria-live="polite">
                {data ? t('jobsArea.board.results', { count: data.openTotal ?? data.total }) : ' '}
                {isFetching && !isLoading && <Spinner className="size-3.5 text-primary" />}
              </p>
              <div className="flex min-w-0 items-center gap-2">
                <button type="button" className={buttonClass({ variant: 'secondary', className: 'shrink-0 lg:hidden' })} onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen}>
                  <SlidersHorizontal className="size-3.5" /> {t('jobsArea.board.filters')}
                  {activeFilters > 0 && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-contrast">{activeFilters}</span>}
                </button>
                <label htmlFor="f-sort" className="sr-only">{t('jobsArea.board.sortLabel')}</label>
                <select id="f-sort" className="input h-11 w-auto max-w-full min-w-0 py-0 text-sm" value={params.get('sort') ?? 'newest'} onChange={(e) => set('sort', e.target.value === 'newest' ? null : e.target.value)}>
                  {SORTS.map((s) => (
                    <option key={s} value={s}>
                      {t(`jobsArea.board.sort.${s}`)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filtersOpen && <div className="card mb-5 rounded-3xl p-5 lg:hidden">{filters}</div>}

            {/* Active filters as removable chips (one tap each). */}
            {activeChips.length > 0 && (
              <ul className="mb-5 flex flex-wrap gap-2" aria-label={t('homeX.filters.active')}>
                {activeChips.map((c) => (
                  <li key={c.key}>
                    <button type="button" onClick={() => set(c.key, null)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-card px-3 text-sm font-semibold text-ink hover:border-line-strong" aria-label={t('homeX.filters.remove', { label: c.label })}>
                      {c.label} <X className="size-3.5 text-muted" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {isLoading ? (
              <SkeletonGrid count={6} lines={3} footer className="grid-cards cards-balanced grid-cols-1 [--cols:1] md:[--cols:2] 2xl:[--cols:3]" />
            ) : isError ? (
              <div className="card rounded-3xl">
                <EmptyState
                  illustration={<Lost />}
                  text={t('jobsArea.errors.generic')}
                  action={
                    <Button variant="outline" onClick={() => refetch()}>
                      {t('jobsArea.common.retry')}
                    </Button>
                  }
                />
              </div>
            ) : !data?.items.length ? (
              <>
              <div className="card rounded-3xl">
                <EmptyState
                  size="lg"
                  illustration={<SearchEmpty />}
                  title={t('jobsArea.board.empty')}
                  text={t('jobsArea.board.emptyText')}
                  action={
                    <>
                      {(activeFilters > 0 || params.get('search')) && (
                        <Button variant="outline" onClick={reset}>
                          {t('jobsArea.board.reset')}
                        </Button>
                      )}
                      <Link to="/booking" className={buttonClass()}>
                        {t('jobsArea.board.consult')}
                      </Link>
                    </>
                  }
                />
              </div>
              {/* No vacancy at all: the single "Bizə yazın" form right under the empty state. */}
              <WriteUsCta className="mt-6" />
              </>
            ) : (
              <>
                {/* Left-aligned rows (not the centred default of cards-balanced): the last, incomplete row and a lone
                    deactivated card stay in the grid's columns. */}
                {openItems.length > 0 && (
                  <div className={clsx('grid-cards cards-balanced justify-start! grid-cols-1 [--cols:1] md:[--cols:2] 2xl:[--cols:3]', isFetching && 'opacity-70 transition-opacity')}>
                    {openItems.map((v, i) => (
                      <ComparableJobCard key={v.id} v={v} priority={i === 0} />
                    ))}
                  </div>
                )}
                {offItems.length > 0 && (
                  <>
                    <h2 className={clsx('mb-4 font-display text-lg font-semibold text-muted', openItems.length > 0 && 'mt-10')}>{t('vacActive.closedHeading')}</h2>
                    <div className={clsx('grid-cards cards-balanced justify-start! grid-cols-1 [--cols:1] md:[--cols:2] 2xl:[--cols:3]', isFetching && 'opacity-70 transition-opacity')}>
                      {offItems.map((v) => (
                        <ComparableJobCard key={v.id} v={v} />
                      ))}
                    </div>
                  </>
                )}
                {pages > 1 && (
                  <nav className="mt-8 flex items-center justify-center gap-2" aria-label={t('jobsArea.board.pagination')}>
                    <button type="button" className={buttonClass({ variant: 'secondary' })} disabled={page <= 1} onClick={() => set('page', String(page - 1))} aria-label={t('jobsArea.common.prev')}>
                      <ChevronLeft className="size-4" aria-hidden /> <span className="hidden sm:inline">{t('jobsArea.common.prev')}</span>
                    </button>
                    <span className="px-2 text-sm text-muted tabular-nums">{t('jobsArea.board.pageOf', { page, pages })}</span>
                    <button type="button" className={buttonClass({ variant: 'secondary' })} disabled={page >= pages} onClick={() => set('page', String(page + 1))} aria-label={t('jobsArea.common.next')}>
                      <span className="hidden sm:inline">{t('jobsArea.common.next')}</span> <ChevronRight className="size-4" aria-hidden />
                    </button>
                  </nav>
                )}
                <WriteUsCta className="mt-10" />
              </>
            )}

            {/* Almaniya iş bazası: listings of other German job sites (Adzuna) + the BA Jobbörse, apart from our own vacancies. */}
            <div className="mt-10 flex flex-col gap-4 rounded-3xl border border-line bg-card p-6 shadow-[var(--tv-shadow-card)] sm:flex-row sm:items-center sm:p-8">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-link" aria-hidden>
                <Globe2 className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-xl font-semibold text-ink">{t('gj.fromJobs.title')}</p>
                <p className="mt-1 text-muted">{t('gj.fromJobs.text')}</p>
              </div>
              <Link to="/jobs/germany" className={buttonClass({ variant: 'outline', className: 'shrink-0' })}>
                {t('gj.fromJobs.cta')} <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>

            <div className="mt-10 grid items-center gap-6 rounded-3xl border border-line bg-card p-6 shadow-[var(--tv-shadow-card)] sm:p-8 md:grid-cols-[auto_minmax(0,1fr)_auto]">
              <Employer className="hidden w-28 md:block" />
              <div className="max-w-xl">
                <p className="eyebrow">
                  <Building2 className="size-4" aria-hidden /> {t('jobsArea.board.employerEyebrow')}
                </p>
                <p className="mt-2 font-display text-xl font-semibold text-ink sm:text-2xl">{t('jobsArea.board.employerTitle')}</p>
                <p className="mt-1 text-muted">{t('jobsArea.board.employerText')}</p>
              </div>
              <Link to="/employers/register" className={buttonClass({ variant: 'outline', className: 'shrink-0' })}>
                {t('jobsArea.board.employerCta')} <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      </section>
      <TopicLinks groups={['work', 'professions']} />
      <CompareTray />
    </>
  );
}
