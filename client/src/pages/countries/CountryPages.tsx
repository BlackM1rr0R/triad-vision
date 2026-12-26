import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BookOpen, Building2, ExternalLink, Globe2, HelpCircle, Info } from 'lucide-react';
import { PageHero, PageHeroSkeleton } from '@/components/layout/PageHero';
import { buttonClass } from '@/components/ui/Button';
import { api } from '@/lib/api';
import { currentSiteLocale, registerCopy } from '@/i18n';
import { COUNTRY_PAGE_LOCALES, pagesCountries } from '@/i18n/pagesCountries';
import { usePageTitle } from '@/lib/usePageTitle';
import MissingPage from '@/pages/MissingPage';

registerCopy(pagesCountries);

/**
 * "International candidates" (/countries, /countries/:slug): English primary, German and Russian. Text and facts come
 * from the server (lib/countryPages, GET /api/countries; SSR query key 'countries'); head tags, hreflang and the
 * FAQ JSON-LD are rendered by the server SEO layer. Other languages answer 404 (server) and show NotFound here.
 */

interface Section {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}
interface CountryPage {
  slug: string;
  name: string;
  h1: string;
  intro: string;
  note: string;
  missionsIntro: string;
  missions: { kind: 'EMBASSY' | 'CONSULATE'; label: string; city: string }[];
  tz: string;
  passportExample: string;
  sections: Section[];
  faq: { q: string; a: string }[];
  labels: Record<string, string>;
  sources: { label: string; href: string }[];
  others: { slug: string; name: string; path: string }[];
  checked: string;
}
interface Hub {
  h1: string;
  intro: string;
  choose: string;
  items: { slug: string; name: string; path: string }[];
  labels: { disclaimer: string; register: string; sources: string };
  sources: { label: string; href: string }[];
  checked: string;
}

const useCountries = <T,>(path: string) => {
  const lng = currentSiteLocale();
  const enabled = (COUNTRY_PAGE_LOCALES as readonly string[]).includes(lng);
  return useQuery({
    queryKey: ['countries', path, lng],
    enabled,
    queryFn: async () => {
      try {
        return (await api.get<T>(`/countries${path}`, { params: { lng } })).data;
      } catch (err) {
        if ((err as { response?: { status?: number } }).response?.status === 404) return null;
        throw err;
      }
    },
    staleTime: 10 * 60_000,
  });
};

const Sources = ({ title, items, checked }: { title: string; items: { label: string; href: string }[]; checked: string }) => (
  <section className="section pt-0" aria-labelledby="country-sources">
    <div className="container-x max-w-3xl">
      <h2 id="country-sources" className="flex items-center gap-2 text-lg font-semibold text-ink">
        <BookOpen className="size-5 text-primary" aria-hidden /> {title}
      </h2>
      <ul className="mt-3 space-y-1 text-sm">
        {items.map((s) => (
          <li key={s.href}>
            <a className="inline-flex min-h-11 items-center gap-1 text-link hover:underline" href={s.href} target="_blank" rel="noopener noreferrer">
              {s.label} <ExternalLink className="size-3.5" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">{checked}</p>
    </div>
  </section>
);

/** /countries — the hub. */
export default function CountriesHubPage() {
  const { t } = useTranslation();
  const { data, isLoading, fetchStatus, error, refetch } = useCountries<Hub>('');
  usePageTitle(data?.h1 ?? null);
  if (isLoading && fetchStatus !== 'idle') return <PageHeroSkeleton />;
  if (!data) return <MissingPage error={error} onRetry={refetch} />;
  return (
    <>
      <PageHero title={data.h1} subtitle={data.intro} />
      <section className="section" aria-labelledby="countries-choose">
        <div className="container-x max-w-3xl">
          <h2 id="countries-choose" className="h-section text-ink">
            {data.choose}
          </h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {data.items.map((c) => (
              <li key={c.slug}>
                <Link to={c.path} className="card flex min-h-14 items-center gap-3 p-4 font-semibold text-ink hover:border-primary">
                  <Globe2 className="size-5 text-primary" aria-hidden /> {c.name}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-6 flex gap-2 rounded-2xl border border-line bg-sunken p-4 text-sm text-ink">
            <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden /> {data.labels.disclaimer}
          </p>
          <Link to="/register" className={buttonClass({ variant: 'primary', className: 'mt-5' })}>
            {data.labels.register}
          </Link>
          <span className="sr-only">{t('countriesNav.link')}</span>
        </div>
      </section>
      <Sources title={data.labels.sources} items={data.sources} checked={data.checked} />
    </>
  );
}

/** /countries/:slug — one country. */
export function CountryPageView() {
  const { slug = '' } = useParams();
  const { data, isLoading, fetchStatus, error, refetch } = useCountries<CountryPage>(`/${encodeURIComponent(slug)}`);
  usePageTitle(data?.h1 ?? null);
  if (isLoading && fetchStatus !== 'idle') return <PageHeroSkeleton />;
  if (!data) return <MissingPage error={error} onRetry={refetch} />;
  const l = data.labels;
  return (
    <>
      <PageHero title={data.h1} subtitle={data.intro} crumb={{ to: '/countries', label: l.otherCountries }} />

      <section className="section" aria-labelledby="country-missions">
        <div className="container-x max-w-3xl space-y-4">
          <h2 id="country-missions" className="h-section flex items-center gap-2 text-ink">
            <Building2 className="size-6 text-primary" aria-hidden /> {l.missions}
          </h2>
          <p className="text-sm leading-relaxed text-ink">{data.note}</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {data.missions.map((m) => (
              <li key={m.label} className="card p-4 text-sm font-semibold text-ink">
                {m.label}
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted">{data.missionsIntro}</p>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div className="rounded-xl border border-line p-3">
              <dt className="text-muted">{l.timeZone}</dt>
              <dd className="font-semibold text-ink">{data.tz}</dd>
            </div>
            <div className="rounded-xl border border-line p-3">
              <dt className="text-muted">{l.passport}</dt>
              <dd className="font-mono font-semibold text-ink">{data.passportExample}</dd>
            </div>
          </dl>
        </div>
      </section>

      {data.sections.map((s) => (
        <section key={s.id} className="section pt-0" aria-labelledby={`country-${s.id}`}>
          <div className="container-x max-w-3xl">
            <h2 id={`country-${s.id}`} className="h-section text-ink">
              {s.heading}
            </h2>
            {s.paragraphs.map((p, i) => (
              <p key={i} className="mt-3 text-sm leading-relaxed text-ink">
                {p}
              </p>
            ))}
            {s.bullets && (
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-ink">
                {s.bullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ))}

      <section className="section pt-0" aria-labelledby="country-faq">
        <div className="container-x max-w-3xl">
          <h2 id="country-faq" className="h-section flex items-center gap-2 text-ink">
            <HelpCircle className="size-6 text-primary" aria-hidden /> {l.faq}
          </h2>
          <div className="mt-4 space-y-3">
            {data.faq.map((f) => (
              <details key={f.q} className="card p-4">
                <summary className="cursor-pointer font-semibold text-ink">{f.q}</summary>
                <p className="mt-2 text-sm leading-relaxed text-ink">{f.a}</p>
              </details>
            ))}
          </div>
          <p className="mt-6 flex gap-2 rounded-2xl border border-line bg-sunken p-4 text-sm text-ink">
            <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden /> {l.disclaimer}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to="/register" className={buttonClass({ variant: 'primary' })}>
              {l.register}
            </Link>
            <Link to="/jobs" className={buttonClass({ variant: 'secondary' })}>
              {l.jobs}
            </Link>
            <Link to="/blue-card-check" className={buttonClass({ variant: 'ghost' })}>
              {l.blueCard}
            </Link>
          </div>
        </div>
      </section>

      <section className="section pt-0" aria-labelledby="country-others">
        <div className="container-x max-w-3xl">
          <h2 id="country-others" className="text-lg font-semibold text-ink">
            {l.otherCountries}
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {data.others.map((o) => (
              <li key={o.slug}>
                <Link to={o.path} className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-sm font-semibold text-ink hover:border-primary">
                  {o.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Sources title={l.sources} items={data.sources} checked={`${l.asOf}: ${data.checked}`} />
    </>
  );
}
