import { useRef, useState, type ChangeEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import clsx from 'clsx';
import { AlertCircle, ArrowLeft, CheckCircle2, CircleDashed, Clock3, Download, FileText, History, Info, Upload, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { EmptyState } from '@/components/ui/EmptyState';
import { Documents } from '@/components/illustrations';
import { useL10n } from '@/lib/l10n';
import { Spinner } from '@/components/ui/Spinner';
import { day } from '@/components/agents/format';
import { accessOf, downloadFile, portalError, usePartnerMe, type DocState, type PartnerCaseDetail, type PartnerRequirement } from '@/components/partnerPortal/api';
import { ErrorRetry, Loading, Section, StatusPill, StepBar } from '@/components/partnerPortal/ui';
import { documentHintKey } from '@/components/partnerPortal/hints';
import { fmtAppointment } from '@/lib/appointmentTz';
import { optimizeImage } from '@/lib/imageCompress';
import { ReferrerCabinet, SignReminderCard } from '@/components/partnerPortal/ReferrerCabinet'; // referrers: a cabinet per own client
import { OnBehalfPanel } from '@/components/partnerPortal/OnBehalf'; // own client: contract on paper, payment-visit time
import { ReferrerCode95Status } from '@/components/code95/ReferrerCode95Status'; // referrers: Cod 95 status (read-only)

const STATE_ICON: Record<DocState, { icon: typeof CheckCircle2; tone: string }> = {
  MISSING: { icon: CircleDashed, tone: 'text-muted' },
  UPLOADED: { icon: Clock3, tone: 'text-info-fg' },
  ACCEPTED: { icon: CheckCircle2, tone: 'text-success-fg' },
  REJECTED: { icon: XCircle, tone: 'text-danger-fg' },
};

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div className="min-w-0">
    <dt className="text-xs font-semibold text-muted">{label}</dt>
    <dd className="mt-0.5 text-sm font-medium break-words text-ink">{value || '—'}</dd>
  </div>
);

const RequirementRow = ({ caseId, r }: { caseId: string; r: PartnerRequirement }) => {
  const { t } = useTranslation();
  const { tr } = useL10n();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append('requirementId', r.id);
      fd.append('file', await optimizeImage(file));
      return (await api.post(`/partner/cases/${caseId}/documents`, fd)).data;
    },
    onSuccess: async () => {
      toast.success(t('partnerPortal.detail.uploaded'));
      await qc.invalidateQueries({ queryKey: ['partner-portal'] });
    },
    onError: (err) => toast.error(portalError(err)),
  });
  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) upload.mutate(f);
  };
  const { icon: Icon, tone } = STATE_ICON[r.state];
  return (
    <li className="py-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <Icon className={clsx('mt-0.5 size-5 shrink-0', tone)} aria-hidden />
          <div className="min-w-0">
            <p className="font-medium text-ink">
              {tr(r.title)}
              {!r.required && <span className="ml-1.5 text-xs font-normal text-muted">({t('partnerPortal.detail.optional')})</span>}
            </p>
            <p className={clsx('text-xs font-semibold', tone)}>{t(`partnerPortal.detail.state.${r.state}`)}</p>
            {r.rejectionReason && (
              <p className="mt-1 flex items-start gap-1 text-xs text-danger-fg">
                <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden /> {t('partnerPortal.detail.reason', { reason: r.rejectionReason })}
              </p>
            )}
            {r.myUploads.length > 0 && !r.files && (
              <ul className="mt-1.5 space-y-0.5">
                {r.myUploads.map((u) => (
                  <li key={u.id} className="flex items-center gap-1.5 text-xs text-muted">
                    <FileText className="size-3.5 shrink-0" aria-hidden />
                    <span className="truncate">{u.name}</span> · {day(u.createdAt)}
                  </li>
                ))}
              </ul>
            )}
            {/* Download level (lib/partnerAccess): every file of the requirement, with download. */}
            {!!r.files?.length && (
              <ul className="mt-1.5 space-y-0.5" aria-label={t('partnerAccess.docs.files')}>
                {r.files.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                    <FileText className="size-3.5 shrink-0" aria-hidden />
                    <span className="min-w-0 truncate">{f.name}</span> · {day(f.createdAt)}
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      onClick={() => downloadFile(`/partner/cases/${caseId}/documents/${f.id}/file`, f.name).catch((err) => toast.error(portalError(err)))}
                    >
                      <Download className="size-3.5" aria-hidden /> {t('partnerAccess.docs.download')}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {r.canUpload && (
          <>
            <input ref={input} type="file" className="sr-only" accept="application/pdf,image/jpeg,image/png,image/webp,image/heic" onChange={onPick} tabIndex={-1} aria-hidden />
            <button type="button" className="btn-secondary btn-sm" disabled={upload.isPending} onClick={() => input.current?.click()}>
              {upload.isPending ? <Spinner className="size-3.5" /> : <Upload className="size-3.5" aria-hidden />} {upload.isPending ? t('partnerPortal.detail.uploading') : t('partnerPortal.detail.upload')}
            </button>
          </>
        )}
      </div>
    </li>
  );
};

export default function PartnerClientDetailPage() {
  const { t, i18n } = useTranslation();
  const { tr, dateTime } = useL10n();
  const { id = '' } = useParams();
  const [showAll, setShowAll] = useState(false);
  const perms = accessOf(usePartnerMe().data).permissions;
  const q = useQuery({
    queryKey: ['partner-portal', 'case', id],
    queryFn: async () => (await api.get<{ case: PartnerCaseDetail }>(`/partner/cases/${id}`)).data.case,
    retry: false,
  });

  const back = (
    <Link to="/partner/clients" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-link hover:underline">
      <ArrowLeft className="size-4" aria-hidden /> {t('partnerPortal.detail.back')}
    </Link>
  );
  if (q.isLoading) return <Loading />;
  if (q.isError || !q.data)
    return (
      <>
        {back}
        <ErrorRetry onRetry={() => q.refetch()} />
      </>
    );
  const c = q.data;
  // What the permission set leaves out comes back empty (lib/partnerAccess); the matching blocks are not shown.
  const docLevel = perms.documents;
  const stages = (['INITIAL', 'EMBASSY'] as const).filter((s) => c.requirements.some((r) => r.stage === s));
  const timeline = showAll ? c.timeline : c.timeline.slice(0, 12);

  const timelineBody = (
    <>
      {c.timeline.length === 0 ? (
        <p className="text-sm text-muted">{t('partnerPortal.detail.timelineEmpty')}</p>
      ) : (
        <>
          <ol className="relative space-y-4 border-l border-line pl-5">
            {timeline.map((e) => (
              <li key={e.id} className="relative">
                <span className="absolute top-1.5 -left-[25px] size-2.5 rounded-full border-2 border-card bg-primary" aria-hidden />
                <p className="text-sm font-medium text-ink">
                  {e.toStatus ? t(`partnerPortal.status.${e.toStatus}`) : t(`partnerPortal.event.${e.type}`, { defaultValue: t('partnerPortal.event.other') })}
                </p>
                <p className="text-xs text-muted">{dateTime(e.createdAt)}</p>
              </li>
            ))}
          </ol>
          {c.timeline.length > 12 && !showAll && (
            <button type="button" className="btn-ghost btn-sm mt-4" onClick={() => setShowAll(true)}>
              +{c.timeline.length - 12}
            </button>
          )}
        </>
      )}
    </>
  );

  return (
    <>
      {back}
      <Section
        title={`${c.client.firstName} ${c.client.lastName}`}
        actions={c.status ? <StatusPill status={c.status} /> : undefined}
      >
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Fact label={t('partnerPortal.detail.number')} value={c.number} />
          <Fact label={t('partnerPortal.clients.passport')} value={c.client.passport ?? ''} />
          <Fact
            label={t('partnerPortal.detail.visa')}
            value={`${t(`partnerPortal.types.${c.visaType}`, { defaultValue: c.visaType })}${c.visaCategory ? ` · ${tr(c.visaCategory.title)} (${c.visaCategory.visaLabel})` : ''}`}
          />
          <Fact label={t('partnerPortal.detail.created')} value={day(c.createdAt)} />
          {c.appointmentAt && <Fact label={t('partnerPortal.detail.appointment')} value={fmtAppointment(c.appointmentAt, (c as { appointmentTz?: string | null }).appointmentTz, i18n.language)} />}
          {c.appointmentAt && c.appointmentPlace && <Fact label={t('partnerPortal.detail.place')} value={c.appointmentPlace} />}
          {c.decisionAt && <Fact label={t('partnerPortal.detail.decision')} value={day(c.decisionAt)} />}
          {c.visaValidFrom && c.visaValidTo && <Fact label={t('partnerPortal.detail.visaValid')} value={`${day(c.visaValidFrom)} – ${day(c.visaValidTo)}`} />}
        </dl>
        {c.step ? (
          <div className="mt-5 max-w-md">
            <StepBar step={c.step} status={c.status} />
          </div>
        ) : (
          <p className="mt-4 text-xs text-muted">{t('partnerAccess.noStage')}</p>
        )}
        {c.nextAction && c.nextAction !== 'NONE' && (
          <p className={clsx('mt-4 flex items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium', c.nextAction === 'UPLOAD_DOCUMENTS' ? 'bg-warning-bg text-warning-fg' : 'bg-sunken text-ink')}>
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              {t('partnerPortal.clients.next')}: {t(`partnerPortal.nextAction.${c.nextAction}`)}
              {(c.missingDocuments ?? 0) > 0 && ` · ${t('partnerPortal.clients.missing', { count: c.missingDocuments })}`}
            </span>
          </p>
        )}
        {/* Referrers: the client signs in their own cabinet — only a reminder from here (never signing for them). */}
        {c.cabinet?.remindSign && (
          <div className="mt-3">
            <SignReminderCard caseId={c.id} />
          </div>
        )}
        {/* Referrers: the Cod 95 status of an own client after the visa (read-only). */}
        {c.cabinet && c.status === 'APPROVED' && <ReferrerCode95Status caseId={c.id} />}
      </Section>

      {/* Own client: contract download + paper-signed upload, payment-visit confirmation (permissions contractPaper / officeVisit). */}
      <OnBehalfPanel c={c} />

      {/* Referrers: a cabinet per own client (checklist + upload + submit, documents we sent, progress). */}
      {c.cabinet ? (
        <ReferrerCabinet c={c} timeline={timelineBody} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Section title={t('partnerPortal.detail.documents')} icon={FileText}>
            {docLevel === 'none' ? (
              <p className="text-sm text-muted">{t('partnerAccess.docs.none')}</p>
            ) : stages.length === 0 ? (
              <EmptyState compact illustration={<Documents className="w-28" />} title={t('partnerPortal.detail.documentsEmpty')} />
            ) : (
              <div className="space-y-5">
                <p className="flex items-start gap-2 rounded-xl bg-sunken px-3 py-2.5 text-xs text-muted">
                  <Info className="mt-px size-3.5 shrink-0" aria-hidden />
                  {t(documentHintKey(docLevel, c.uploadStage, c.requirements))}
                </p>
                {stages.map((s) => (
                  <div key={s}>
                    <h3 className="type-overline">{t(`partnerPortal.detail.stage.${s}`)}</h3>
                    <ul className="divide-y divide-line">
                      {c.requirements
                        .filter((r) => r.stage === s)
                        .map((r) => (
                          <RequirementRow key={r.id} caseId={c.id} r={r} />
                        ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section title={t('partnerPortal.detail.timeline')} icon={History}>
            {timelineBody}
          </Section>
        </div>
      )}
    </>
  );
}
