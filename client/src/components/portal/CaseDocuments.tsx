import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AlertCircle, CheckCircle2, Circle, Clock, ExternalLink, FileStack, FileText, ListOrdered, Lock, Send, Trash2, XCircle } from 'lucide-react';
import { api, fileUrl, formatBytes } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useL10n } from '@/lib/l10n';
import type { CaseDetail, CaseDocument, CaseStatus, Requirement } from '@/lib/types';
import { DocStatusBadge } from './StatusBadge';
import { FileDrop } from './FileDrop';
import { ConfirmDialog } from './ConfirmDialog';
import { UploadSteps } from './UploadSteps'; // example → camera / file → check → sent
import { useApiError, useErrorMessage } from './useApiError';
import { SUBMIT_DOCS_EVENT } from './submitDocsEvent';
import { celebrate, celebrateOnce } from '@/components/motion/celebrate';
import { ProgressRing } from './ProgressRing';
import { reachedFull, ringPercent } from '@/components/docProgress/ring';
import { pagesVisualPlus } from '@/i18n/pagesVisualPlus';
// Document vault + automatic checks: client-side check before upload, "choose from my vault", server check result.
import { useDocCheckGate } from '@/components/vault/DocCheckDialog';
import { VaultPicker } from '@/components/vault/VaultPicker';
import { CheckResultNotice } from '@/components/vault/CheckResultNotice';
import { DocCheckBadge } from '@/components/vault/DocCheckBadge';
// Validity chip + hint, and several images → one PDF (same endpoint as the phone scanner).
import { ExpiryChip, ExpiryHint } from '@/components/expiry/Expiry';
// AI check of the upload against the requirement (Document.checks.ai), with "Yenidən yüklə".
import { AiCheckCard } from '@/components/aiDocs/AiCheckCard';
// Smart uploads: instant scan-quality feedback and "Recognised as: …" / wrong-document warning per upload.
import { QualityNotice } from '@/components/uploadAi/QualityNotice';
import { RecognitionNotice } from '@/components/uploadAi/RecognitionNotice';
import { qualityOf, type Quality } from '@/components/uploadAi/api';
import { PHOTO_KEYS, PhotoCheckNotice, photoCheckOf, type PhotoCheck } from '@/components/uploadAi/PhotoCheckNotice'; // biometric photo checklist
import { optimizeImages } from '@/lib/imageCompress';
import { PhotoCameraButton } from '@/components/uploadAi/PhotoCamera'; // live camera with the biometric face frame
import { ScanCameraButton } from '@/components/scanner/ScanCameraButton'; // in-browser camera document scanner
import DocGuideButton from '@/components/clientData/DocGuideButton'; // "Necə almalı?" guide per requirement key
import { HowToShoot } from '@/components/docGuide/HowToShoot'; // "Necə çəkməli?" good / bad example + tips
import { MarkedScan } from '@/components/review/MarkedScan'; // staff marks on a rejected scan
import { marksOf } from '@/components/review/marks';
import { OfflineToggle } from '@/components/offline/OfflineToggle'; // "Oflayn saxla" (PWA cache, own device)
import { TONE_BORDER, TONE_CLASS } from '@/components/ui/status';
import { docBehindStatus } from '@/components/docProgress/model';
import { DocThumb } from './DocThumb'; // picture of the uploaded file (own authorised endpoint) or a file icon
import { requirementState, type RequirementState } from './requirementState';
import { clientUploadMode, embassyUploadsEarly } from '@/lib/docReplace'; // a new file in place of a rejected one, also after hand-in; early embassy uploads
import { registerCopy } from '@/i18n';
import { pagesPortalMoments } from '@/i18n/pagesPortalMoments'; // requirement state chips, rejected without a reason
import { pagesDocProgress } from '@/i18n/pagesDocProgress'; // dprog.embassy.earlyHint
import { pagesCabinetFlow } from '@/i18n/pagesCabinetFlow'; // upload step by step
import { LinkedDocChip } from '@/components/docLink/LinkedDocChip'; // "Avtomatik əlavə olundu: İlkin sənədlərdən"

registerCopy(pagesPortalMoments);
registerCopy(pagesDocProgress);
registerCopy(pagesCabinetFlow);
registerCopy(pagesVisualPlus);

type UploadStage = 'INITIAL' | 'EMBASSY';

/** Which stage the client may currently upload to. */
export const UPLOAD_STAGE: Partial<Record<CaseStatus, UploadStage>> = {
  DOCUMENTS_PENDING: 'INITIAL',
  EMBASSY_DOCUMENTS: 'EMBASSY',
};

const isSatisfied = (r: Requirement) => r.documents.some((d) => d.status !== 'REJECTED');

const STATE_TONE: Record<RequirementState, string> = {
  waiting: TONE_CLASS.neutral,
  review: TONE_CLASS.warning,
  accepted: TONE_CLASS.success,
  rejected: TONE_CLASS.danger,
};
const STATE_ICON = { waiting: Circle, review: Clock, accepted: CheckCircle2, rejected: XCircle } as const;

const RequirementStateChip = ({ state }: { state: RequirementState }) => {
  const { t } = useTranslation();
  const Icon = STATE_ICON[state];
  return (
    <span className={clsx('badge whitespace-nowrap', STATE_TONE[state])}>
      <Icon className="size-3.5" aria-hidden />
      <span className="sr-only">{t('pmom.docState.label')}: </span>
      {t(`pmom.docState.${state}`)}
    </span>
  );
};

/** Card outline in the colour of the status chip. */
const STATE_BORDER: Record<RequirementState, string> = {
  waiting: 'border-line',
  review: TONE_BORDER.warning,
  accepted: TONE_BORDER.success,
  rejected: TONE_BORDER.danger,
};

const DocRow = ({
  caseId,
  doc,
  canDelete,
  onDelete,
  requirementKey,
  onReupload,
}: {
  caseId: string;
  doc: CaseDocument;
  canDelete: boolean;
  onDelete: (doc: CaseDocument) => void;
  requirementKey?: string | null;
  onReupload?: (file: File) => void;
}) => {
  const expiresAt = (doc as CaseDocument & { expiresAt?: string | null }).expiresAt;
  const { t } = useTranslation();
  const { dateTime } = useL10n();
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 24, transition: { duration: 0.2 } }}
      className={clsx(
        'rounded-lg border bg-card py-1.5 pr-1.5 pl-3',
        doc.status === 'REJECTED' ? 'border-danger-border bg-danger-bg' : 'border-line',
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="flex min-w-0 flex-[1_1_12rem] items-center gap-3">
          <FileText className="size-4 shrink-0 text-muted" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink" title={doc.originalName}>
              {doc.originalName}
            </p>
            <p className="truncate text-xs text-muted">
              {formatBytes(doc.size)} · {dateTime(doc.createdAt)}
            </p>
            <LinkedDocChip doc={doc} className="mt-0.5" />
          </div>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1">
        {/* automatic check findings (warnings / problems only) */}
        <DocCheckBadge checks={(doc as CaseDocument & { checks?: unknown }).checks} showOk={false} />
        {requirementKey && PHOTO_KEYS.includes(requirementKey) && photoCheckOf((doc as CaseDocument & { photoCheck?: unknown }).photoCheck)?.level === 'BAD' && <XCircle className="size-4 text-danger" aria-label={t('photoCheck.badge.BAD')} />}
        {doc.status !== 'REJECTED' && <ExpiryChip expiresAt={expiresAt} requirementKey={requirementKey} />}
        <DocStatusBadge status={doc.status} className="mr-1" />
          {doc.status !== 'REJECTED' && <OfflineToggle doc={doc} caseId={caseId} />}
          <a
            href={fileUrl(doc.id)}
            target="_blank"
            rel="noreferrer"
            className="grid size-10 place-items-center rounded-lg text-primary transition hover:bg-sunken lg:size-9"
            aria-label={`${t('common.open')}: ${doc.originalName}`}
            title={t('common.open')}
          >
            <ExternalLink className="size-4" aria-hidden />
          </a>
          {canDelete && (
            <button
              type="button"
              onClick={() => onDelete(doc)}
              className="grid size-10 place-items-center rounded-lg text-danger transition hover:bg-danger-bg lg:size-9"
              aria-label={`${t('common.delete')}: ${doc.originalName}`}
              title={t('common.delete')}
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          )}
        </div>
      </div>
      {doc.status !== 'REJECTED' && <ExpiryHint expiresAt={expiresAt} requirementKey={requirementKey} />}
      <AiCheckCard docId={doc.id} checks={(doc as CaseDocument & { checks?: unknown }).checks} createdAt={doc.createdAt} rejected={doc.status === 'REJECTED'} onReupload={onReupload} />
      <RecognitionNotice
        caseId={caseId}
        docId={doc.id}
        createdAt={doc.createdAt}
        rejected={doc.status === 'REJECTED'}
        onReplace={
          onReupload
            ? async (file) => {
                // "Choose another file": the wrong / poor upload goes, the new one takes its place.
                if (canDelete) await api.delete(`/cases/${caseId}/documents/${doc.id}`).catch(() => undefined);
                onReupload(file);
              }
            : undefined
        }
      />
      {/* Rejected: the reason (or a generic line when the team gave none), the staff's red numbered marks on the scan and "Yenidən yüklə". */}
      {doc.status === 'REJECTED' && (
        <MarkedScan
          className="mt-1.5 mr-1.5 mb-1.5"
          src={fileUrl(doc.id)}
          mimeType={doc.mimeType}
          marks={marksOf(doc)}
          reason={doc.reviewNote ? `${t('pmom.reasonLabel')}: ${doc.reviewNote}` : t('pmom.rejectedNoReason')}
          onReupload={onReupload}
        />
      )}
    </motion.li>
  );
};

const RequirementCard = ({
  req,
  caseId,
  open,
  early = false,
  caseStatus,
  onChanged,
  onDelete,
}: {
  req: Requirement;
  caseId: string;
  /** The case's upload step for this stage is open (upload, delete own pending files). */
  open: boolean;
  /** Embassy documents before their hand-in step (upload is open, handing in is not). */
  early?: boolean;
  caseStatus: CaseStatus;
  onChanged: () => Promise<unknown>;
  onDelete: (doc: CaseDocument) => void;
}) => {
  const { t } = useTranslation();
  const { tr } = useL10n();
  const { user } = useAuth();
  const onError = useApiError();
  const errorMessage = useErrorMessage();
  const [steps, setSteps] = useState(false); // the step-by-step dialog
  const key = (req as Requirement & { key?: string | null }).key ?? null;
  // Upload here: the open step, or a new file in place of a rejected one (lib/docReplace; same rule as the server).
  const mode = clientUploadMode(caseStatus, req);
  // A replacement just went in: its check notices stay visible although the upload controls close again.
  const [replaced, setReplaced] = useState(false);
  // Replacing a rejected document: the chosen file waits for "Göndər" (a wrong pick can be changed first).
  const [staged, setStaged] = useState<File | null>(null);
  const stagedUrl = useMemo(() => (staged ? URL.createObjectURL(staged) : null), [staged]);
  useEffect(() => () => { if (stagedUrl) URL.revokeObjectURL(stagedUrl); }, [stagedUrl]);
  const canUpload = open || mode !== null;
  const showNotices = canUpload || replaced;
  const [progress, setProgress] = useState<number | null>(null);
  // Client-side quality check dialog and the server check result of the last upload.
  const { gate, dialog: checkDialog, checking } = useDocCheckGate();
  const [lastChecks, setLastChecks] = useState<unknown>(null);
  const [lastQuality, setLastQuality] = useState<Quality | null>(null);
  const [lastPhoto, setLastPhoto] = useState<PhotoCheck | null>(null);
  const docs = [...req.documents].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const description = tr(req.description);

  /** Fast path (drop / choose a file): the check dialog first, results as toasts. */
  const upload = async (file: File) => {
    // Client-side photo check (blur, light, edges); passport / ID photos also get the server MRZ expiry check.
    if (!(await gate(file, { requirementKey: key }))) return; // the client chose another file
    const problem = await sendFile(file);
    if (problem === null) toast.success(t('portal.docs.uploaded'));
    else toast.error(problem);
  };

  /** Sends one checked file: null = uploaded, else the translated error. */
  const sendFile = async (file: File): Promise<string | null> => {
    setLastChecks(null);
    setLastQuality(null);
    setLastPhoto(null);
    const form = new FormData();
    form.append('requirementId', req.id);
    form.append('file', file); // FileDrop already compressed an image (before its size check)
    setProgress(0);
    try {
      const { data } = await api.post<{ checks?: unknown }>(`/cases/${caseId}/documents`, form, {
        onUploadProgress: (e) => setProgress(e.total ? e.loaded / e.total : 0),
      });
      setLastChecks(data.checks ?? null);
      setLastQuality(qualityOf(data));
      setLastPhoto(photoCheckOf((data as { photoCheck?: unknown }).photoCheck));
      if (mode === 'replace') setReplaced(true);
      await onChanged();
      return null;
    } catch (err) {
      return errorMessage(err);
    } finally {
      setProgress(null);
    }
  };

  // Several page images → one PDF on the server (POST /cases/:id/documents/scan).
  const pagesRef = useRef<HTMLInputElement>(null);
  const [pdfProgress, setPdfProgress] = useState<number | null>(null);
  const uploadAsPdf = async (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (pagesRef.current) pagesRef.current.value = '';
    await sendPages(files);
  };
  /** Shared by the image picker and the camera scanner; false = not uploaded (the scanner stays open). */
  const sendPages = async (files: File[]): Promise<boolean> => {
    if (!files.length) return false;
    if (files.length > 20) {
      toast.error(t('expiry.scan.tooMany'));
      return false;
    }
    if (files.some((f) => !['image/jpeg', 'image/png'].includes(f.type))) {
      toast.error(t('expiry.scan.onlyImages'));
      return false;
    }
    const form = new FormData();
    form.append('requirementId', req.id);
    form.append('name', tr(req.title));
    for (const f of await optimizeImages(files)) form.append('pages', f);
    setLastChecks(null);
    setPdfProgress(0);
    try {
      const { data } = await api.post<{ checks?: unknown; pages: number }>(`/cases/${caseId}/documents/scan`, form, {
        onUploadProgress: (e) => setPdfProgress(e.total ? e.loaded / e.total : 0),
        timeout: 180_000,
      });
      setLastChecks(data.checks ?? null);
      setLastQuality(qualityOf(data));
      setLastPhoto(photoCheckOf((data as { photoCheck?: unknown }).photoCheck));
      toast.success(t('expiry.scan.done', { count: data.pages }));
      if (mode === 'replace') setReplaced(true);
      await onChanged();
      return true;
    } catch (err) {
      onError(err);
      return false;
    } finally {
      setPdfProgress(null);
    }
  };

  const vaultAdded = async (checks: unknown) => {
    setLastChecks(checks);
    if (mode === 'replace') setReplaced(true);
    await onChanged();
  };

  const missing = req.required && !isSatisfied(req);
  const state = requirementState(req.documents);

  return (
    <li id={`req-${req.id}`} className={clsx('scroll-mt-40 rounded-xl border p-4 transition-colors sm:p-5', missing && canUpload && state === 'waiting' ? 'border-warning-border bg-warning-bg' : ['bg-card', STATE_BORDER[state]])}>
      <div className="flex items-start gap-3">
        <DocThumb doc={docBehindStatus(req.documents)} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="min-w-0 font-sans text-[0.95rem] font-semibold break-words text-ink">{tr(req.title)}</h4>
            <DocGuideButton requirementKey={(req as Requirement & { key?: string | null }).key} title={tr(req.title)} />
            <RequirementStateChip state={state} />
            <span className={clsx('badge whitespace-nowrap', req.required ? 'border border-line bg-sunken text-ink' : 'bg-sunken text-muted')}>
              {req.required ? t('common.required') : t('common.optional')}
            </span>
          </div>
          {description && <p className="mt-1 text-sm leading-relaxed text-muted">{description}</p>}
        </div>
      </div>

      <div className="mt-3 space-y-3 sm:pl-[4.25rem]">
        {docs.length > 0 ? (
          <ul className="space-y-2">
            <AnimatePresence initial={false}>
              {docs.map((d) => (
                <DocRow
                  key={d.id}
                  caseId={caseId}
                  doc={d}
                  canDelete={open && d.uploadedById === user?.id && d.status !== 'ACCEPTED'}
                  onDelete={onDelete}
                  requirementKey={(req as Requirement & { key?: string | null }).key ?? null}
                  onReupload={canUpload && d.status !== 'ACCEPTED' ? (f) => void upload(f) : undefined}
                />
              ))}
            </AnimatePresence>
          </ul>
        ) : (
          !canUpload && <p className="text-xs text-muted italic">{t('portal.docs.notUploaded')}</p>
        )}
        {showNotices && lastChecks != null && <CheckResultNotice checks={lastChecks} onDismiss={() => setLastChecks(null)} />}
        {canUpload && <QualityNotice quality={lastQuality} onRetake={(f) => void upload(f)} onDismiss={() => setLastQuality(null)} />}
        {canUpload && <PhotoCheckNotice check={lastPhoto} onRetake={(f) => void upload(f)} onDismiss={() => setLastPhoto(null)} />}
        {canUpload && checking && (
          <p className="flex items-center gap-2 text-xs text-muted" role="status">
            <Clock className="size-3.5 animate-pulse" aria-hidden />
            {t('vault.check.checking')}
          </p>
        )}
        {/* Phones: one clear button, everything else is inside the steps; the fast path below stays for larger screens. */}
        {canUpload && (
          <button
            type="button"
            className={clsx('min-h-11 w-full sm:hidden!', state === 'waiting' ? 'btn-primary' : 'btn-secondary') /* rejected: the main button is "Yenidən yüklə" at the reason */}
            onClick={() => setSteps(true)}
            disabled={progress !== null || pdfProgress !== null}
            data-testid="upload-steps-open"
          >
            <ListOrdered className="size-4" aria-hidden />
            {t('cabFlow.up.start')}
            <span className="sr-only">: {tr(req.title)}</span>
          </button>
        )}
        {canUpload && progress !== null && !steps && (
          <p className="text-xs font-semibold text-ink sm:hidden" role="status">
            {t('portal.docs.uploading')} {Math.round(progress * 100)}%
          </p>
        )}
        {canUpload && <HowToShoot className="max-sm:hidden" requirementKey={key} title={tr(req.title)} />}
        {canUpload && staged && mode === 'replace' ? (
          <div className="rounded-xl max-sm:hidden border border-brand-500/40 bg-brand-50/60 p-3 dark:bg-brand-500/10" role="group" aria-label={t('portal.docs.stagedTitle')}>
            <p className="text-xs font-semibold text-ink">{t('portal.docs.stagedTitle')}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <FileText className="size-4 shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-sm text-ink" title={staged.name}>
                {staged.name} · {formatBytes(staged.size)}
              </span>
              {stagedUrl && (
                <a href={stagedUrl} target="_blank" rel="noreferrer" className="btn-ghost btn-sm">
                  <ExternalLink className="size-4" aria-hidden /> {t('portal.docs.stagedView')}
                </a>
              )}
              <button type="button" className="btn-secondary btn-sm" disabled={progress !== null} onClick={() => setStaged(null)}>
                {t('portal.docs.stagedChange')}
              </button>
              <button
                type="button"
                className="btn-primary btn-sm"
                disabled={progress !== null}
                onClick={async () => {
                  const file = staged;
                  await upload(file);
                  setStaged(null);
                }}
              >
                <Send className="size-4" aria-hidden /> {progress !== null ? `${Math.round(progress * 100)}%` : t('portal.docs.stagedSend')}
              </button>
            </div>
          </div>
        ) : (
          canUpload && (
            <div className="max-sm:hidden">
              <FileDrop
                onFile={mode === 'replace' ? async (f: File) => setStaged(f) : upload}
                progress={progress}
                compact={docs.length > 0}
                label={docs.length > 0 ? t('portal.docs.replace') : t('portal.docs.upload')}
              />
            </div>
          )
        )}
        {canUpload && (
          <div className="flex flex-wrap items-center gap-2 max-sm:hidden">
            <button type="button" className="btn-secondary btn-sm" onClick={() => setSteps(true)} disabled={progress !== null || pdfProgress !== null} data-testid="upload-steps-open-wide">
              <ListOrdered className="size-4" aria-hidden />
              {t('cabFlow.up.start')}
              <span className="sr-only">: {tr(req.title)}</span>
            </button>
            <input
              ref={pagesRef}
              type="file"
              multiple
              accept="image/jpeg,image/png"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => void uploadAsPdf(e.target.files)}
            />
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => pagesRef.current?.click()}
              disabled={pdfProgress !== null || progress !== null}
              title={t('expiry.scan.hint')}
            >
              <FileStack className="size-4" aria-hidden />
              {t('expiry.scan.button')}
            </button>
            {/* Biometric photo: live camera with the 35 × 45 face frame and the server photo check before the upload. */}
            {PHOTO_KEYS.includes((req as Requirement & { key?: string | null }).key ?? '') && <PhotoCameraButton onPhoto={upload} disabled={pdfProgress !== null || progress !== null} />}
            {/* Camera scanner: edge detection, perspective correction, enhancement → the same PDF endpoint. */}
            <ScanCameraButton onPages={sendPages} disabled={pdfProgress !== null || progress !== null} progress={pdfProgress} title={tr(req.title)} />
            {pdfProgress !== null ? (
              <span className="text-xs text-muted" role="status">
                {t('expiry.scan.uploading', { percent: Math.round(pdfProgress * 100) })}
              </span>
            ) : (
              <span className="text-xs text-muted">{t('expiry.scan.title')}</span>
            )}
          </div>
        )}
        {canUpload && (
          <div className="max-sm:hidden">
            <VaultPicker caseId={caseId} requirementId={req.id} compact onAdded={vaultAdded} />
          </div>
        )}
        {checkDialog}
        {/* Outside `canUpload`: after a replacement the upload closes again, the "sent" step still shows. */}
        <UploadSteps
          open={steps}
          onClose={() => setSteps(false)}
          title={tr(req.title)}
          description={description || undefined}
          requirementKey={key}
          caseId={caseId}
          requirementId={req.id}
          progress={progress}
          pdfProgress={pdfProgress}
          onUpload={sendFile}
          onPages={sendPages}
          onVault={vaultAdded}
          notices={
            <>
              {lastChecks != null && <CheckResultNotice checks={lastChecks} />}
              <QualityNotice quality={lastQuality} />
              <PhotoCheckNotice check={lastPhoto} />
            </>
          }
          doneText={early ? t('dprog.embassy.earlyHint') : open ? t('cabFlow.up.doneOpen', { button: t('portal.docs.submit') }) : t('cabFlow.up.doneReplace')}
        />
      </div>
    </li>
  );
};

/** Requirement checklist of one stage (INITIAL or EMBASSY), with upload, delete and submit actions. */
export const CaseDocuments = ({
  data,
  stage,
  onChanged,
}: {
  data: CaseDetail;
  stage: UploadStage;
  onChanged: () => Promise<unknown>;
}) => {
  const { t } = useTranslation();
  const { tr } = useL10n();
  const onError = useApiError();
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [toDelete, setToDelete] = useState<CaseDocument | null>(null);
  const [deleting, setDeleting] = useState(false);

  const reqs = data.requirements.filter((r) => r.stage === stage).sort((a, b) => a.sortOrder - b.sortOrder);
  if (!reqs.length) return null;

  const open = UPLOAD_STAGE[data.status] === stage;
  // Embassy documents while the client waits for the work contract: upload (and remove own pending files) now,
  // the hand-in follows in EMBASSY_DOCUMENTS (server lib/earlyEmbassy).
  const early = !open && stage === 'EMBASSY' && embassyUploadsEarly(data.status, data.requirements);
  // Upload step closed, but the team rejected a document here: it can be uploaded again (lib/docReplace).
  const replaceable = !open && !early && reqs.some((r) => clientUploadMode(data.status, r) === 'replace');
  const required = reqs.filter((r) => r.required);
  const missing = required.filter((r) => !isSatisfied(r));
  const doneCount = required.length - missing.length;
  const pct = ringPercent(doneCount, required.length);

  // The ring is complete: confetti once per case and stage on this device (only when this view saw it fill up; no server write).
  const seen = useRef<{ done: number; total: number } | null>(null);
  useEffect(() => {
    const now = { done: doneCount, total: required.length };
    if (reachedFull(seen.current, now)) celebrateOnce(`docs-ring:${data.id}:${stage}`, { count: 40 });
    seen.current = now;
  }, [doneCount, required.length, data.id, stage]);

  // The "Yoxlamaya göndər" button of the next-step bar on the same page (NextUpCard) opens the same confirmation.
  const canSubmit = open && missing.length === 0 && !submitting;
  useEffect(() => {
    if (!canSubmit) return;
    const onSubmitDocs = () => setConfirmSubmit(true);
    window.addEventListener(SUBMIT_DOCS_EVENT, onSubmitDocs);
    return () => window.removeEventListener(SUBMIT_DOCS_EVENT, onSubmitDocs);
  }, [canSubmit]);

  const submit = async () => {
    setSubmitting(true);
    try {
      await api.post(`/cases/${data.id}/submit`);
      toast.success(t('portal.events.DOCUMENTS_SUBMITTED'));
      celebrate({ count: 50 }); // documents handed in: success moment
      setConfirmSubmit(false);
      await onChanged();
      // The confirmation (status "in review") is at the top of the case page: go there instead of staying at the bottom.
      window.scrollTo({ top: 0, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    } catch (err) {
      onError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await api.delete(`/cases/${data.id}/documents/${toDelete.id}`);
      setToDelete(null);
      await onChanged();
    } catch (err) {
      onError(err);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section id={`docs-${stage.toLowerCase()}`} className="card scroll-mt-28 lg:scroll-mt-36 p-5 sm:p-6" aria-labelledby={`docs-title-${stage}`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h3 id={`docs-title-${stage}`} className="type-card-title text-xl">
            {stage === 'INITIAL' ? t('portal.docs.initialTitle') : t('portal.docs.embassyTitle')}
          </h3>
          {open ? (
            <p className="mt-1 text-xs text-muted">{t('portal.docs.formats')}</p>
          ) : early ? (
            <p className="mt-1 text-sm text-ink" data-testid="docs-embassy-early">
              {t('dprog.embassy.earlyHint')}
            </p>
          ) : replaceable ? (
            // After hand-in: only the rejected documents can be uploaded again.
            <p className="mt-1 flex items-start gap-1.5 text-sm font-medium text-danger-fg" data-testid="docs-replace-only">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {t('pmom.replaceOnly')}
            </p>
          ) : (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
              <Lock className="size-3.5" aria-hidden />
              {t('portal.docs.locked')}
            </p>
          )}
        </div>
        {required.length > 0 && (
          <div className="flex items-center gap-3" data-testid="docs-ring">
            <ProgressRing percent={pct} size={72} stroke={7} label={t('vizp.ring.aria', { done: doneCount, total: required.length })}>
              <span className="font-display text-sm font-semibold text-ink tabular-nums">
                {doneCount}/{required.length}
              </span>
            </ProgressRing>
            <div className="min-w-0 text-xs font-semibold text-muted">
              <span className="block">{t('common.required')}</span>
              {pct === 100 && <span className="block text-success-fg">{t('vizp.ring.ready')}</span>}
            </div>
          </div>
        )}
      </div>

      <ul className="mt-4 space-y-3">
        {reqs.map((r) => (
          <RequirementCard key={r.id} req={r} caseId={data.id} open={open || early} early={early} caseStatus={data.status} onChanged={onChanged} onDelete={setToDelete} />
        ))}
      </ul>

      {open && (
        <div className="mt-6 flex flex-col gap-4 rounded-xl bg-sunken p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="min-w-0 text-sm">
            {missing.length > 0 ? (
              <>
                <p className="flex items-center gap-2 font-semibold text-warning-fg">
                  <AlertCircle className="size-4 shrink-0" aria-hidden />
                  {t('portal.docs.missing')}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {t('portal.docs.missingList')} {missing.map((r) => tr(r.title)).join(', ')}
                </p>
              </>
            ) : (
              <p className="flex items-start gap-2 font-medium text-success">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
                {t(`portal.statusHelp.${data.status}`)}
              </p>
            )}
          </div>
          <button
            type="button"
            className="btn-primary w-full shrink-0 sm:w-auto"
            disabled={missing.length > 0 || submitting}
            onClick={() => setConfirmSubmit(true)}
          >
            <Send className="size-4" aria-hidden />
            {t('portal.docs.submit')}
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmSubmit}
        title={t('portal.docs.submit')}
        confirmLabel={t('portal.docs.submit')}
        busy={submitting}
        onConfirm={submit}
        onClose={() => setConfirmSubmit(false)}
      >
        {t('portal.docs.submitConfirm')}
      </ConfirmDialog>
      <ConfirmDialog
        open={!!toDelete}
        title={t('portal.docs.deleteConfirm')}
        confirmLabel={t('common.delete')}
        danger
        busy={deleting}
        onConfirm={remove}
        onClose={() => setToDelete(null)}
      >
        <span className="break-all">{toDelete?.originalName}</span>
      </ConfirmDialog>
    </section>
  );
};

export default CaseDocuments;
