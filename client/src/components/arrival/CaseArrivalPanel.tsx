import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { CheckCircle2, ExternalLink, MapPin, PlaneLanding, Send, Trash2 } from 'lucide-react';
import { api, errorCode } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { pagesArrival } from '@/i18n/pagesArrival';
import { pagesArrivalAddress } from '@/i18n/pagesArrivalAddress';
import { Spinner } from '@/components/ui/Spinner';
import { ArrivalStatusPill, ArrivalTimeline, useArrivalError, useArrivalFormat, type ArrivalAddress, type StaffArrivalPlan } from './shared';

registerCopy(pagesArrival);
registerCopy(pagesArrivalAddress);

const EMPTY = { street: '', postalCode: '', city: '', contactName: '', contactPhone: '', note: '', mapsUrl: '', message: '' };
const toForm = (a: ArrivalAddress | null) => ({ ...EMPTY, ...(a ? { street: a.street, postalCode: a.postalCode, city: a.city, contactName: a.contactName ?? '', contactPhone: a.contactPhone ?? '', note: a.note ?? '', mapsUrl: a.mapsUrl ?? '' } : {}) });

/**
 * Case page → "Gəlişdən sonra": the client's arrival plan (approve / ask for changes / mark arrived) and the German
 * address staff enter for the client. Uses /api/admin/arrivals/:caseId (the same endpoints as the arrivals list).
 */
export function CaseArrivalPanel({ caseId }: { caseId: string }) {
  const { t } = useTranslation();
  const f = useArrivalFormat();
  const qc = useQueryClient();
  const onError = useArrivalError();
  const key = ['admin-arrivals', 'detail', caseId] as const;
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      try {
        return (await api.get<{ plan: StaffArrivalPlan }>(`/admin/arrivals/${caseId}`)).data.plan;
      } catch (e) {
        if (errorCode(e) === 'PLAN_NOT_FOUND') return null;
        throw e;
      }
    },
  });
  const plan = q.data ?? null;
  const [form, setForm] = useState(EMPTY);
  const [changes, setChanges] = useState<string | null>(null);
  useEffect(() => setForm(toForm(plan?.address ?? null)), [plan?.address, plan?.addressAt]);
  const set = (k: keyof typeof EMPTY, v: string) => setForm((s) => ({ ...s, [k]: v }));
  const done = (p: StaffArrivalPlan) => {
    qc.setQueryData(key, p);
    void qc.invalidateQueries({ queryKey: ['admin-arrivals'], predicate: (x) => x.queryKey[1] !== 'detail' });
    void qc.invalidateQueries({ queryKey: ['my-work'] });
  };
  const onErr = (e: unknown) => {
    const code = errorCode(e);
    const known = ['INVALID_POSTAL_CODE', 'INVALID_MAPS_URL', 'VALIDATION'];
    if (code && known.includes(code)) toast.error(t(`arrival2.caseAdmin.errors.${code}`));
    else onError(e);
  };

  const status = useMutation({
    mutationFn: async (v: { status: 'CONFIRMED' | 'COMPLETED' | 'DRAFT'; note?: string }) => (await api.patch<{ plan: StaffArrivalPlan }>(`/admin/arrivals/${caseId}`, { status: v.status, ...(v.note ? { note: v.note } : {}) })).data.plan,
    onSuccess: (p, v) => {
      done(p);
      setChanges(null);
      toast.success(v.status === 'DRAFT' ? t('arrival2.caseAdmin.sentBack') : t('arrival2.caseAdmin.approved'));
    },
    onError: onErr,
  });
  const saveAddress = useMutation({
    mutationFn: async () =>
      (
        await api.put<{ plan: StaffArrivalPlan }>(`/admin/arrivals/${caseId}/address`, {
          street: form.street,
          postalCode: form.postalCode,
          city: form.city,
          contactName: form.contactName || null,
          contactPhone: form.contactPhone || null,
          note: form.note || null,
          mapsUrl: form.mapsUrl || null,
          message: form.message || null,
        })
      ).data.plan,
    onSuccess: (p) => {
      done(p);
      set('message', '');
      toast.success(t('arrival2.caseAdmin.saved'));
    },
    onError: onErr,
  });
  const removeAddress = useMutation({
    mutationFn: async () => (await api.delete<{ plan: StaffArrivalPlan }>(`/admin/arrivals/${caseId}/address`)).data.plan,
    onSuccess: (p) => {
      done(p);
      toast.success(t('arrival2.caseAdmin.removed'));
    },
    onError: onErr,
  });

  const busy = status.isPending || saveAddress.isPending || removeAddress.isPending;
  const canSave = form.street.trim().length >= 3 && /^\d{5}$/.test(form.postalCode.trim()) && form.city.trim().length >= 2;
  const input = (k: keyof typeof EMPTY, label: string, extra: { max?: number; mode?: 'numeric' | 'tel' | 'url' } = {}) => (
    <label className="block">
      <span className="label">{label}</span>
      <input className="input" maxLength={extra.max ?? 160} inputMode={extra.mode} value={form[k]} onChange={(e) => set(k, e.target.value)} />
    </label>
  );

  return (
    <section id="case-arrival" className="card space-y-4 p-4 sm:p-5" aria-labelledby="case-arrival-title">
      <div className="flex flex-wrap items-center gap-2">
        <PlaneLanding className="size-5 text-link" aria-hidden />
        <h3 id="case-arrival-title" className="flex-1 font-semibold text-ink">
          {t('arrival2.caseAdmin.title')}
        </h3>
        {plan && <ArrivalStatusPill status={plan.status} />}
        {plan && (
          <Link to={`/admin/arrivals/${caseId}`} className="inline-flex items-center gap-1 text-xs font-semibold text-link hover:underline" title={t('arrival2.caseAdmin.fullPlan')}>
            <ExternalLink className="size-3.5" aria-hidden /> {t('arrival2.caseAdmin.fullPlan')}
          </Link>
        )}
      </div>

      {q.isLoading ? (
        <Spinner className="size-5" />
      ) : (
        <>
          {plan ? (
            <div className="space-y-3">
              <ArrivalTimeline status={plan.status} />
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-muted">{t('arrival2.caseAdmin.arrival')}</dt>
                  <dd className="font-medium text-ink">{f.arrival(plan.arrivalTime, plan.arrivalHasTime) ?? '—'}</dd>
                </div>
                {plan.clientNote && (
                  <div>
                    <dt className="text-muted">{t('arrival2.caseAdmin.clientNote')}</dt>
                    <dd className="whitespace-pre-line text-ink">{plan.clientNote}</dd>
                  </div>
                )}
              </dl>
              <div className="flex flex-wrap gap-2">
                {(plan.status === 'SUBMITTED' || plan.status === 'DRAFT') && (
                  <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={() => status.mutate({ status: 'CONFIRMED' })}>
                    {status.isPending ? <Spinner className="size-4" /> : <CheckCircle2 className="size-4" aria-hidden />} {t('arrival2.caseAdmin.approve')}
                  </button>
                )}
                {plan.status === 'SUBMITTED' && (
                  <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => setChanges(changes === null ? '' : null)}>
                    {t('arrival2.caseAdmin.requestChanges')}
                  </button>
                )}
                {(plan.status === 'SUBMITTED' || plan.status === 'CONFIRMED') && (
                  <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => status.mutate({ status: 'COMPLETED' })}>
                    <PlaneLanding className="size-4 text-link" aria-hidden /> {t('arrival2.caseAdmin.complete')}
                  </button>
                )}
              </div>
              {changes !== null && (
                <div className="space-y-2 rounded-xl bg-sunken p-3">
                  <label className="block">
                    <span className="label">{t('arrival2.caseAdmin.changesNote')}</span>
                    <textarea className="input min-h-16" maxLength={1000} value={changes} onChange={(e) => setChanges(e.target.value)} />
                  </label>
                  <button type="button" className="btn-primary btn-sm" disabled={busy || !changes.trim()} onClick={() => status.mutate({ status: 'DRAFT', note: changes.trim() })}>
                    <Send className="size-4" aria-hidden /> {t('arrival2.caseAdmin.changesSend')}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted">{t('arrival2.caseAdmin.notSent')}</p>
          )}

          <div className="space-y-3 border-t border-line pt-4">
            <h4 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <MapPin className="size-4 text-link" aria-hidden /> {t('arrival2.caseAdmin.addressTitle')}
            </h4>
            <p className="text-xs text-muted">{t('arrival2.caseAdmin.addressHint')}</p>
            <div className="grid gap-3 sm:grid-cols-6">
              <div className="sm:col-span-6">{input('street', `${t('arrival2.caseAdmin.street')} *`)}</div>
              <div className="sm:col-span-2">{input('postalCode', `${t('arrival2.caseAdmin.postalCode')} *`, { max: 5, mode: 'numeric' })}</div>
              <div className="sm:col-span-4">{input('city', `${t('arrival2.caseAdmin.city')} *`, { max: 80 })}</div>
              <div className="sm:col-span-3">{input('contactName', t('arrival2.caseAdmin.contactName'), { max: 120 })}</div>
              <div className="sm:col-span-3">{input('contactPhone', t('arrival2.caseAdmin.contactPhone'), { max: 40, mode: 'tel' })}</div>
              <div className="sm:col-span-6">{input('note', t('arrival2.caseAdmin.note'), { max: 1000 })}</div>
              <div className="sm:col-span-6">{input('mapsUrl', t('arrival2.caseAdmin.mapsUrl'), { max: 500, mode: 'url' })}</div>
              <div className="sm:col-span-6">{input('message', t('arrival2.caseAdmin.message'), { max: 1000 })}</div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primary btn-sm" disabled={busy || !canSave} onClick={() => saveAddress.mutate()}>
                {saveAddress.isPending && <Spinner className="size-4" />} {t('arrival2.caseAdmin.save')}
              </button>
              {plan?.address && (
                <button type="button" className="btn-sm inline-flex items-center gap-1.5 rounded-lg px-3 font-semibold text-danger-fg hover:bg-danger-bg" disabled={busy} onClick={() => removeAddress.mutate()}>
                  <Trash2 className="size-4" aria-hidden /> {t('arrival2.caseAdmin.remove')}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export default CaseArrivalPanel;
