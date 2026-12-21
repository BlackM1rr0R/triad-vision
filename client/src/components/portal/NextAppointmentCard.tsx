import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { CalendarDays, CalendarPlus, MapPin } from 'lucide-react';
import { api } from '@/lib/api';
import { useL10n } from '@/lib/l10n';
import { registerCopy } from '@/i18n';
import { pagesCabinetUi } from '@/i18n/pagesCabinetUi';
import { cpKeys, type OfficeVisit } from '@/components/clientProcess/api'; // also registers the cp.* copy (visit reasons)
import { Skeleton } from '@/components/ui/Skeleton';
import { AppointmentWidget, WidgetTitle } from './Dashboard';
import type { ActiveCase } from './accountTypes';

registerCopy(pagesCabinetUi);

/**
 * Cabinet home: the client's next appointment — whichever comes first of the embassy appointment (from the overview)
 * and a booked visit to our office (the list the case page shows). Nothing booked: one friendly line, and while the
 * case is open the way to book an office visit.
 */
export function NextAppointmentCard({ c }: { c: ActiveCase }) {
  const { t } = useTranslation();
  const { date } = useL10n();
  const visits = useQuery({
    queryKey: cpKeys.visits(c.id),
    queryFn: async () => (await api.get<{ visits: OfficeVisit[] }>('/client-process/office/visits', { params: { caseId: c.id } })).data.visits,
    staleTime: 30_000,
    retry: false,
  });
  const now = Date.now();
  const visit = (visits.data ?? [])
    .filter((v) => v.status === 'BOOKED' && new Date(v.endsAt).getTime() > now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  const embassyAt = c.appointment ? new Date(c.appointment.at).getTime() : 0;
  if (embassyAt > now && (!visit || embassyAt <= new Date(visit.startsAt).getTime())) return <AppointmentWidget c={c} />;

  const officeHref = `/account/cases/${c.id}?tab=other#office-visits`;
  const closed = ['APPROVED', 'REJECTED', 'CANCELLED'].includes(c.status);
  return (
    <section className="card card-pad flex flex-col" aria-labelledby="next-appt-title" data-testid="next-appointment">
      <WidgetTitle icon={CalendarDays} id="next-appt-title">
        {t('cabUi.appt.title')}
      </WidgetTitle>
      {visits.isLoading ? (
        <Skeleton className="mt-4 h-16 w-full" rounded="xl" />
      ) : visit ? (
        <>
          <div className="mt-4 text-sm">
            <p className="font-semibold text-ink">{t('cabUi.appt.office')}</p>
            <p className="mt-1 text-ink">
              <time dateTime={visit.startsAt}>{date(visit.startsAt, { dateStyle: 'full', timeStyle: 'short' })}</time>
            </p>
            <p className="mt-1 text-muted">{t(`cp.office.reasons.${visit.reason}`)}</p>
            {visit.location && (
              <p className="mt-1 flex items-start gap-1.5 break-words text-muted">
                <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                {visit.location}
              </p>
            )}
          </div>
          <Link to={officeHref} className="btn-secondary btn-sm mt-4 min-h-11 self-start">
            {t('cabUi.appt.open')}
          </Link>
        </>
      ) : (
        <>
          {/* A failed request is not "no appointment": then only the way to the visits stays. */}
          {!visits.isError && <p className="mt-4 text-sm leading-relaxed text-muted">{t('cabUi.appt.empty')}</p>}
          {!closed && (
            <Link to={officeHref} className="btn-secondary btn-sm mt-4 min-h-11 self-start">
              <CalendarPlus className="size-4" aria-hidden />
              {t(visits.isError ? 'cabUi.appt.open' : 'cabUi.appt.book')}
            </Link>
          )}
        </>
      )}
    </section>
  );
}
