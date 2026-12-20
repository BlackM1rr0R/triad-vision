import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { CalendarCheck2, CalendarClock, MapPin, Video } from 'lucide-react';
import { api } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { pagesPartnerFirms } from '@/i18n/pagesPartnerFirms';
import { Spinner } from '@/components/ui/Spinner';
import { firmError, fmtBerlin, fmtLocal, type FirmInterview } from './shared';

registerCopy(pagesPartnerFirms);

/**
 * Cabinet (/account/interviews): interview times proposed by German partner firms (server lib/partnerFirms). The
 * candidate picks one; booked interviews show the time (German + own time) and the video link / address. The firm's
 * name is never shown (the employer is revealed later in the process). Renders nothing without proposals.
 */
export const PartnerInterviewsCard = () => {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['account', 'partner-interviews'], queryFn: async () => (await api.get<{ items: FirmInterview[] }>('/account/partner-interviews')).data.items });
  const pick = useMutation({
    mutationFn: async (v: { id: string; startsAt: string }) => api.post(`/account/partner-interviews/${encodeURIComponent(v.id)}/pick`, { startsAt: v.startsAt }),
    onSuccess: () => {
      toast.success(t('partnerFirms.cabinet.picked'));
      void qc.invalidateQueries({ queryKey: ['account', 'partner-interviews'] });
    },
    onError: (e) => toast.error(firmError(t, e)),
  });
  const items = (q.data ?? []).filter((i) => i.status !== 'CANCELLED' || (i.startsAt && new Date(i.startsAt).getTime() > Date.now()));
  if (!items.length) return null;
  const lang = i18n.language;
  return (
    <section aria-labelledby="partner-interviews-h">
      <h3 id="partner-interviews-h" className="mb-1 text-sm font-semibold text-ink">
        {t('partnerFirms.cabinet.title')}
      </h3>
      <p className="mb-3 text-xs text-muted">{t('partnerFirms.cabinet.intro')}</p>
      <ul className="grid gap-4 lg:grid-cols-2">
        {items.map((i) => (
          <li key={i.id} className="card flex flex-col gap-3 border-brand-200 p-4 sm:p-5">
            <p className="flex items-center gap-2 font-display text-base font-bold text-navy-900">
              {i.mode === 'VIDEO' ? <Video className="size-4" aria-hidden /> : <MapPin className="size-4" aria-hidden />}
              {t(`partnerFirms.cabinet.modes.${i.mode}`)} · {t('partnerFirms.cabinet.minutes', { count: i.minutes })}
            </p>
            {i.note && <p className="text-sm whitespace-pre-line text-ink">{i.note}</p>}
            {i.status === 'OPEN' && (
              <ul className="flex flex-col gap-2">
                {i.slots
                  .filter((s) => new Date(s).getTime() > Date.now())
                  .map((s) => (
                    <li key={s} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-2.5">
                      <span className="text-sm">
                        <span className="block font-semibold text-ink">
                          {fmtBerlin(s, lang)} <span className="font-normal text-muted">({t('partnerFirms.cabinet.berlin')})</span>
                        </span>
                        <span className="text-xs text-muted">{t('partnerFirms.cabinet.local', { time: fmtLocal(s, lang) })}</span>
                      </span>
                      <button type="button" className="btn-primary btn-sm" disabled={pick.isPending} onClick={() => pick.mutate({ id: i.id, startsAt: s })}>
                        {pick.isPending && pick.variables?.startsAt === s ? <Spinner className="size-3.5" /> : <CalendarClock className="size-3.5" aria-hidden />} {t('partnerFirms.cabinet.pick')}
                      </button>
                    </li>
                  ))}
              </ul>
            )}
            {i.status === 'BOOKED' && i.startsAt && (
              <div className="space-y-1 text-sm">
                <p className="flex items-center gap-1.5 font-semibold text-success-fg">
                  <CalendarCheck2 className="size-4" aria-hidden /> {t('partnerFirms.cabinet.booked', { time: `${fmtBerlin(i.startsAt, lang)} (${t('partnerFirms.cabinet.berlin')})` })}
                </p>
                <p className="text-xs text-muted">{t('partnerFirms.cabinet.local', { time: fmtLocal(i.startsAt, lang) })}</p>
                {i.meetingUrl && (
                  <a className="btn-secondary btn-sm mt-1" href={i.meetingUrl} target="_blank" rel="noopener noreferrer">
                    <Video className="size-3.5" aria-hidden /> {t('partnerFirms.cabinet.join')}
                  </a>
                )}
                {i.location && <p className="text-xs text-ink">{t('partnerFirms.cabinet.address', { place: i.location })}</p>}
              </div>
            )}
            {i.status === 'CANCELLED' && <p className="text-sm text-muted">{t('partnerFirms.cabinet.cancelled')}{i.cancelReason ? ` — ${i.cancelReason}` : ''}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
};
