import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, MapPin, Quote } from 'lucide-react';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { AuthorAvatar } from '@/components/ui/AuthorAvatar';
import { Skeleton } from '@/components/ui/Skeleton';
import { PartnerLogo } from '@/components/cards';
import { useSiteContent } from '@/lib/content';
import { useL10n } from '@/lib/l10n';
import { sized } from '@/lib/img';
import { registerCopy } from '@/i18n';
import { pagesHomeJobs } from '@/i18n/pagesHomeJobs';
import type { Testimonial } from '@/lib/types';

registerCopy(pagesHomeJobs);

const STORIES = 3;
const LOGOS = 10;

/** Candidate stories first (those with a photo before the others), then employer quotes; CMS order inside. */
const pickStories = (all: Testimonial[]) =>
  all
    .map((t, i) => ({ t, i, rank: (t.kind === 'candidate' ? 0 : 2) + (t.authorPhoto ? 0 : 1) }))
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .slice(0, STORIES)
    .map((x) => x.t);

/**
 * Home trust block right after the vacancies (the key numbers sit under the hero: StatsBar / HomeCounters):
 * three success stories (published testimonials — candidate stories need the person's recorded consent,
 * lib/caseStories on the API) and the partner logos as one calm grid. Keeps its height while loading.
 */
export const TrustSection = () => {
  const { t } = useTranslation();
  const { tr } = useL10n();
  const { data } = useSiteContent();
  const stories = pickStories(data?.testimonials ?? []);
  const partners = (data?.partners ?? []).slice(0, LOGOS);
  if (data && !stories.length && !partners.length) return null;

  return (
    <section className="section bg-sunken" aria-label={t('homeX.trust.title')}>
      <div className="container-x">
        <SectionHeading eyebrow={t('homeX.trust.eyebrow')} title={t('homeX.trust.title')} subtitle={t('homeX.trust.subtitle')} />

        <div className="flex items-center justify-between gap-3">
          <h3 className="type-subsection text-ink">{t('homeX.trust.stories')}</h3>
          <Link to="/stories" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-link hover:underline">
            {t('homeX.trust.allStories')} <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <ul className="mobile-rail cards-balanced mt-4 [--cols:1] md:[--cols:3]">
          {!data
            ? Array.from({ length: STORIES }, (_, i) => (
                <li key={i} aria-hidden>
                  <div className="card h-full space-y-3 rounded-3xl p-6">
                    <Skeleton className="h-6 w-6" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-5/6" />
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="mt-6 h-10 w-40" />
                  </div>
                </li>
              ))
            : stories.map((s) => {
                const name = tr(s.author);
                return (
                  <li key={s.id}>
                    <figure className="card flex h-full flex-col rounded-3xl p-6">
                      <Quote className="size-6 text-highlight-fg" aria-hidden />
                      <blockquote className="mt-3 line-clamp-6 flex-1 text-[0.97rem] leading-relaxed text-ink">„{tr(s.quote)}“</blockquote>
                      <figcaption className="mt-5 flex items-center gap-3 border-t border-line pt-4">
                        <AuthorAvatar name={name} photo={s.authorPhoto ? sized(s.authorPhoto, 160) : null} className="size-11" fallbackClassName="chip-peach" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold text-ink">{name}</span>
                          <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                            {tr(s.role) && <span className="truncate">{tr(s.role)}</span>}
                            {s.city && !tr(s.role).includes(s.city) && (
                              <span className="inline-flex items-center gap-0.5">
                                <MapPin className="size-3" aria-hidden /> {s.city}
                              </span>
                            )}
                          </span>
                          {s.monthsToVisa ? <span className="mt-1 inline-block rounded-full bg-success-bg px-2 py-0.5 text-[11px] font-semibold text-success-fg">{t('homeX.trust.months', { count: s.monthsToVisa })}</span> : null}
                        </span>
                      </figcaption>
                    </figure>
                  </li>
                );
              })}
        </ul>

        {partners.length > 0 && (
          <div className="mt-10">
            <div className="flex items-center justify-between gap-3">
              <h3 className="type-subsection text-ink">{t('homeX.trust.partners')}</h3>
              <Link to="/partners" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-link hover:underline">
                {t('homeX.trust.allPartners')} <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
            <ul className="card mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-3xl bg-line sm:grid-cols-3 lg:grid-cols-5">
              {partners.map((p) => (
                <li key={p.id} className="grid min-h-20 min-w-0 place-items-center bg-card p-3 sm:p-4">
                  <PartnerLogo partner={p} bare />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
};
