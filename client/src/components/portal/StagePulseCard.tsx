import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { MessageCircleQuestion } from 'lucide-react';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { pagesClientCare } from '@/i18n/pagesClientCare';

registerCopy(pagesClientCare);

/**
 * Cabinet home: the short stage survey (server routes/stagePulse.ts). Two questions: satisfaction 1–5 and an
 * optional "what was difficult?" (max 1000 characters). Hidden when there is no open pulse; gone after answering.
 */
export const StagePulseCard = () => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  const [done, setDone] = useState(false);
  const { data } = useQuery({
    queryKey: ['account', 'pulse-open'],
    queryFn: async () => (await api.get<{ pulse: { id: string; milestone: string; caseNumber: string } | null }>('/pulse/open')).data.pulse,
    refetchOnMount: 'always',
    retry: false,
  });
  const send = useMutation({
    mutationFn: async () => api.post(`/pulse/${data!.id}/answer`, { score, comment: comment.trim() || null }),
    onSuccess: () => {
      setDone(true);
      void qc.invalidateQueries({ queryKey: ['account', 'pulse-open'] });
    },
  });
  if (done) return <p className="card p-4 text-sm text-muted" role="status">{t('ccare.pulse.thanks')}</p>;
  if (!data) return null;
  const labels = t('ccare.pulse.scores', { returnObjects: true }) as unknown as string[];
  return (
    <section className="card flex flex-col gap-4 p-5 sm:p-6" aria-labelledby="pulse-title">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-highlight-bg text-ink" aria-hidden>
          <MessageCircleQuestion className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 id="pulse-title" className="type-card-title">
            {t('ccare.pulse.title')}
          </h2>
          <p className="mt-1 text-sm font-medium">{t('ccare.pulse.q1')}</p>
        </div>
      </div>
      <div role="radiogroup" aria-label={t('ccare.pulse.q1')} className="flex flex-wrap gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={score === n}
            aria-label={`${n} – ${labels[n - 1] ?? ''}`}
            onClick={() => setScore(n)}
            className={clsx('min-h-11 min-w-11 rounded-xl border px-3 text-sm font-semibold', score === n ? 'border-ink bg-ink text-white' : 'border-line bg-white')}
          >
            {n}
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">{t('ccare.pulse.q2')}</span>
        <textarea className="input min-h-20" maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t('ccare.pulse.placeholder')} />
      </label>
      {send.isError && <p className="text-sm text-danger" role="alert">{t('ccare.pulse.error')}</p>}
      <button type="button" className="btn-primary min-h-11 self-start px-4" disabled={!score || send.isPending} onClick={() => send.mutate()}>
        {t('ccare.pulse.send')}
      </button>
    </section>
  );
};
