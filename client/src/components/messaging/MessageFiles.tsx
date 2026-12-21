import { useState } from 'react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { FileText, FileX2, Image as ImageIcon } from 'lucide-react';
import { registerCopy } from '@/i18n';
import { pagesMessageFiles } from '@/i18n/pagesMessageFiles';
import { fileSizeLabel, messageFileUrl, type MessageFileInfo } from './attachments';

registerCopy(pagesMessageFiles);

const extOf = (name: string) => (/\.([a-z0-9]{1,5})$/i.exec(name)?.[1] ?? '').toUpperCase();

/** A picture of a message: its preview, opens the full picture. Falls back to a file row when it cannot be shown. */
const Picture = ({ f, single, pending }: { f: MessageFileInfo; single: boolean; pending?: boolean }) => {
  const { t } = useTranslation();
  const [broken, setBroken] = useState(false);
  if (broken) return <FileRow f={f} pending={pending} />;
  const img = (
    <img
      src={f.previewUrl ?? messageFileUrl(f.id, true)}
      width={f.width ?? undefined}
      height={f.height ?? undefined}
      alt={f.name}
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
      className={clsx('block w-full bg-card object-cover', single ? 'h-auto max-h-72' : 'aspect-square')}
    />
  );
  const box = clsx('block overflow-hidden rounded-xl border border-current/20', single ? 'w-56 max-w-full' : 'min-w-0');
  return pending ? (
    <span className={box}>{img}</span>
  ) : (
    <a href={messageFileUrl(f.id)} target="_blank" rel="noopener noreferrer" className={clsx(box, 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current')} aria-label={t('chatFiles.open', { name: f.name })}>
      {img}
    </a>
  );
};

/** Any other file (or one that is gone): icon, name, type and size. Colours follow the bubble (currentColor). */
const FileRow = ({ f, pending }: { f: MessageFileInfo; pending?: boolean }) => {
  const { t, i18n } = useTranslation();
  const Icon = f.purgedAt ? FileX2 : f.mimeType.startsWith('image/') ? ImageIcon : FileText;
  const body = (
    <>
      <Icon className="size-5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-sm font-semibold break-all">{f.name}</span>
        <span className="block text-xs">{f.purgedAt ? t('chatFiles.purged') : [extOf(f.name), fileSizeLabel(f.size, i18n.resolvedLanguage)].filter(Boolean).join(' · ')}</span>
      </span>
    </>
  );
  const cls = 'flex min-h-12 w-full max-w-72 items-center gap-2.5 rounded-xl border border-current/25 px-3 py-2 text-left';
  return f.purgedAt || pending ? (
    <span className={cls}>{body}</span>
  ) : (
    <a href={messageFileUrl(f.id)} target="_blank" rel="noopener noreferrer" className={clsx(cls, 'transition-colors hover:bg-current/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current')} aria-label={t('chatFiles.open', { name: f.name })}>
      {body}
    </a>
  );
};

/** Photos and documents of a chat message: pictures as previews, everything else as rows. */
export const MessageFiles = ({ files, pending }: { files?: MessageFileInfo[] | null; /** Not sent yet: shown, not clickable. */ pending?: boolean }) => {
  if (!files?.length) return null;
  const pictures = files.filter((f) => !f.purgedAt && (f.hasThumb || f.previewUrl));
  const rest = files.filter((f) => !pictures.includes(f));
  return (
    <div className="space-y-1.5" data-testid="message-files">
      {pictures.length > 0 && (
        <div className={clsx(pictures.length > 1 && 'grid w-56 max-w-full grid-cols-2 gap-1.5')}>
          {pictures.map((f) => (
            <Picture key={f.id} f={f} single={pictures.length === 1} pending={pending} />
          ))}
        </div>
      )}
      {rest.map((f) => (
        <FileRow key={f.id} f={f} pending={pending} />
      ))}
    </div>
  );
};
