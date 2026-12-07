import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Truck } from 'lucide-react';
import { api } from '@/lib/api';
import { useL10n } from '@/lib/l10n';
import { registerCopy } from '@/i18n';
import { pagesCode95 } from '@/i18n/pagesCode95';
import { code95Keys, type Code95Status } from './api';

registerCopy(pagesCode95);

interface PartnerCode95 {
  visible: boolean;
  application: { status: Code95Status; appointmentAt: string | null; appointmentPlace: string | null; daysLeft: number | null; completedAt: string | null } | null;
  visit: { startsAt: string } | null;
}

/** Referrer cabinet (read-only): the Cod 95 status of an own client after the visa. Server: GET /api/partner/cases/:id/code95. */
export const ReferrerCode95Status = ({ caseId }: { caseId: string }) => {
  const { t } = useTranslation();
  const { dateTime } = useL10n();
  const { data } = useQuery({
    queryKey: code95Keys.partner(caseId),
    queryFn: async () => (await api.get<{ code95: PartnerCode95 }>(`/partner/cases/${caseId}/code95`)).data.code95,
    staleTime: 30_000,
    retry: false,
  });
  if (!data?.visible) return null;
  const a = data.application;
  return (
    <div className="mt-3 rounded-xl border border-line bg-sunken px-4 py-3 text-sm" data-testid="referrer-code95">
      <p className="flex items-center gap-2 font-semibold text-ink">
        <Truck className="size-4 text-primary" aria-hidden /> {t('code95.referrer.title')}
        {a && <span className="ml-auto text-xs font-semibold text-muted">{t(`code95.status.${a.status}`)}</span>}
      </p>
      {!a && <p className="mt-1 text-muted">{t('code95.referrer.none')}</p>}
      {data.visit && <p className="mt-1 text-muted">{t('code95.referrer.visit', { when: dateTime(data.visit.startsAt) })}</p>}
      {a?.status === 'SCHEDULED' && a.appointmentAt && (
        <p className="mt-1 text-ink">
          {t('code95.scheduledTitle')}: {dateTime(a.appointmentAt)}
          {a.appointmentPlace ? `, ${a.appointmentPlace}` : ''}
          {a.daysLeft ? ` · ${t('code95.daysLeft', { count: a.daysLeft })}` : ''}
        </p>
      )}
    </div>
  );
};

export default ReferrerCode95Status;
