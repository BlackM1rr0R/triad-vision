import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { Spinner } from '@/components/ui/Spinner';
import { registerCopy } from '@/i18n';
import { pagesQueueFamily } from '@/i18n/pagesQueueFamily';
import { usePageTitle } from '@/lib/usePageTitle';

registerCopy(pagesQueueFamily);

/** Family tracking page (/track/:token): first name, stage in plain words, progress bar and last update day — nothing else. */
interface TrackView {
  firstName: string;
  stage: string;
  step: number;
  total: number;
  percent: number;
  updatedOn: string;
}

const Track = () => {
  const { t, i18n } = useTranslation();
  const { token = '' } = useParams();
  usePageTitle(t('trackPage.title'));
  const q = useQuery({
    queryKey: ['family-track', token],
    retry: false,
    queryFn: async () => (await api.get<TrackView>(`/family-track/${encodeURIComponent(token)}`)).data,
  });

  return (
    <section className="flex min-h-[100svh] items-center bg-canvas py-10">
      <div className="container-x">
        <div className="card mx-auto w-full max-w-lg rounded-3xl p-6 sm:p-10">
          {q.isLoading ? (
            <div className="grid place-items-center py-10"><Spinner /></div>
          ) : q.data ? (
            <div>
              <p className="text-sm font-medium text-muted">{t('trackPage.title')}</p>
              <h1 className="mt-1 font-display text-2xl font-semibold text-ink">{t('trackPage.hello', { name: q.data.firstName })}</h1>
              <p className="mt-6 text-xl font-semibold text-ink">{t(`trackPage.stages.${q.data.stage}`)}</p>
              {q.data.step > 0 && (
                <div className="mt-4">
                  <div className="h-3 w-full overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={q.data.percent} aria-label={t('trackPage.progress', { step: q.data.step, total: q.data.total })}>
                    <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${q.data.percent}%` }} />
                  </div>
                  <p className="mt-2 text-sm text-muted">{t('trackPage.progress', { step: q.data.step, total: q.data.total })}</p>
                </div>
              )}
              <p className="mt-6 text-sm text-muted">{t('trackPage.updated', { date: new Date(`${q.data.updatedOn}T12:00:00Z`).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) })}</p>
              <p className="mt-4 border-t border-line pt-4 text-xs text-muted">{t('trackPage.note', { name: q.data.firstName })}</p>
            </div>
          ) : (
            <div className="py-6 text-center" role="alert">
              <h1 className="font-display text-2xl font-semibold text-ink">{t('trackPage.invalidTitle')}</h1>
              <p className="mx-auto mt-2 max-w-sm text-muted">{t('trackPage.invalidText')}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default Track;
