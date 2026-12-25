import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { BadgeCheck, CalendarCheck, CheckCircle2, Clock, CreditCard, FileText, FileUp, Hourglass, MapPin, Phone, Store, Truck } from 'lucide-react';
import { CODE95_TZ, apptTz, fmtAppointment } from '@/lib/appointmentTz';
import { api, fileUrl } from '@/lib/api';
import { useBrand } from '@/lib/brand';
import { useL10n } from '@/lib/l10n';
import { registerCopy } from '@/i18n';
import { pagesCode95 } from '@/i18n/pagesCode95';
import { pagesClientProcess } from '@/i18n/pagesClientProcess';
import { cpKeys } from '@/components/clientProcess/api';
import { SlotPicker } from '@/components/clientProcess/PortalOfficeVisits';
import { useConfirm } from '@/components/ui/ConfirmHost';
import { code95Keys, useClientCode95, useCode95Error, type Code95View, type TruckDoc } from './api';

registerCopy(pagesCode95);
registerCopy(pagesClientProcess);

/**
 * "Cod 95 müraciəti" in the client cabinet (case APPROVED, truck driver; separate from the arrival plan):
 * explanation → "Müraciət et" → payment (online placeholder → office visit with the reason "code95", like the
 * payment card after the Əmək müqaviləsi) → the appointment in Lithuania with a countdown → done.
 * Server: /api/code95 (lib/code95).
 */
export const ClientCode95Card = ({ caseId }: { caseId: string }) => {
  const { t, i18n } = useTranslation();
  const { dateTime } = useL10n();
  const brand = useBrand();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const onError = useCode95Error('code95');
  const [mode, setMode] = useState<'online' | 'office' | null>(null);
  const [slotId, setSlotId] = useState<string | null>(null);
  const { data: v } = useClientCode95(caseId);

  const done = (next?: Code95View) => {
    if (next) qc.setQueryData(code95Keys.client(caseId), next);
    else void qc.invalidateQueries({ queryKey: code95Keys.client(caseId) });
  };
  const request = useMutation({
    mutationFn: async () => (await api.post<{ code95: Code95View }>(`/code95/cases/${caseId}/request`)).data.code95,
    onSuccess: (next) => {
      toast.success(t('code95.applied'));
      done(next);
    },
    onError,
  });
  const book = useMutation({
    mutationFn: async () => (await api.post<{ code95: Code95View }>(`/code95/cases/${caseId}/visit`, { slotId })).data.code95,
    onSuccess: (next) => {
      toast.success(t('cp.office.booked'));
      setMode(null);
      setSlotId(null);
      done(next);
      void qc.invalidateQueries({ queryKey: cpKeys.visits(caseId) });
      void qc.invalidateQueries({ queryKey: cpKeys.officeSlots });
    },
    onError: (e) => {
      onError(e);
      void qc.invalidateQueries({ queryKey: cpKeys.officeSlots });
    },
  });
  const withdraw = useMutation({
    mutationFn: async () => (await api.post<{ code95: Code95View }>(`/code95/cases/${caseId}/cancel`)).data.code95,
    onSuccess: (next) => {
      toast.success(t('code95.withdrawn'));
      done(next);
    },
    onError,
  });

  if (!v?.visible) return null;
  const a = v.application;
  const busy = request.isPending || book.isPending || withdraw.isPending;

  const head = (
    <h2 id="code95-title" className="flex items-center gap-2 text-lg font-semibold text-ink">
      <Truck className="size-5 text-primary" aria-hidden /> {t('code95.title')}
      {a && <span className="ml-auto rounded-full bg-sunken px-2.5 py-0.5 text-xs font-semibold text-muted" data-testid="code95-status">{t(`code95.status.${a.status}`)}</span>}
    </h2>
  );

  const body = (() => {
    if (!a || a.status === 'CANCELLED') {
      return (
        <>
          {a && <p className="mt-2 text-sm text-muted">{t('code95.cancelled')}</p>}
          <p className="mt-2 text-sm text-ink/80">{t('code95.intro')}</p>
          <p className="mt-2 text-sm text-muted">{t('code95.steps')}</p>
          {v.eligible && (
            <button type="button" className="btn-primary mt-4 w-full sm:w-auto" disabled={busy} onClick={() => request.mutate()}>
              {a ? t('code95.applyAgain') : t('code95.apply')}
            </button>
          )}
        </>
      );
    }
    if (a.status === 'REQUESTED' || a.status === 'PAYMENT_DUE') {
      const address = v.visit?.location ?? '';
      return (
        <>
          <p className="mt-2 text-sm text-muted">{t('code95.payText')}</p>
          {v.visit ? (
            <div className="mt-4 space-y-1.5 rounded-xl border border-line bg-sunken p-4 text-sm" data-testid="code95-visit">
              {/* Like the payment visit after the Əmək müqaviləsi: "Gözləyir" until staff confirm the time. */}
              {v.visit.confirmed ? (
                <p className="flex items-center gap-2 font-semibold text-success-fg" data-testid="code95-visit-confirmed">
                  <CheckCircle2 className="size-4" aria-hidden /> {t('code95.visitConfirmed', { when: dateTime(v.visit.startsAt) })}
                </p>
              ) : (
                <>
                  <p className="flex items-center gap-2 font-semibold text-ink">
                    <CalendarCheck className="size-4 text-primary" aria-hidden /> {t('code95.booked', { when: dateTime(v.visit.startsAt) })}
                  </p>
                  <p className="flex items-center gap-2 text-warning-fg" data-testid="code95-visit-pending">
                    <Clock className="size-4 shrink-0" aria-hidden /> {t('code95.visitPending')}
                  </p>
                </>
              )}
              {address && (
                <p className="flex items-center gap-2 text-muted">
                  <MapPin className="size-4 shrink-0" aria-hidden /> {t('code95.address', { address })}
                </p>
              )}
              <p className="flex items-center gap-2 text-muted">
                <Phone className="size-4 shrink-0" aria-hidden /> {t('code95.phone', { phone: brand.phone })}
              </p>
            </div>
          ) : (
            <>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className="btn-secondary w-full sm:w-auto" aria-pressed={mode === 'online'} onClick={() => setMode('online')}>
                  <CreditCard className="size-4" aria-hidden /> {t('code95.online')}
                </button>
                <button type="button" className="btn-primary w-full sm:w-auto" aria-pressed={mode === 'office'} onClick={() => setMode('office')}>
                  <Store className="size-4" aria-hidden /> {t('code95.office')}
                </button>
              </div>
              {mode === 'online' && (
                <div className="mt-4 rounded-xl border border-info-border bg-info-bg p-4 text-sm text-info-fg" role="status">
                  <p>{t('code95.onlineSoon')}</p>
                  <button type="button" className="btn-primary btn-sm mt-3" onClick={() => setMode('office')}>
                    <Store className="size-4" aria-hidden /> {t('code95.office')}
                  </button>
                </div>
              )}
              {mode === 'office' && (
                <form
                  className="mt-4 space-y-3 rounded-xl border border-line p-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (slotId) book.mutate();
                  }}
                >
                  <p className="label">{t('code95.pick')}</p>
                  <SlotPicker selected={slotId} onPick={setSlotId} />
                  <p className="flex items-center gap-2 text-xs text-muted">
                    <Phone className="size-3.5 shrink-0" aria-hidden /> {t('code95.phone', { phone: brand.phone })}
                  </p>
                  <button type="submit" className="btn-primary w-full sm:w-auto" disabled={!slotId || busy}>
                    {t('code95.confirm')}
                  </button>
                </form>
              )}
            </>
          )}
          {!a.mandatory && (
            <button
              type="button"
              className="mt-4 text-sm font-semibold text-muted underline underline-offset-2 hover:text-danger-fg"
              disabled={busy}
              onClick={async () => {
                if (await confirm({ message: t('code95.withdrawConfirm'), confirmLabel: t('code95.withdraw') })) withdraw.mutate();
              }}
            >
              {t('code95.withdraw')}
            </button>
          )}
        </>
      );
    }
    if (a.status === 'PAID') {
      return (
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-success-border bg-success-bg p-4 text-sm text-success-fg" data-testid="code95-paid">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('code95.paid')}
        </p>
      );
    }
    if (a.status === 'SCHEDULED' && a.appointmentAt) {
      return (
        <div className="mt-3 space-y-3" data-testid="code95-appointment">
          <p className="text-sm font-semibold text-ink">{t('code95.scheduledTitle')}</p>
          <dl className="grid gap-2 rounded-xl border border-line bg-sunken p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted">{t('code95.when')}</dt>
              <dd className="font-semibold text-ink">{fmtAppointment(a.appointmentAt, apptTz(a.appointmentTz, CODE95_TZ), i18n.language)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t('code95.place')}</dt>
              <dd className="font-semibold text-ink">{a.appointmentPlace}</dd>
            </div>
            {a.appointmentNote && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted">{t('code95.note')}</dt>
                <dd className="whitespace-pre-line text-ink/80">{a.appointmentNote}</dd>
              </div>
            )}
          </dl>
          <p className="flex items-center gap-2 text-sm font-semibold text-link">
            <Hourglass className="size-4" aria-hidden /> {a.passed ? t('code95.passed') : a.daysLeft ? t('code95.daysLeft', { count: a.daysLeft }) : t('code95.today')}
          </p>
          {v.files.length > 0 && (
            <div>
              <p className="label">{t('code95.files')}</p>
              <ul className="space-y-1">
                {v.files.map((f) => (
                  <li key={f.id}>
                    <a href={fileUrl(f.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-link underline underline-offset-2">
                      <FileText className="size-4" aria-hidden /> {f.name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      );
    }
    // COMPLETED
    return (
      <div className="mt-3 space-y-2 rounded-xl border border-success-border bg-success-bg p-4 text-sm text-success-fg" data-testid="code95-completed">
        <p className="flex items-center gap-2 font-semibold">
          <CheckCircle2 className="size-4" aria-hidden /> {t('code95.completed')}
        </p>
        {a.certificateDocumentId && (
          <a href={fileUrl(a.certificateDocumentId)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 font-semibold underline underline-offset-2">
            <FileText className="size-4" aria-hidden /> {t('code95.certificate')}
          </a>
        )}
      </div>
    );
  })();

  return (
    <>
      <section id="code95" className="card scroll-mt-24 p-5 sm:p-6" aria-labelledby="code95-title" data-testid="code95-card">
        {head}
        {v.skipped && (!a || a.status === 'CANCELLED') ? <p className="mt-2 text-sm text-muted">{t('code95.skipped')}</p> : body}
      </section>
      {/* After the visa, Cod 95 first, then ADR / Taxo kartı (optional), then the arrival plan (server lib/code95/gate). */}
      {v.eligible && v.truckDocs && <TruckDocsCard caseId={caseId} docs={v.truckDocs} ok={!!v.truckDocsOk} onDone={done} />}
    </>
  );
};

export default ClientCode95Card;

/** "ADR / Taxo kartı" (optional uploads after the visa); staff mark the step OK, then the arrival plan opens. */
const TruckDocsCard = ({ caseId, docs, ok, onDone }: { caseId: string; docs: TruckDoc[]; ok: boolean; onDone: (next?: Code95View) => void }) => {
  const { t } = useTranslation();
  const { tr } = useL10n();
  const onError = useCode95Error('code95');
  const upload = useMutation({
    mutationFn: async ({ key, file }: { key: TruckDoc['key']; file: File }) => {
      const fd = new FormData();
      fd.append('key', key);
      fd.append('file', file);
      return (await api.post<{ code95: Code95View }>(`/code95/cases/${caseId}/truck-docs`, fd)).data.code95;
    },
    onSuccess: (next) => {
      toast.success(t('code95.truck.uploaded'));
      onDone(next);
    },
    onError,
  });
  return (
    <section id="truck-docs" className="card scroll-mt-24 p-5 sm:p-6" aria-labelledby="truck-docs-title" data-testid="truck-docs-card">
      <h2 id="truck-docs-title" className="flex items-center gap-2 text-lg font-semibold text-ink">
        <BadgeCheck className="size-5 text-primary" aria-hidden /> {t('code95.truck.title')}
      </h2>
      {ok ? (
        <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-success-fg" data-testid="truck-docs-ok">
          <CheckCircle2 className="size-4" aria-hidden /> {t('code95.truck.ok')}
        </p>
      ) : (
        <p className="mt-2 text-sm text-muted">{t('code95.truck.intro')}</p>
      )}
      <ul className="mt-3 divide-y divide-line rounded-xl border border-line">
        {docs.map((d) => (
          <li key={d.key} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">{tr(d.title)}</p>
              <p className="text-xs text-muted">{t(`code95.truck.status.${d.status}`)}</p>
            </div>
            {d.status !== 'ACCEPTED' && !ok && (
              <label className="btn-secondary btn-sm w-full cursor-pointer sm:w-auto">
                <FileUp className="size-4" aria-hidden /> {t('code95.truck.upload')}
                <input
                  type="file"
                  className="sr-only"
                  accept="application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
                  disabled={upload.isPending}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) upload.mutate({ key: d.key, file });
                    e.target.value = '';
                  }}
                />
              </label>
            )}
          </li>
        ))}
      </ul>
      {!ok && docs.some((d) => d.status === 'PENDING') && <p className="mt-2 text-xs text-muted">{t('code95.truck.waiting')}</p>}
    </section>
  );
};
