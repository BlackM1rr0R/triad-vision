import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { pagesClientCare } from '@/i18n/pagesClientCare';
import { fmtDate } from '@/components/admin/labels';
import { Panel } from '@/components/admin/ui';

registerCopy(pagesClientCare);

interface PulseSummary {
  enabled: boolean;
  sent: number;
  answered: number;
  average: number | null;
  byMilestone: { milestone: string; sent: number; answered: number; average: number | null }[];
  recent: { id: string; milestone: string; score: number | null; comment: string; answeredAt: string | null; case: { id: string; number: string } }[];
}

/** "Mərhələ sorğuları" on the admin surveys page: average per milestone + latest comments (own case scope only). */
export const StagePulseAdmin = () => {
  const { t } = useTranslation();
  const { data } = useQuery({ queryKey: ['admin', 'surveys', 'pulse'], queryFn: async () => (await api.get<PulseSummary>('/admin/surveys/pulse')).data });
  if (!data) return null;
  return (
    <Panel title={t('ccare.pulseAdmin.title')}>
      <div className="grid gap-3 sm:grid-cols-3">
        {data.byMilestone.map((m) => (
          <div key={m.milestone} className="rounded-xl border border-line p-3">
            <p className="text-xs font-semibold text-muted">{t(`ccare.pulseAdmin.milestones.${m.milestone}`)}</p>
            <p className="mt-1 text-2xl font-semibold">{m.average ?? '—'}<span className="text-sm text-muted"> / 5</span></p>
            <p className="text-xs text-muted">{t('ccare.pulseAdmin.sent')}: {m.sent} · {t('ccare.pulseAdmin.answered')}: {m.answered}</p>
          </div>
        ))}
      </div>
      <h3 className="mt-4 text-sm font-semibold">{t('ccare.pulseAdmin.recent')}</h3>
      {data.recent.length === 0 ? (
        <p className="mt-1 text-sm text-muted">{t('ccare.pulseAdmin.none')}</p>
      ) : (
        <ul className="mt-2 divide-y divide-line text-sm">
          {data.recent.map((r) => (
            <li key={r.id} className="py-2">
              <span className="font-medium">{r.case.number}</span> · {t(`ccare.pulseAdmin.milestones.${r.milestone}`)} · {r.score}/5 · <span className="text-muted">{fmtDate(r.answeredAt)}</span>
              <p className="mt-0.5 whitespace-pre-wrap">{r.comment}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
};
