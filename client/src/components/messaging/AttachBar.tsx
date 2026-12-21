import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { AlertCircle, Camera, CheckCircle2, FileText, FolderOpen, Paperclip, RotateCw, X } from 'lucide-react';
import { registerCopy } from '@/i18n';
import { pagesMessageFiles } from '@/i18n/pagesMessageFiles';
import { ACCEPT } from '@/components/portal/FileDrop';
import type { Attachments } from './attachments';

registerCopy(pagesMessageFiles);

/** Open / closed state of the file options, shared by the paperclip and the panel. */
export const useAttachPanel = () => {
  const id = useId();
  const [open, setOpen] = useState(false);
  return { id, open, setOpen };
};
type Panel = ReturnType<typeof useAttachPanel>;

/** The paperclip of a composer (44 px). */
export const AttachButton = ({ panel, disabled, className }: { panel: Panel; disabled?: boolean; className?: string }) => {
  const { t } = useTranslation();
  const label = panel.open ? t('chatFiles.attachClose') : t('chatFiles.attach');
  return (
    <button
      type="button"
      className={clsx('grid size-11 shrink-0 place-items-center rounded-xl transition hover:bg-sunken hover:text-ink disabled:opacity-60', panel.open ? 'bg-sunken text-ink' : 'text-muted', className)}
      aria-label={label}
      title={label}
      aria-expanded={panel.open}
      aria-controls={panel.id}
      disabled={disabled}
      onClick={() => panel.setOpen(!panel.open)}
      data-testid="chat-attach"
    >
      <Paperclip className="size-5" aria-hidden />
    </button>
  );
};

/** One file of the message being written: picture or icon, state, retry, remove. */
const Chip = ({ a, att }: { a: Attachments['items'][number]; att: Attachments }) => {
  const { t } = useTranslation();
  const failed = a.status === 'error';
  const state = failed ? t(`chatFiles.err.${a.error ?? 'failed'}`) : a.status === 'ready' ? t('chatFiles.ready') : t('chatFiles.uploading', { percent: a.percent });
  return (
    <li className={clsx('@container relative flex min-w-0 items-center gap-2 overflow-hidden rounded-xl border bg-card py-1 pr-1 pl-2', failed ? 'border-danger-border' : 'border-line')}>
      {a.previewUrl ? <img src={a.previewUrl} alt="" className="size-9 shrink-0 rounded-lg object-cover" /> : <FileText className="size-5 shrink-0 text-muted" aria-hidden />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-semibold text-ink">{a.name}</span>
        <span className={clsx('flex items-start gap-1 text-xs', failed ? 'text-danger-fg' : a.status === 'ready' ? 'text-success-fg' : 'text-muted')} role={failed ? 'alert' : undefined}>
          {failed ? <AlertCircle className="mt-0.5 size-3 shrink-0" aria-hidden /> : a.status === 'ready' ? <CheckCircle2 className="mt-0.5 size-3 shrink-0" aria-hidden /> : null}
          <span className="min-w-0 tabular-nums wrap-anywhere">{state}</span>
        </span>
      </span>
      {failed && a.canRetry && (
        <button type="button" className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold text-link hover:bg-sunken" onClick={() => att.retry(a.key)} aria-label={t('chatFiles.retryFile', { name: a.name })}>
          <RotateCw className="size-3.5" aria-hidden /> <span className="@max-3xs:hidden" aria-hidden>{t('chatFiles.retry')}</span>
        </button>
      )}
      <button type="button" className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-ink" onClick={() => att.remove(a.key)} aria-label={t('chatFiles.remove', { name: a.name })} title={t('chatFiles.remove', { name: a.name })}>
        <X className="size-4" aria-hidden />
      </button>
      {a.status === 'uploading' && (
        <span className="absolute inset-x-0 bottom-0 h-1 bg-sunken" role="progressbar" aria-valuenow={a.percent} aria-valuemin={0} aria-valuemax={100} aria-label={a.name}>
          <span className="block h-full bg-primary transition-[width] motion-reduce:transition-none" style={{ width: `${a.percent}%` }} />
        </span>
      )}
    </li>
  );
};

/**
 * Above a composer: the file options (camera on touch screens, file picker, what belongs elsewhere) while the paperclip
 * is open, and the files chosen for the message. Renders nothing when there is neither.
 */
export const AttachArea = ({ panel, att, hint, className, onAdded }: { panel: Panel; att: Attachments; /** Note under the buttons, e.g. where official documents belong. */ hint?: ReactNode; className?: string; onAdded?: () => void }) => {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);
  // The area grows above the composer: keep the composer in view (inbox column, drawer and sheet scroll on their own).
  const rootRef = useRef<HTMLDivElement | null>(null);
  const count = att.items.length;
  const before = useRef({ open: panel.open, count });
  useEffect(() => {
    const grew = (panel.open && !before.current.open) || count > before.current.count;
    before.current = { open: panel.open, count };
    if (grew) rootRef.current?.nextElementSibling?.scrollIntoView({ block: 'nearest' });
  }, [panel.open, count]);
  const picked = (el: HTMLInputElement) => {
    const files = Array.from(el.files ?? []);
    el.value = ''; // the same file can be chosen again after it was removed
    if (!files.length) return;
    if (att.add(files)) toast.error(t('chatFiles.err.many'));
    panel.setOpen(false);
    onAdded?.();
  };
  return (
    <div ref={rootRef} className={clsx((panel.open || att.items.length > 0) && className)}>
      <div id={panel.id} hidden={!panel.open} className="rounded-xl border border-line bg-sunken p-2.5">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary min-h-11 flex-1 justify-center pointer-fine:hidden!" disabled={att.full} onClick={() => cameraRef.current?.click()}>
            <Camera className="size-4 shrink-0" aria-hidden /> {t('chatFiles.photo')}
          </button>
          <button type="button" className="btn-secondary min-h-11 flex-1 justify-center" disabled={att.full} onClick={() => fileRef.current?.click()}>
            <FolderOpen className="size-4 shrink-0" aria-hidden /> {t('chatFiles.choose')}
          </button>
        </div>
        <p className="mt-2 text-xs text-muted">{t('chatFiles.limits')}</p>
        {hint && <div className="mt-1.5 text-xs text-ink">{hint}</div>}
      </div>
      <input ref={fileRef} type="file" hidden multiple accept={ACCEPT} onChange={(e) => picked(e.currentTarget)} data-testid="chat-file-input" />
      <input ref={cameraRef} type="file" hidden accept="image/*" capture="environment" onChange={(e) => picked(e.currentTarget)} />
      {att.items.length > 0 && (
        <>
          <ul className={clsx('grid max-h-44 gap-1.5 overflow-y-auto grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))]', panel.open && 'mt-2')} aria-label={t('chatFiles.list')}>
            {att.items.map((a) => (
              <Chip key={a.key} a={a} att={att} />
            ))}
          </ul>
          {att.blocked && (
            <p className="mt-1 text-xs text-muted" role="status">
              {att.uploading ? t('chatFiles.wait') : t('chatFiles.fix')}
            </p>
          )}
        </>
      )}
    </div>
  );
};
