import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { AlertTriangle, ArrowLeft, ArrowRight, Camera, Check, CheckCircle2, ExternalLink, FileStack, FileText, FolderOpen, Send, XCircle } from 'lucide-react';
import { api, formatBytes } from '@/lib/api';
import { checkFile, isImageFile, type DocCheckIssue } from '@/lib/docCheck';
import { isTouchDevice } from '@/lib/scanner/client';
import { registerCopy } from '@/i18n';
import { pagesCabinetFlow } from '@/i18n/pagesCabinetFlow';
import { Modal } from '@/components/ui/Modal';
import { Spinner } from '@/components/ui/Spinner';
import { HowToShootBody, useClientGuide } from '@/components/docGuide/HowToShoot';
import { precheckOnServer } from '@/components/vault/DocCheckDialog';
import { VaultPicker } from '@/components/vault/VaultPicker';
import { PHOTO_KEYS, PhotoCheckNotice, photoCheckOf, type PhotoCheck } from '@/components/uploadAi/PhotoCheckNotice';
import { PhotoCameraButton } from '@/components/uploadAi/PhotoCamera';
import { ScanCameraButton } from '@/components/scanner/ScanCameraButton';
import { ACCEPT, prepareFile } from './FileDrop';

registerCopy(pagesCabinetFlow);

const STEPS = ['guide', 'choose', 'check', 'done'] as const;
type Step = (typeof STEPS)[number];

/** Which step is open, as a row of four and as text ("Addım 2 / 4"). */
const StepRow = ({ step }: { step: Step }) => {
  const { t } = useTranslation();
  const at = STEPS.indexOf(step);
  return (
    <div>
      <p className="text-xs font-semibold text-muted tabular-nums" aria-live="polite">
        {t('cabFlow.up.step', { n: at + 1, total: STEPS.length })}
      </p>
      <ol className="mt-2 grid grid-cols-4 gap-1.5">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === at ? 'step' : undefined} className="min-w-0">
            <span className={clsx('block h-1.5 rounded-full', i <= at ? 'bg-primary' : 'bg-line')} aria-hidden />
            <span className={clsx('mt-1 block text-xs break-words', i === at ? 'font-semibold text-ink' : 'text-muted')}>{t(`cabFlow.up.steps.${s}`)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
};

type CheckState = { busy: boolean; issues: DocCheckIssue[]; photo: PhotoCheck | null };

/**
 * One document, step by step: example and tips → camera or file → look at it and the automatic checks → sent. The same
 * building blocks, limits and endpoints as the fast path of the requirement card (`onUpload`, `onPages`, the vault);
 * nothing is sent before "Sənədi göndər", except scanned pages and vault documents, which have their own confirmation.
 */
export const UploadSteps = ({
  open,
  onClose,
  title,
  description,
  requirementKey,
  caseId,
  requirementId,
  progress,
  pdfProgress,
  onUpload,
  onPages,
  onVault,
  notices,
  doneText,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  requirementKey: string | null;
  caseId: string;
  requirementId: string;
  /** 0..1 while the file / the scanned pages are being sent. */
  progress: number | null;
  pdfProgress: number | null;
  /** Sends the checked file: null = sent, else what went wrong. */
  onUpload: (file: File) => Promise<string | null>;
  onPages: (files: File[]) => Promise<boolean>;
  onVault: (checks: unknown) => Promise<unknown>;
  /** The server's findings about the file that was just sent. */
  notices: ReactNode;
  doneText: string;
}) => {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>('guide');
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [check, setCheck] = useState<CheckState>({ busy: false, issues: [], photo: null });
  const [imageFailed, setImageFailed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const pagesInput = useRef<HTMLInputElement>(null);
  const guide = useClientGuide(open ? requirementKey : null).data;
  const biometric = PHOTO_KEYS.includes(requirementKey ?? '');
  const sending = progress !== null || pdfProgress !== null;

  // Every opening starts at the example.
  useEffect(() => {
    if (!open) return;
    setStep('guide');
    setFile(null);
    setProblem(null);
  }, [open]);

  // A new step: focus its heading (screen readers hear where they are, the keyboard continues from there).
  const lastStep = useRef<Step>('guide');
  useEffect(() => {
    if (open && lastStep.current !== step) heading.current?.focus();
    lastStep.current = step;
  }, [open, step]);

  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  // The same checks as the fast path (lib/docCheck, passport expiry from the MRZ, biometric photo rules); none stores the file.
  useEffect(() => {
    setImageFailed(false);
    if (!file) return;
    let alive = true;
    setCheck({ busy: true, issues: [], photo: null });
    void (async () => {
      const local = await checkFile(file).catch(() => null);
      const issues = local?.issues ?? [];
      const blocked = local?.level === 'error';
      const server = blocked ? [] : await precheckOnServer(file, { requirementKey });
      let photo: PhotoCheck | null = null;
      if (!blocked && biometric && ['image/jpeg', 'image/png'].includes(file.type)) {
        const form = new FormData();
        form.append('file', file);
        // Offline or rate limited: the check after the upload still runs.
        photo = await api.post<{ photoCheck: unknown }>('/photo-check', form, { timeout: 15_000 }).then((r) => photoCheckOf(r.data.photoCheck), () => null);
      }
      if (alive) setCheck({ busy: false, issues: [...issues, ...server], photo });
    })();
    return () => {
      alive = false;
    };
  }, [file, requirementKey, biometric]);

  const pick = async (picked: File | null | undefined) => {
    if (!picked) return;
    setProblem(null);
    setPreparing(true);
    try {
      const { file: ready, problem: why } = await prepareFile(picked);
      if (why) {
        setProblem(t(why));
        return;
      }
      setFile(ready);
      setStep('check');
    } finally {
      setPreparing(false);
    }
  };
  const pages = async (files: File[]) => {
    const ok = await onPages(files);
    if (ok) setStep('done');
    return ok;
  };
  const send = async () => {
    if (!file || check.busy || blocked || sending) return;
    setProblem(null);
    const why = await onUpload(file);
    if (why === null) setStep('done');
    else setProblem(`${t('cabFlow.up.failed')} ${why}`);
  };

  const blocked = check.issues.some((i) => i.level === 'error');
  const percent = Math.round((progress ?? 0) * 100);
  const other = 'btn-secondary min-h-11 w-full justify-start text-left whitespace-normal';
  const choice = 'flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 border-line bg-card p-3 text-left transition outline-none hover:border-primary hover:bg-sunken focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-focus/30 disabled:opacity-60';
  const hiddenInput = { type: 'file' as const, className: 'sr-only', tabIndex: -1, 'aria-hidden': true };

  const head = (text: string) => (
    <h3 ref={heading} tabIndex={-1} className="text-lg leading-snug font-semibold text-ink outline-none">
      {text}
    </h3>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      eyebrow={t('cabFlow.up.title')}
      size="lg"
      mobile="full"
      zIndex={78}
      busy={sending}
      initialFocus={heading}
      footer={
        <>
          {(step === 'choose' || step === 'check') && (
            <button type="button" className="btn-secondary mr-auto min-h-11" disabled={sending || preparing} onClick={() => { setProblem(null); setStep(step === 'check' ? 'choose' : 'guide'); }}>
              <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
              {step === 'check' ? t('cabFlow.up.another') : t('cabFlow.up.back')}
            </button>
          )}
          {step === 'guide' && (
            <button type="button" className="btn-primary min-h-11 max-sm:w-full" onClick={() => setStep('choose')}>
              {t('cabFlow.up.next')}
              <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
            </button>
          )}
          {step === 'check' && !blocked && (
            <button type="button" className="btn-primary min-h-11" disabled={check.busy || sending} onClick={() => void send()} data-testid="upload-steps-send">
              {sending ? <Spinner className="size-4" /> : <Send className="size-4" aria-hidden />}
              {sending ? t('cabFlow.up.sending', { percent }) : t('cabFlow.up.send')}
            </button>
          )}
          {step === 'done' && (
            <button type="button" className="btn-primary min-h-11 max-sm:w-full" onClick={onClose}>
              {t('cabFlow.up.close')}
            </button>
          )}
        </>
      }
    >
      <div className="space-y-5" data-testid="upload-steps" data-step={step}>
        <StepRow step={step} />

        {step === 'guide' && (
          // Focusable: on small screens the example is longer than the screen and has no control of its own to scroll it by keyboard.
          <div className="space-y-4 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary" role="region" aria-label={t('cabFlow.up.steps.guide')} tabIndex={0}>
            {head(t('cabFlow.up.guideTitle'))}
            {description && <p className="text-sm leading-relaxed text-ink">{description}</p>}
            <HowToShootBody requirementKey={requirementKey} title={title} examples={guide?.examples} />
          </div>
        )}

        {step === 'choose' && (
          <div className="space-y-4">
            {head(t('cabFlow.up.chooseTitle'))}
            {problem && (
              <p role="alert" className="flex gap-2 rounded-lg border border-danger-border bg-danger-bg px-3 py-2 text-sm text-danger-fg">
                <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> {problem}
              </p>
            )}
            <input {...hiddenInput} ref={fileInput} accept={ACCEPT} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void pick(f); }} data-testid="upload-steps-file" />
            <input {...hiddenInput} ref={cameraInput} accept="image/*" capture="environment" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void pick(f); }} />
            <input {...hiddenInput} ref={pagesInput} accept="image/jpeg,image/png" multiple onChange={(e) => { const list = Array.from(e.target.files ?? []); e.target.value = ''; if (list.length) void pages(list); }} />
            <div className="space-y-2.5">
              {/* A biometric photo is taken with the face frame below; everything else with the phone's own camera. */}
              {isTouchDevice() && !biometric && (
                <button type="button" className={choice} disabled={preparing || sending} onClick={() => cameraInput.current?.click()}>
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl chip-sky" aria-hidden>
                    <Camera className="size-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink">{t('cabFlow.up.photo')}</span>
                    <span className="block text-sm text-muted">{t('cabFlow.up.photoHint')}</span>
                  </span>
                </button>
              )}
              {biometric && <PhotoCameraButton onPhoto={(f) => pick(f)} disabled={preparing || sending} className={clsx(other, 'min-h-14')} />}
              <button type="button" className={choice} disabled={preparing || sending} onClick={() => fileInput.current?.click()}>
                <span className="grid size-11 shrink-0 place-items-center rounded-xl chip-soft" aria-hidden>
                  <FolderOpen className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold text-ink">{t('cabFlow.up.file')}</span>
                  <span className="block text-sm break-words text-muted">{t('cabFlow.up.fileHint')}</span>
                </span>
              </button>
            </div>
            <div role="group" aria-label={t('cabFlow.up.moreWays')} className="space-y-2">
              <p className="type-overline text-muted" aria-hidden>{t('cabFlow.up.moreWays')}</p>
              <ScanCameraButton onPages={pages} disabled={preparing || sending} progress={pdfProgress} title={title} className={other} />
              <button type="button" className={other} disabled={preparing || sending} onClick={() => pagesInput.current?.click()}>
                <FileStack className="size-4 shrink-0" aria-hidden />
                {t('expiry.scan.button')}
              </button>
              <div className="[&>button]:min-h-11 [&>button]:w-full [&>button]:justify-start [&>button]:px-5">
                <VaultPicker
                  caseId={caseId}
                  requirementId={requirementId}
                  compact
                  onAdded={async (checks) => {
                    setStep('done');
                    await onVault(checks);
                  }}
                />
              </div>
            </div>
            <p role="status" className="flex items-center gap-2 text-sm text-ink empty:hidden">
              {preparing ? t('cabFlow.up.preparing') : pdfProgress !== null ? t('expiry.scan.uploading', { percent: Math.round(pdfProgress * 100) }) : null}
            </p>
          </div>
        )}

        {step === 'check' && file && (
          <div className="space-y-4">
            <div>
              {head(t('cabFlow.up.checkTitle'))}
              <p className="mt-1 text-sm text-muted">{t('cabFlow.up.checkText')}</p>
            </div>
            <div className="overflow-hidden rounded-2xl border border-line bg-sunken">
              {url && isImageFile(file) && !imageFailed ? (
                <img src={url} alt={t('cabFlow.up.previewAlt', { name: file.name })} className="mx-auto max-h-[45dvh] w-full object-contain" onError={() => setImageFailed(true)} />
              ) : (
                <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                  <FileText className="size-12 text-muted" aria-hidden />
                  <p className="text-sm text-muted">{t('cabFlow.up.noPreview')}</p>
                </div>
              )}
              <div className="flex items-center gap-3 border-t border-line bg-card px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate text-ink" title={file.name}>
                  {file.name} · {formatBytes(file.size)}
                </span>
                {url && (
                  <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 font-semibold text-link hover:underline">
                    <ExternalLink className="size-4" aria-hidden /> {t('portal.docs.stagedView')}
                  </a>
                )}
              </div>
            </div>
            <div role="status">
              {check.busy ? (
                <p className="flex items-center gap-2 text-sm text-ink">
                  <Spinner className="size-4" /> {t('cabFlow.up.checking')}
                </p>
              ) : check.issues.length ? (
                <div className={clsx('rounded-xl border px-3 py-2.5 text-sm', blocked ? 'border-danger-border bg-danger-bg text-danger-fg' : 'border-warning-border bg-warning-bg text-warning-fg')}>
                  <p className="font-semibold">{t(blocked ? 'cabFlow.up.blocked' : 'cabFlow.up.warn')}</p>
                  <ul className="mt-1.5 space-y-1.5">
                    {check.issues.map((i) => (
                      <li key={i.code} className="flex gap-2">
                        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> <span>{t(i.key, i.params)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                !check.photo && (
                  <p className="flex items-center gap-2 text-sm font-medium text-success-fg">
                    <Check className="size-4 shrink-0" aria-hidden /> {t('cabFlow.up.looksOk')}
                  </p>
                )
              )}
            </div>
            <PhotoCheckNotice check={check.photo} />
            {progress !== null && (
              <div className="h-2 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-label={t('ui.uploadProgress')} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
              </div>
            )}
            {problem && (
              <p role="alert" className="flex gap-2 rounded-lg border border-danger-border bg-danger-bg px-3 py-2 text-sm text-danger-fg">
                <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> {problem}
              </p>
            )}
          </div>
        )}

        {step === 'done' && (
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-3 pt-2 text-center">
              <CheckCircle2 className="size-14 text-success" aria-hidden />
              {head(t('cabFlow.up.doneTitle'))}
              <p className="max-w-[50ch] text-sm text-ink">{doneText}</p>
            </div>
            {notices}
          </div>
        )}
      </div>
    </Modal>
  );
};

export default UploadSteps;
