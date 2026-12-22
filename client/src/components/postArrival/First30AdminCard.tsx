import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { AlertTriangle, Check, MapPin } from 'lucide-react';
import { api } from '@/lib/api';
import { useL10n } from '@/lib/l10n';
import { registerCopy } from '@/i18n';
import { pagesFirstWeeks } from '@/i18n/pagesFirstWeeks'; // step titles (fw.first30.items.<key>.title)
import { pagesStaffCare } from '@/i18n/pagesStaffCare';
import { PanelBodySkeleton } from '@/components/admin/case/TabSkeleton';
import { Panel } from '@/components/admin/ui';

registerCopy(pagesFirstWeeks);
registerCopy(pagesStaffCare);

interface First30Response {
  arrivedAt: string | null;
  rows: { key: string; done: boolean; doneAt: string | null }[];
  done: number;
  total: number;
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Gəlişdən sonra tab: the client's "Almaniyada ilk 30 gün" ticks (GET /admin/journey/cases/:id/first30, case-scope
 * guarded), read only — the client ticks them in the cabinet.
 */
export const First30AdminCard = ({ caseId }: { caseId: string }) => {
  const { t } = useTranslation();
  const { date } = useL10n();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-journey', 'first30', caseId],
    queryFn: async () => (await api.get<First30Response>(`/admin/journey/cases/${caseId}/first30`)).data,
    staleTime: 30_000,
  });
  const anmeldung = data?.rows.find((r) => r.key === 'anmeldung');
  const late = !!data?.arrivedAt && !!anmeldung && !anmeldung.done && Date.now() - new Date(data.arrivedAt).getTime() >= 14 * DAY;
  return (
    <Panel
      title={t('scare.first30.title')}
      icon={MapPin}
      actions={data && <span className="text-xs font-semibold text-ink">{t('scare.first30.progress', { done: data.done, total: data.total })}</span>}
      bodyClassName="p-0"
    >
      {isLoading || !data ? (
        <PanelBodySkeleton rows={2} padded />
      ) : (
        <>
          <div className="space-y-1 px-5 pt-4 text-xs text-muted">
            <p>{t('scare.first30.hint')}</p>
            <p className="font-semibold text-ink">{data.arrivedAt ? t('scare.first30.arrived', { date: date(data.arrivedAt) }) : t('scare.first30.noArrival')}</p>
          </div>
          {late && (
            <p className="mx-5 mt-3 flex gap-2 rounded-lg border border-warning-border bg-warning-bg px-3 py-2 text-xs text-warning-fg">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {t('scare.first30.anmeldungLate')}
            </p>
          )}
          <ul className="mt-2 divide-y divide-line">
            {data.rows.map((r) => (
              <li key={r.key} className="flex items-center gap-3 px-5 py-2 text-sm">
                <span className={clsx('grid size-5 shrink-0 place-items-center rounded-full', r.done ? 'bg-success text-white' : 'border border-line text-transparent')} aria-hidden>
                  <Check className="size-3" strokeWidth={3} />
                </span>
                <span className={clsx('min-w-0 flex-1 truncate', r.done ? 'text-muted' : 'font-medium text-ink')}>{t(`fw.first30.items.${r.key}.title`)}</span>
                <span className={clsx('shrink-0 text-[11px]', r.done ? 'text-success-fg' : 'text-muted')}>
                  {r.done && r.doneAt ? t('scare.first30.done', { date: date(r.doneAt) }) : t('scare.first30.open')}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
};
