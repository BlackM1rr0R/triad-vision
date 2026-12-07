import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import clsx from 'clsx';
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  BedDouble,
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Home,
  Pencil,
  Plane,
  PlaneLanding,
  RotateCcw,
  Send,
  ExternalLink,
} from 'lucide-react';
import { api } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { WorkerEmployerChecklist } from '@/components/employerExtras/ArrivalChecklist';
import { ArrivalCertificateCard } from '@/components/portal/ArrivalCertificateCard'; // "Welcome to Germany" certificate PDF
import { pagesArrival } from '@/i18n/pagesArrival';
import { usePageTitle } from '@/lib/usePageTitle';
import { useRealtime } from '@/lib/realtime';
import { PageLoader, Spinner } from '@/components/ui/Spinner';
import { Tabs } from '@/components/ui/Tabs';
import { ConfirmDialog } from '@/components/portal/ConfirmDialog';
import { DateField } from '@/components/ui/DateField';
import { pagesArrivalAddress } from '@/i18n/pagesArrivalAddress';
import { BudgetLink } from '@/components/budget/BudgetTeaser';
import { Germany, Success } from '@/components/illustrations';
import {
  ArrivalStatusPill,
  ArrivalTimeline,
  berlinInputToIso,
  isoToBerlinInput,
  personName,
  useArrivalError,
  useArrivalFormat,
  type ArrivalPlan,
} from '@/components/arrival/shared';

registerCopy(pagesArrival);
registerCopy(pagesArrivalAddress);

const LIST_KEY = ['arrival'] as const;

interface Form {
  arrivalDate: string; // YYYY-MM-DD (German local day)
  arrivalTime: string; // HH:MM German local time, '' = only the day is known
  clientNote: string;
}

const toForm = (p: ArrivalPlan): Form => {
  const local = isoToBerlinInput(p.arrivalTime); // YYYY-MM-DDTHH:mm
  return { arrivalDate: local.slice(0, 10), arrivalTime: p.arrivalHasTime ? local.slice(11, 16) : '', clientNote: p.clientNote ?? '' };
};

/** Only the fields that differ from the stored plan (so untouched values are never re-validated). */
const diff = (p: ArrivalPlan, f: Form) => {
  const base = toForm(p);
  const out: Record<string, unknown> = {};
  if (f.arrivalDate !== base.arrivalDate || f.arrivalTime !== base.arrivalTime) {
    // Date only → stored at midday of that day with arrivalHasTime=false; an incomplete date waits until it is valid.
    out.arrivalTime = f.arrivalDate ? berlinInputToIso(`${f.arrivalDate}T${f.arrivalTime || '12:00'}`) : null;
    out.arrivalHasTime = !!f.arrivalTime;
  }
  if (f.clientNote !== base.clientNote) out.clientNote = f.clientNote.trim() || null;
  return out;
};

const STEPS = ['date', 'housing', 'summary'] as const;
type Step = (typeof STEPS)[number];
const STEP_ICON: Record<Step, typeof Plane> = { date: Plane, housing: BedDouble, summary: ClipboardCheck };

// ─── Small building blocks ────────────────────────────────────────────────

const Field = ({ label, children, hint, className }: { label: string; children: ReactNode; hint?: string; className?: string }) => (
  <label className={clsx('block', className)}>
    <span className="label">{label}</span>
    {children}
    {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
  </label>
);

const SummaryRow = ({ label, value }: { label: string; value: ReactNode }) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-2 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium text-ink">{value || <span className="font-normal text-muted italic">{t('arrival.summary.notSet')}</span>}</dd>
    </div>
  );
};

// ─── Address staff entered ────────────────────────────────────────────────

/** "Almaniyadakı ünvanınız": the address staff entered, or a short "will be added" note. */
const AddressCard = ({ plan }: { plan: ArrivalPlan }) => {
  const { t } = useTranslation();
  const a = plan.address;
  return (
    <section className="rounded-2xl border border-line-strong bg-card p-5 shadow-sm" aria-labelledby="arrival-address">
      <h3 id="arrival-address" className="flex items-center gap-2 font-semibold text-ink">
        <Home className="size-5 text-primary" aria-hidden /> {t('arrival2.address.title')}
      </h3>
      {a ? (
        <div className="mt-3 rounded-xl bg-info-bg p-4 text-info-fg">
          <p className="text-base font-semibold">{a.street}</p>
          <p className="text-base font-semibold">
            {a.postalCode} {a.city}
          </p>
          {(a.contactName || a.contactPhone) && (
            <p className="mt-2 text-sm">
              {t('arrival2.address.contact')}: {[a.contactName, a.contactPhone].filter(Boolean).join(' · ')}
            </p>
          )}
          {a.note && <p className="mt-1 text-sm whitespace-pre-line">{a.note}</p>}
          {a.mapsUrl && /^https:\/\//i.test(a.mapsUrl) && (
            <a href={a.mapsUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline">
              <ExternalLink className="size-4" aria-hidden /> {t('arrival2.address.map')}
            </a>
          )}
        </div>
      ) : (
        <p className="mt-2 text-sm text-muted">{t('arrival2.address.waiting')}</p>
      )}
      {plan.handledBy && (
        <p className="mt-3 text-xs text-muted">
          {t('arrival.staff.handler')}: <span className="font-semibold text-ink">{personName(plan.handledBy)}</span>
        </p>
      )}
    </section>
  );
};

// ─── Summary (read-only and the last step) ────────────────────────────────

const PlanSummary = ({ form }: { form: Form }) => {
  const { t } = useTranslation();
  const f = useArrivalFormat();
  const day = form.arrivalDate ? f.day(`${form.arrivalDate}T00:00:00Z`) : null;
  return (
    <div className="rounded-xl border border-line bg-sunken p-4">
      <p className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-muted uppercase">
        <Plane className="size-4" aria-hidden /> {t('arrival2.summary.arrival')}
      </p>
      <dl className="mt-1 divide-y divide-line">
        <SummaryRow label={t('arrival2.date.day')} value={day} />
        <SummaryRow label={t('arrival2.date.time')} value={form.arrivalTime || null} />
      </dl>
    </div>
  );
};

// ─── One plan ─────────────────────────────────────────────────────────────

const PlanView = ({ plan }: { plan: ArrivalPlan }) => {
  const { t } = useTranslation();
  const f = useArrivalFormat();
  const qc = useQueryClient();
  const onError = useArrivalError();
  const [form, setForm] = useState<Form>(() => toForm(plan));
  const [step, setStep] = useState<Step>('date');
  const [editing, setEditing] = useState(plan.status === 'DRAFT');
  const [confirmCancel, setConfirmCancel] = useState(false);

  // Server changes (staff answers, other tab) refresh the form unless the user is typing.
  const [syncedAt, setSyncedAt] = useState(plan.updatedAt);
  useEffect(() => {
    if (plan.updatedAt !== syncedAt) {
      setSyncedAt(plan.updatedAt);
      if (!editing || plan.status !== 'DRAFT') setForm(toForm(plan));
      if (!plan.editable) setEditing(false);
    }
  }, [plan, syncedAt, editing]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((s) => ({ ...s, [k]: v }));
  const changes = useMemo(() => diff(plan, form), [plan, form]);
  const dirty = Object.keys(changes).length > 0;

  const update = (p: ArrivalPlan) => {
    qc.setQueryData<ArrivalPlan[]>(LIST_KEY, (old) => old?.map((x) => (x.caseId === p.caseId ? p : x)));
    setSyncedAt(p.updatedAt);
  };

  const save = useMutation({
    mutationFn: async () => (await api.patch<{ plan: ArrivalPlan }>(`/arrival/${plan.caseId}`, changes)).data.plan,
    onSuccess: (p) => {
      update(p);
      setForm(toForm(p));
    },
    onError,
  });
  const submit = useMutation({
    mutationFn: async () => {
      if (dirty) await api.patch(`/arrival/${plan.caseId}`, changes);
      return (await api.post<{ plan: ArrivalPlan }>(`/arrival/${plan.caseId}/submit`)).data.plan;
    },
    onSuccess: (p) => {
      update(p);
      setForm(toForm(p));
      setEditing(false);
      toast.success(t('arrival.actions.submitted'));
    },
    onError: (e) => {
      void qc.invalidateQueries({ queryKey: LIST_KEY });
      onError(e);
    },
  });
  const action = useMutation({
    mutationFn: async (kind: 'cancel' | 'reopen') => (await api.post<{ plan: ArrivalPlan }>(`/arrival/${plan.caseId}/${kind}`)).data.plan,
    onSuccess: (p, kind) => {
      update(p);
      setForm(toForm(p));
      setConfirmCancel(false);
      if (kind === 'cancel') toast.success(t('arrival.actions.cancelled'));
      else {
        setEditing(true);
        setStep('date');
      }
    },
    onError,
  });

  const go = async (next: Step) => {
    if (dirty) {
      try {
        await save.mutateAsync();
      } catch {
        return;
      }
    }
    setStep(next);
  };

  const idx = STEPS.indexOf(step);
  const busy = save.isPending || submit.isPending;

  return (
    <div className="space-y-5">
      {/* Status */}
      <section className="rounded-2xl border border-line bg-card p-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl chip-soft">
            <PlaneLanding className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-ink">{t('arrival.caseLabel', { number: plan.case.number })}</p>
            <p className="truncate text-sm text-muted">
              {plan.case.profession}
              {plan.arrivalTime && <> · {f.arrival(plan.arrivalTime, plan.arrivalHasTime)}</>}
            </p>
          </div>
          <ArrivalStatusPill status={plan.status} />
        </div>
        <div className="mt-4">
          <ArrivalTimeline status={plan.status} />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {plan.arrivalTime && plan.status !== 'CANCELLED' && (
            <a href={`/api/arrival/${plan.caseId}/ics`} className="btn-secondary btn-sm">
              <CalendarPlus className="size-4" aria-hidden /> {t('arrival.actions.calendar')}
            </a>
          )}
          {plan.editable && !editing && (
            <button type="button" className="btn-secondary btn-sm" onClick={() => setEditing(true)}>
              <Pencil className="size-4" aria-hidden /> {t('arrival.actions.edit')}
            </button>
          )}
          {plan.status !== 'CANCELLED' && plan.status !== 'COMPLETED' && (
            <button type="button" className="btn-sm inline-flex items-center gap-1.5 rounded-lg px-3 font-semibold text-danger hover:bg-danger-bg" onClick={() => setConfirmCancel(true)}>
              <Ban className="size-4" aria-hidden /> {t('arrival.actions.cancel')}
            </button>
          )}
          {plan.status === 'CANCELLED' && (
            <button type="button" className="btn-primary btn-sm" disabled={action.isPending} onClick={() => action.mutate('reopen')}>
              <RotateCcw className="size-4" aria-hidden /> {t('arrival.actions.reopen')}
            </button>
          )}
        </div>
      </section>

      {plan.status === 'COMPLETED' && (
        <section className="flex flex-wrap items-center gap-5 rounded-3xl border border-success-border bg-success-bg p-6 text-ink sm:p-8">
          <Success className="hidden w-28 shrink-0 sm:block" />
          <Compass className="size-8 shrink-0 text-success-fg sm:hidden" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="type-card-title text-lg">{t('arrival.completed.title')}</p>
            <p className="mt-1 text-sm text-ink/80">{t('arrival.completed.text')}</p>
          </div>
          <Link to="/account/onboarding" className="btn-primary">
            {t('arrival.completed.link')} <ArrowRight className="size-4" aria-hidden />
          </Link>
        </section>
      )}
      {plan.status === 'COMPLETED' && <ArrivalCertificateCard caseId={plan.caseId} />}
      {plan.status === 'CANCELLED' && <p className="rounded-xl border border-line bg-sunken p-4 text-sm text-muted">{t('arrival.cancelledBanner')}</p>}

      {!(editing && plan.editable) && <AddressCard plan={plan} />}

      {editing && plan.editable ? (
        <section className="rounded-2xl border border-line bg-card">
          {/* Stepper */}
          <ol className="grid grid-cols-3 border-b border-line">
            {STEPS.map((s, i) => {
              const Icon = STEP_ICON[s];
              return (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => void go(s)}
                    disabled={busy}
                    aria-current={s === step ? 'step' : undefined}
                    className={clsx('flex w-full flex-col items-center gap-1 px-1 py-3 text-xs font-semibold transition-colors sm:flex-row sm:justify-center sm:gap-2 sm:text-sm', s === step ? 'text-link' : i < idx ? 'text-ink' : 'text-muted hover:text-ink')}
                  >
                    <span className={clsx('grid size-7 place-items-center rounded-full transition-colors duration-200', s === step ? 'bg-primary text-primary-contrast' : i < idx ? 'bg-sunken text-link' : 'bg-sunken')}>
                      <Icon className="size-4" aria-hidden />
                    </span>
                    {t(`arrival2.steps.${s}`)}
                  </button>
                </li>
              );
            })}
          </ol>

          <div key={step} className="page-in p-5 sm:p-6">
            {step === 'date' && (
              <div>
                <h3 className="text-lg font-semibold text-ink">{t('arrival2.date.title')}</h3>
                <p className="mt-1 text-sm text-muted">{t('arrival2.date.hint')}</p>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <Field label={`${t('arrival2.date.day')} *`}>
                    <DateField mode="date" value={form.arrivalDate} onChange={(v) => set('arrivalDate', v)} min={new Date().toISOString().slice(0, 10)} required />
                  </Field>
                  <Field label={t('arrival2.date.time')}>
                    <DateField mode="time" value={form.arrivalTime} onChange={(v) => set('arrivalTime', v)} />
                  </Field>
                </div>
              </div>
            )}

            {step === 'housing' && (
              <div>
                <h3 className="text-lg font-semibold text-ink">{t('arrival2.address.title')}</h3>
                <p className="mt-1 text-sm text-muted">{t('arrival2.address.hint')}</p>
                <div className="mt-5">
                  <AddressCard plan={plan} />
                </div>
              </div>
            )}

            {step === 'summary' && (
              <div>
                <h3 className="text-lg font-semibold text-ink">{t('arrival.summary.title')}</h3>
                <p className="mt-1 text-sm text-muted">{t('arrival.summary.hint')}</p>
                <div className="mt-5">
                  <PlanSummary form={form} />
                </div>
                <Field label={t('arrival.summary.clientNote')} className="mt-5">
                  <textarea className="input min-h-20" maxLength={2000} value={form.clientNote} onChange={(e) => set('clientNote', e.target.value)} />
                </Field>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-4 sm:px-6">
            {idx > 0 ? (
              <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => void go(STEPS[idx - 1])}>
                <ArrowLeft className="size-4" aria-hidden /> {t('arrival.actions.back')}
              </button>
            ) : (
              <span />
            )}
            <div className="flex flex-wrap gap-2">
              {dirty && step !== 'summary' && (
                <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => save.mutate(undefined, { onSuccess: () => toast.success(t('arrival.actions.saved')) })}>
                  {save.isPending && <Spinner className="size-4" />} {t('arrival.actions.save')}
                </button>
              )}
              {step !== 'summary' ? (
                <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={() => void go(STEPS[idx + 1])}>
                  {t('arrival.actions.next')} <ArrowRight className="size-4" aria-hidden />
                </button>
              ) : plan.status === 'DRAFT' ? (
                <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={() => submit.mutate()}>
                  {submit.isPending ? <Spinner className="size-4" /> : <Send className="size-4" aria-hidden />} {t('arrival.actions.submit')}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  disabled={busy}
                  onClick={() =>
                    save.mutate(undefined, {
                      onSuccess: () => {
                        toast.success(t('arrival.actions.saved'));
                        setEditing(false);
                      },
                    })
                  }
                >
                  {save.isPending ? <Spinner className="size-4" /> : <CheckCircle2 className="size-4" aria-hidden />} {t('arrival.actions.save')}
                </button>
              )}
            </div>
          </div>
        </section>
      ) : (
        plan.status !== 'CANCELLED' && (
          <section className="rounded-2xl border border-line bg-card p-5">
            <PlanSummary form={form} />
            {form.clientNote && (
              <p className="mt-4 rounded-xl bg-sunken p-3 text-sm text-ink/85">
                <span className="font-semibold">{t('arrival.summary.clientNote')}:</span> {form.clientNote}
              </p>
            )}
            {!plan.editable && plan.status === 'CONFIRMED' && <p className="mt-4 text-xs text-muted">{t('arrival.lockedHint')}</p>}
          </section>
        )
      )}

      <ConfirmDialog
        open={confirmCancel}
        title={t('arrival.actions.cancelTitle')}
        confirmLabel={t('arrival.actions.cancel')}
        danger
        busy={action.isPending}
        onConfirm={() => action.mutate('cancel')}
        onClose={() => setConfirmCancel(false)}
      >
        {t('arrival.actions.cancelText')}
      </ConfirmDialog>
    </div>
  );
};

// ─── Page ─────────────────────────────────────────────────────────────────

export default function AccountArrival() {
  const { t } = useTranslation();
  usePageTitle(t('arrival.title'));
  const qc = useQueryClient();
  const [active, setActive] = useState<string | null>(null);
  const list = useQuery({ queryKey: LIST_KEY, queryFn: async () => (await api.get<{ items: ArrivalPlan[] }>('/arrival')).data.items });

  useRealtime('notification', (p) => {
    if (typeof p.type === 'string' && p.type.startsWith('ARRIVAL_')) void qc.invalidateQueries({ queryKey: LIST_KEY });
  });

  if (list.isLoading) return <PageLoader />;
  const items = list.data ?? [];
  const plan = items.find((p) => p.caseId === active) ?? items[0];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="type-page-title">{t('arrival.title')}</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted">{t('arrival2.subtitle')}</p>
        <BudgetLink portal className="mt-1 text-sm" />
      </div>

      {list.isError ? (
        <div className="card p-6 text-center text-sm text-muted">
          {t('common.error')}{' '}
          <button type="button" className="font-semibold text-link hover:underline" onClick={() => void list.refetch()}>
            ↻
          </button>
        </div>
      ) : !plan ? (
        <div className="card flex flex-col items-center px-6 py-12 text-center">
          <Germany className="w-40" />
          <p className="type-card-title mt-4 text-lg">{t('arrival.emptyTitle')}</p>
          <p className="mt-1 max-w-md text-sm text-muted">{t('arrival.emptyText')}</p>
        </div>
      ) : (
        <>
          {items.length > 1 && (
            <Tabs variant="pills" label={t('arrival.title')} items={items.map((p) => ({ key: p.caseId, label: p.case.number }))} value={plan.caseId} onChange={setActive} />
          )}
          <PlanView key={plan.caseId} plan={plan} />
          <WorkerEmployerChecklist key={`employer-${plan.caseId}`} caseId={plan.caseId} />
        </>
      )}
    </div>
  );
}
