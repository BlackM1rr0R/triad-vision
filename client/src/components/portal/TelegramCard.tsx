import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import clsx from 'clsx';
import { ExternalLink, Send } from 'lucide-react';
import { api, errorCode } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { registerCopy } from '@/i18n';
import { pagesMentors } from '@/i18n/pagesMentors';

registerCopy(pagesMentors);

interface State {
  available: boolean;
  linked: boolean;
  linkedAt: string | null;
}

/**
 * "Telegram-a bağla" card (profile → notifications): POST creates a one-time code (15 min) and returns the t.me deep link,
 * GET shows the state, DELETE unlinks. Shows "not available yet" while the server has no bot token.
 */
export const TelegramCard = ({ className }: { className?: string }) => {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const [link, setLink] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['telegram-link'], queryFn: async () => (await api.get<State>('/account/telegram')).data });
  const fail = (e: unknown) => {
    const code = errorCode(e);
    toast.error(t(['IMPERSONATION_READ_ONLY', 'TELEGRAM_UNAVAILABLE'].includes(code) ? `telegramCard.errors.${code}` : 'telegramCard.errors.generic'));
  };
  const create = useMutation({
    mutationFn: async () => (await api.post<{ url: string }>('/account/telegram')).data,
    onSuccess: (r) => setLink(r.url),
    onError: fail,
  });
  const unlink = useMutation({
    mutationFn: async () => api.delete('/account/telegram'),
    onSuccess: () => {
      setLink(null);
      void qc.invalidateQueries({ queryKey: ['telegram-link'] });
    },
    onError: fail,
  });
  const s = q.data;
  if (!s) return null;
  const day = (iso: string) => new Date(iso).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <section className={clsx('card rounded-2xl p-5', className)} aria-labelledby="telegram-card-title">
      <h2 id="telegram-card-title" className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
        <Send className="size-5 text-muted" aria-hidden />
        {t('telegramCard.title')}
      </h2>
      <p className="mt-1 text-sm text-muted">{t('telegramCard.intro')}</p>
      {!s.available ? (
        <p className="mt-4 text-sm text-muted">{t('telegramCard.unavailable')}</p>
      ) : s.linked ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium text-ink">
            {t('telegramCard.connected')}
            {s.linkedAt && <span className="ml-2 text-xs font-normal text-muted">{t('telegramCard.since', { date: day(s.linkedAt) })}</span>}
          </p>
          <Button size="sm" variant="secondary" loading={unlink.isPending} onClick={() => unlink.mutate()}>
            {t('telegramCard.disconnect')}
          </Button>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {link ? (
            <>
              <p className="text-sm text-muted">{t('telegramCard.linkHint')}</p>
              <div className="flex flex-wrap gap-2">
                <a href={link} target="_blank" rel="noopener noreferrer" className="btn-press inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-contrast">
                  {t('telegramCard.open')} <ExternalLink className="size-4" aria-hidden />
                </a>
                <Button variant="secondary" onClick={() => void q.refetch()} loading={q.isFetching}>
                  {t('telegramCard.check')}
                </Button>
              </div>
              <p className="text-xs text-muted">{t('telegramCard.notYet')}</p>
            </>
          ) : (
            <Button icon={Send} loading={create.isPending} onClick={() => create.mutate()}>
              {t('telegramCard.connect')}
            </Button>
          )}
        </div>
      )}
    </section>
  );
};
