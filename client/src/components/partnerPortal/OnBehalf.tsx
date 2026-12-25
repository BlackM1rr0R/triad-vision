import { useRef, useState, type ChangeEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { CalendarCheck, CheckCircle2, Download, FileSignature, Upload } from 'lucide-react';
import { api } from '@/lib/api';
import { useL10n } from '@/lib/l10n';
import { optimizeImage } from '@/lib/imageCompress';
import { Spinner } from '@/components/ui/Spinner';
import { registerCopy } from '@/i18n';
import { pagesPartnerOnBehalf } from '@/i18n/pagesPartnerOnBehalf';
import { downloadFile, portalError, type PartnerCaseDetail } from './api';
import { Section } from './ui';

registerCopy(pagesPartnerOnBehalf);

type OnBehalf = NonNullable<PartnerCaseDetail['onBehalf']>;

/**
 * What the partner does ON BEHALF of an own client (server lib/partnerPortal/onBehalfRoutes.ts): the contract on paper
 * (download to print, upload the scan of the handwritten signature — never an electronic signature in the client's name)
 * and the office-visit time for the payment (confirm / propose another one / book it for the client). Payments are recorded by staff.
 */
const ContractCard = ({ caseId, c }: { caseId: string; c: NonNullable<OnBehalf['contract']> }) => {
  const { t } = useTranslation();
  const { dateTime } = useL10n();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append('file', await optimizeImage(file));
      return (await api.post(`/partner/cases/${caseId}/contract/paper`, fd)).data;
    },
    onSuccess: async () => {
      toast.success(t('partnerOnBehalf.contract.uploaded'));
      await qc.invalidateQueries({ queryKey: ['partner-portal'] });
    },
    onError: (err) => toast.error(portalError(err)),
  });
  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) upload.mutate(f);
  };
  return (
    <div className="space-y-3" data-testid="partner-contract">
      {!c.available ? (
        <p className="text-sm text-muted">{t('partnerOnBehalf.contract.notYet')}</p>
      ) : (
        <>
          <p className="text-sm text-muted">{t('partnerOnBehalf.contract.intro')}</p>
          {c.paper && (
            <p className="flex items-start gap-2 rounded-xl bg-success-bg px-3 py-2.5 text-sm text-success-fg" data-testid="partner-contract-paper">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden /> {t(c.paper.approved ? 'partnerOnBehalf.contract.approved' : 'partnerOnBehalf.contract.waitingTriad', { when: dateTime(c.paper.uploadedAt) })}
            </p>
          )}
          {c.rejected && (
            <p className="rounded-xl bg-danger-bg px-3 py-2.5 text-sm text-danger-fg" data-testid="partner-contract-rejected">
              {c.rejected.reason ? t('partnerOnBehalf.contract.rejected', { reason: c.rejected.reason }) : t('partnerOnBehalf.contract.rejectedNoReason')}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary btn-sm" onClick={() => downloadFile(`/partner/cases/${caseId}/contract/file`, c.fileName ?? 'contract.pdf').catch((err) => toast.error(portalError(err)))}>
              <Download className="size-3.5" aria-hidden /> {t('partnerOnBehalf.contract.download')}
            </button>
            {c.canUploadPaper && (
              <>
                <input ref={input} type="file" className="sr-only" accept="application/pdf,image/jpeg,image/png,image/webp,image/heic" onChange={onPick} tabIndex={-1} aria-hidden />
                <button type="button" className="btn-primary btn-sm" disabled={upload.isPending} onClick={() => input.current?.click()} data-testid="partner-contract-upload">
                  {upload.isPending ? <Spinner className="size-3.5" /> : <Upload className="size-3.5" aria-hidden />} {upload.isPending ? t('partnerOnBehalf.contract.uploading') : t('partnerOnBehalf.contract.uploadPaper')}
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
};

const VisitCard = ({ caseId, v }: { caseId: string; v: NonNullable<OnBehalf['paymentVisit']> }) => {
  const { t } = useTranslation();
  const { dateTime } = useL10n();
  const qc = useQueryClient();
  const [other, setOther] = useState(false);
  const [message, setMessage] = useState('');
  const [slotId, setSlotId] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: ['partner-portal'] });
  const slots = useQuery({
    queryKey: ['partner-portal', 'office-slots'],
    queryFn: async () => (await api.get<{ slots: { id: string; startsAt: string; location: string | null; free: number }[] }>('/partner/office-slots')).data.slots,
    enabled: v.canBook,
  });
  const confirm = useMutation({
    mutationFn: async () => api.post(`/partner/cases/${caseId}/payment-visit/confirm`),
    onSuccess: async () => {
      toast.success(t('partnerOnBehalf.visit.confirmedToast'));
      await refresh();
    },
    onError: (err) => toast.error(portalError(err)),
  });
  const propose = useMutation({
    mutationFn: async () => api.post(`/partner/cases/${caseId}/payment-visit/propose-other`, { message: message.trim() || undefined }),
    onSuccess: async () => {
      toast.success(t('partnerOnBehalf.visit.otherToast'));
      setOther(false);
      setMessage('');
      await refresh();
    },
    onError: (err) => toast.error(portalError(err)),
  });
  const book = useMutation({
    mutationFn: async () => api.post(`/partner/cases/${caseId}/payment-visit`, { slotId }),
    onSuccess: async () => {
      toast.success(t('partnerOnBehalf.visit.booked'));
      setSlotId('');
      await refresh();
    },
    onError: (err) => toast.error(portalError(err)),
  });
  if (v.paid) return <p className="text-sm text-success-fg">{t('partnerOnBehalf.visit.paid')}</p>;
  return (
    <div className="space-y-3" data-testid="partner-payment-visit">
      <p className="text-sm text-muted">{t('partnerOnBehalf.visit.intro')}</p>
      {v.visit ? (
        <>
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
            <CalendarCheck className="size-4 text-primary" aria-hidden /> {t('partnerOnBehalf.visit.when', { when: dateTime(v.visit.startsAt) })}
            {v.visit.location && <span className="font-normal text-muted">· {v.visit.location}</span>}
            {v.visit.confirmed && (
              <span className="badge bg-success-bg text-success-fg" data-testid="partner-visit-confirmed">
                {t('partnerOnBehalf.visit.confirmed')}
              </span>
            )}
          </p>
          {!v.visit.confirmed && !other && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primary btn-sm" disabled={confirm.isPending} onClick={() => confirm.mutate()} data-testid="partner-visit-confirm">
                {confirm.isPending ? <Spinner className="size-3.5" /> : <CheckCircle2 className="size-3.5" aria-hidden />} {t('partnerOnBehalf.visit.confirm')}
              </button>
              <button type="button" className="btn-secondary btn-sm" onClick={() => setOther(true)}>
                {t('partnerOnBehalf.visit.other')}
              </button>
            </div>
          )}
          {other && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-muted" htmlFor="visit-other-msg">
                {t('partnerOnBehalf.visit.otherMessage')}
              </label>
              <textarea id="visit-other-msg" className="input min-h-20 w-full" maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-primary btn-sm" disabled={propose.isPending} onClick={() => propose.mutate()}>
                  {propose.isPending && <Spinner className="size-3.5" />} {t('partnerOnBehalf.visit.otherSend')}
                </button>
                <button type="button" className="btn-ghost btn-sm" onClick={() => setOther(false)}>
                  {t('partnerOnBehalf.visit.cancel')}
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <p className="text-sm text-muted">{t('partnerOnBehalf.visit.none')}</p>
          {v.canBook &&
            (slots.isLoading ? (
              <Spinner className="size-4" />
            ) : !slots.data?.length ? (
              <p className="text-sm text-muted">{t('partnerOnBehalf.visit.noSlots')}</p>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <select className="input w-full sm:w-auto" aria-label={t('partnerOnBehalf.visit.pick')} value={slotId} onChange={(e) => setSlotId(e.target.value)}>
                  <option value="">{t('partnerOnBehalf.visit.pick')}</option>
                  {slots.data.slice(0, 80).map((s) => (
                    <option key={s.id} value={s.id}>
                      {dateTime(s.startsAt)}
                    </option>
                  ))}
                </select>
                <button type="button" className="btn-primary btn-sm" disabled={!slotId || book.isPending} onClick={() => book.mutate()}>
                  {book.isPending && <Spinner className="size-3.5" />} {t('partnerOnBehalf.visit.book')}
                </button>
              </div>
            ))}
        </>
      )}
    </div>
  );
};

export function OnBehalfPanel({ c }: { c: PartnerCaseDetail }) {
  const { t } = useTranslation();
  const o = c.onBehalf;
  if (!o || (!o.contract && !o.paymentVisit)) return null;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {o.contract && (
        <Section title={t('partnerOnBehalf.contract.title')} icon={FileSignature}>
          <ContractCard caseId={c.id} c={o.contract} />
        </Section>
      )}
      {o.paymentVisit && (
        <Section title={t('partnerOnBehalf.visit.title')} icon={CalendarCheck}>
          <VisitCard caseId={c.id} v={o.paymentVisit} />
        </Section>
      )}
    </div>
  );
}
