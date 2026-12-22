import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Star } from 'lucide-react';
import { api } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { pagesClientCare } from '@/i18n/pagesClientCare';

registerCopy(pagesClientCare);

/**
 * Cabinet home, visa approved: "Rəyinizi yazın" while the client has an open review invitation (GET /api/reviews/mine,
 * server routes/reviews.ts). Links to the existing review page (/review, recognised by the session); hidden once the
 * review was sent (refetched on every visit of the home page).
 */
export const ReviewInviteCard = () => {
  const { t } = useTranslation();
  const { data } = useQuery({
    queryKey: ['account', 'review-open'],
    queryFn: async () => (await api.get<{ open: boolean }>('/reviews/mine')).data,
    refetchOnMount: 'always',
    retry: false,
  });
  if (!data?.open) return null;
  return (
    <section className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6" aria-labelledby="review-invite-title">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-highlight-bg text-ink" aria-hidden>
        <Star className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="review-invite-title" className="type-card-title">
          {t('ccare.review.title')}
        </h2>
        <p className="mt-1 text-sm text-muted">{t('ccare.review.text')}</p>
      </div>
      <Link to="/review" className="btn-primary min-h-11 shrink-0 px-4">
        {t('ccare.review.cta')} <ArrowRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
};
