import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { ArrowRight, BadgeCheck, Star } from 'lucide-react';
import { api } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { pagesHomeJobs } from '@/i18n/pagesHomeJobs';

registerCopy(pagesHomeJobs);

interface PublicReview {
  id: string;
  rating: number;
  text: string;
  displayName: string;
}

const COUNT = 3;

/**
 * Home: three short published reviews (GET /reviews/public — APPROVED and consentPublish, the /stories list) with a
 * link to /stories. SSR key 'public-reviews'. Renders nothing when there are none (or while loading in the browser).
 */
export const HomeReviews = () => {
  const { t } = useTranslation();
  const { data } = useQuery({
    queryKey: ['public-reviews', 'home', COUNT],
    queryFn: async () => (await api.get<{ items: PublicReview[] }>('/reviews/public', { params: { page: 1, pageSize: COUNT } })).data,
    staleTime: 5 * 60_000,
  });
  const items = data?.items.slice(0, COUNT) ?? [];
  if (!items.length) return null;
  return (
    <section className="section" aria-labelledby="home-reviews-title">
      <div className="container-x">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="home-reviews-title" className="type-subsection text-ink">
            {t('homeX.reviews.title')}
          </h2>
          <Link to="/stories" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-link hover:underline">
            {t('homeX.reviews.all')} <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
          </Link>
        </div>
        <ul className="mobile-rail cards-balanced mt-4 [--cols:1] md:[--cols:3]">
          {items.map((r) => (
            <li key={r.id}>
              <figure className="card flex h-full flex-col rounded-3xl p-6">
                <span className="sr-only">{t('homeX.reviews.stars', { value: r.rating })}</span>
                <span className="inline-flex gap-0.5" aria-hidden>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} className={clsx('size-4', n <= Math.round(r.rating) ? 'fill-highlight text-highlight' : 'text-subtle')} />
                  ))}
                </span>
                <blockquote className="mt-3 line-clamp-4 flex-1 text-[0.97rem] leading-relaxed text-ink/85">„{r.text}“</blockquote>
                <figcaption className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3">
                  <span className="min-w-0 truncate text-sm font-bold text-ink">{r.displayName}</span>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success-bg px-2.5 py-1 text-[11px] font-semibold text-success-fg">
                    <BadgeCheck className="size-3.5" aria-hidden /> {t('homeX.reviews.verified')}
                  </span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default HomeReviews;
