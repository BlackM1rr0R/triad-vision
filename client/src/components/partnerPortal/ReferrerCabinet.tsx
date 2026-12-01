import { useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import clsx from 'clsx';
import { AlertCircle, CheckCircle2, CircleDashed, Clock3, Download, Eye, FileText, History, Inbox, Send, Upload, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { useL10n } from '@/lib/l10n';
import { optimizeImage } from '@/lib/imageCompress';
import { Spinner } from '@/components/ui/Spinner';
import { Modal } from '@/components/ui/Modal';
import { Tabs, TabPanel } from '@/components/ui';
import { day } from '@/components/agents/format';
import { DocViewer, type ViewState } from '@/components/staffPower/review/DocViewer'; // the client cabinet's viewer
import { ReceivedDocuments } from '@/components/portal/ReceivedDocuments'; // the client's "Bizdən gələn sənədlər", on the partner API
import { registerCopy } from '@/i18n';
import { pagesReferrerCabinet } from '@/i18n/pagesReferrerCabinet';
import { partnerFileUrl, portalError, type DocState, type PartnerCaseDetail, type PartnerRequirement } from './api';
import { Section } from './ui';

registerCopy(pagesReferrerCabinet);

/**
 * A referrer's cabinet per OWN client (server lib/partnerPortal/cabinetRoutes.ts): the document checklist with
 * statuses, rejection reasons and multi-file upload on the client's behalf, "Yoxlamaya göndər", the documents
 * Triad Vision sent to the client and the progress timeline — close to the client's own cabinet.
 */

const STATE_ICON: Record<DocState, { icon: typeof CheckCircle2; tone: string }> = {
  MISSING: { icon: CircleDashed, tone: 'text-muted' },
  UPLOADED: { icon: Clock3, tone: 'text-info-fg' },
  ACCEPTED: { icon: CheckCircle2, tone: 'text-success-fg' },
  REJECTED: { icon: XCircle, tone: 'text-danger-fg' },
};

type FileRef = NonNullable<PartnerRequirement['files']>[number];

const RequirementCard = ({ caseId, r, onOpen }: { caseId: string; r: PartnerRequirement; onOpen: (f: FileRef) => void }) => {
  const { t } = useTranslation();
  const { tr } = useL10n();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ done: number; total: number; percent: number } | null>(null);
  const urlOf = partnerFileUrl(caseId);
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      let done = 0;
      for (const file of files) {
        setProgress({ done, total: files.length, percent: Math.round((done / files.length) * 100) });
        const fd = new FormData();
        fd.append('requirementId', r.id);
        fd.append('file', await optimizeImage(file));
        await api.post(`/partner/cases/${caseId}/documents`, fd, {
          onUploadProgress: (e) => {
            const part = e.total ? e.loaded / e.total : 0;
            setProgress({ done, total: files.length, percent: Math.round(((done + part) / files.length) * 100) });
          },
        });
        done++;
      }
      return done;
    },
    onSuccess: (count) => toast.success(t('refCab.uploadedCount', { count })),
    onError: (err) => toast.error(portalError(err)),
    onSettled: async () => {
      setProgress(null);
      await qc.invalidateQueries({ queryKey: ['partner-portal'] });
    },
  });
  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    if (files.length) upload.mutate(files);
  };
  const { icon: Icon, tone } = STATE_ICON[r.state];
  return (
    <li className="py-3.5" data-testid="referrer-requirement">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <Icon className={clsx('mt-0.5 size-5 shrink-0', tone)} aria-hidden />
          <div className="min-w-0">
            <p className="font-medium text-ink">
              {tr(r.title)}
              {!r.required && <span className="ml-1.5 text-xs font-normal text-muted">({t('partnerPortal.detail.optional')})</span>}
            </p>
            {r.description && tr(r.description) && <p className="text-xs text-muted">{tr(r.description)}</p>}
            <p className={clsx('text-xs font-semibold', tone)}>{t(`refCab.state.${r.state}`)}</p>
            {r.rejectionReason && (
              <p className="mt-1 flex items-start gap-1 text-xs text-danger-fg">
                <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden /> {t('partnerPortal.detail.reason', { reason: r.rejectionReason })}
              </p>
            )}
            {!!r.files?.length && (
              <ul className="mt-1.5 space-y-1" aria-label={t('partnerAccess.docs.files')}>
                {r.files.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
                    <FileText className="size-3.5 shrink-0" aria-hidden />
                    <span className="min-w-0 truncate" title={f.name}>
                      {f.name}
                    </span>
                    · {day(f.createdAt)} · <span className={clsx(f.status === 'REJECTED' && 'text-danger-fg', f.status === 'ACCEPTED' && 'text-success-fg')}>{t(`refCab.fileStatus.${f.status}`)}</span>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => onOpen(f)} aria-label={`${t('refCab.open')}: ${f.name}`}>
                      <Eye className="size-3.5" aria-hidden /> {t('refCab.open')}
                    </button>
                    <a className="btn-ghost btn-sm" href={urlOf(f.id, true)} aria-label={`${t('refCab.download')}: ${f.name}`}>
                      <Download className="size-3.5" aria-hidden /> {t('refCab.download')}
                    </a>
                    {f.reviewNote && <span className="basis-full pl-5 text-danger-fg">{t('partnerPortal.detail.reason', { reason: f.reviewNote })}</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {r.canUpload && (
          <div className="flex flex-col items-end gap-1">
            <input ref={input} type="file" multiple className="sr-only" accept="application/pdf,image/jpeg,image/png,image/webp,image/heic" onChange={onPick} tabIndex={-1} aria-hidden />
            <button type="button" className="btn-secondary btn-sm" disabled={upload.isPending} onClick={() => input.current?.click()}>
              {upload.isPending ? <Spinner className="size-3.5" /> : <Upload className="size-3.5" aria-hidden />}{' '}
              {r.state === 'REJECTED' ? t('refCab.uploadAgain') : t('refCab.uploadFiles')}
            </button>
            {progress && (
              <div className="w-40" role="status">
                <div className="h-1.5 overflow-hidden rounded-full bg-sunken">
                  <div className="h-full bg-primary transition-[width]" style={{ width: `${progress.percent}%` }} />
                </div>
                <p className="mt-0.5 text-right text-[11px] text-muted">{t('refCab.uploading', { done: Math.min(progress.done + 1, progress.total), total: progress.total, percent: progress.percent })}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </li>
  );
};

const SubmitCard = ({ caseId }: { caseId: string }) => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const submit = useMutation({
    mutationFn: async () => (await api.post(`/partner/cases/${caseId}/submit`)).data,
    onSuccess: async () => {
      toast.success(t('refCab.submit.done'));
      await qc.invalidateQueries({ queryKey: ['partner-portal'] });
    },
    onError: (err) => toast.error(portalError(err)),
  });
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-success-bg px-4 py-3" data-testid="referrer-submit">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-success-fg">{t('refCab.submit.title')}</p>
        <p className="text-xs text-ink">{t('refCab.submit.body')}</p>
      </div>
      <button type="button" className="btn-primary btn-sm" disabled={submit.isPending} onClick={() => submit.mutate()}>
        {submit.isPending ? <Spinner className="size-3.5" /> : <Send className="size-3.5" aria-hidden />} {t('refCab.submit.cta')}
      </button>
    </div>
  );
};

type TabKey = 'checklist' | 'received' | 'timeline';

export function ReferrerCabinet({ c, timeline }: { c: PartnerCaseDetail; timeline: ReactNode }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<TabKey>('checklist');
  const [open, setOpen] = useState<FileRef | null>(null);
  const [view, setView] = useState<ViewState>({ zoom: 1, rotation: 0 });
  const cabinet = c.cabinet!;
  const urlOf = partnerFileUrl(c.id);
  const stages = (['INITIAL', 'EMBASSY'] as const).filter((s) => c.requirements.some((r) => r.stage === s));
  const items = [
    { key: 'checklist' as const, label: t('refCab.tabs.checklist'), icon: FileText },
    ...(cabinet.received ? [{ key: 'received' as const, label: t('refCab.tabs.received'), icon: Inbox }] : []),
    { key: 'timeline' as const, label: t('refCab.tabs.timeline'), icon: History },
  ];
  const openFile = (f: FileRef) => {
    setView({ zoom: 1, rotation: 0 });
    setOpen(f);
  };

  return (
    <Section>
      <p className="mb-4 text-sm text-muted">{t('refCab.intro')}</p>
      <Tabs label={t('partnerPortal.detail.documents')} idPrefix="refcab" items={items} value={tab} onChange={setTab} />
      <TabPanel idPrefix="refcab" tabKey={tab} className="mt-5">
        {tab === 'checklist' && (
          <div className="space-y-5">
            {cabinet.submit && <SubmitCard caseId={c.id} />}
            {stages.length === 0 ? (
              <p className="text-sm text-muted">{t('partnerPortal.detail.documentsEmpty')}</p>
            ) : (
              stages.map((s) => (
                <div key={s}>
                  <h3 className="type-overline">{t(`partnerPortal.detail.stage.${s}`)}</h3>
                  <ul className="divide-y divide-line">
                    {c.requirements
                      .filter((r) => r.stage === s)
                      .map((r) => (
                        <RequirementCard key={r.id} caseId={c.id} r={r} onOpen={openFile} />
                      ))}
                  </ul>
                </div>
              ))
            )}
          </div>
        )}
        {tab === 'received' && <ReceivedDocuments caseId={c.id} apiBase="/partner/cases" urlOf={urlOf} intro={t('refCab.receivedIntro')} />}
        {tab === 'timeline' && timeline}
      </TabPanel>

      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ''} size="2xl" mobile="full" padded={false}>
        {open && (
          <div className="h-[75dvh]">
            <DocViewer doc={{ id: open.id, mimeType: open.mimeType ?? 'application/octet-stream', originalName: open.name }} view={view} onView={setView} urlOf={urlOf} />
          </div>
        )}
      </Modal>
    </Section>
  );
}
