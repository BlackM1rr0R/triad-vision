import { useState } from 'react';
import clsx from 'clsx';
import { FileImage, FileText, FileUp, type LucideIcon } from 'lucide-react';
import { fileUrl, getImpersonation } from '@/lib/api';

/** Phone photos can be several MB: above this only the icon is shown (the full file opens from the documents area). */
const MAX_PREVIEW_BYTES = 3 * 1024 * 1024;
const PREVIEW_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export interface ThumbDoc {
  id: string;
  mimeType: string;
  size: number;
}

/**
 * Small picture of an uploaded document. Images come from the client's own authorised file endpoint (/api/files/:id,
 * loaded lazily, only when near the screen); PDFs, large and broken files show a file-type icon. Decorative: the
 * document's title stands next to it. Staff viewing the cabinet as the client get icons only: a picture that loads by
 * itself would enter their name in the client's "who viewed my documents" list without them opening anything.
 */
export function DocThumb({ doc, icon, className }: { doc: ThumbDoc | null | undefined; icon?: LucideIcon; className?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  const image = !!doc && PREVIEW_TYPES.includes(doc.mimeType);
  const Icon = icon ?? (!doc ? FileUp : image ? FileImage : FileText);
  return (
    <span className={clsx('grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-sunken text-muted', className)} aria-hidden>
      {doc && image && doc.size <= MAX_PREVIEW_BYTES && broken !== doc.id && getImpersonation() === null ? (
        <img src={fileUrl(doc.id)} alt="" loading="lazy" decoding="async" draggable={false} className="size-full object-cover" onError={() => setBroken(doc.id)} />
      ) : (
        <Icon className="size-6" />
      )}
    </span>
  );
}
