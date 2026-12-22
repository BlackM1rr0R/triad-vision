import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { History, X } from 'lucide-react';
import { registerCopy } from '@/i18n';
import { pagesClientCare } from '@/i18n/pagesClientCare';
import type { FormDraft } from '@/lib/formDraft';

registerCopy(pagesClientCare);

/** "Yarımçıq qalan məlumatlarınızı bərpa etdik · Təmizlə" — shown while a restored draft (lib/formDraft) is in the form. */
export const DraftRestoredNote = ({ draft, className }: { draft: FormDraft; className?: string }) => {
  const { t } = useTranslation();
  if (!draft.restored) return null;
  return (
    <p role="status" className={clsx('flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line bg-sunken px-3 py-2 text-xs text-ink/80', className)}>
      <History className="size-3.5 shrink-0 text-muted" aria-hidden />
      <span className="min-w-0 flex-1">{t('ccare.draft.restored')}</span>
      <button type="button" className="inline-flex min-h-8 items-center gap-1 font-semibold text-link hover:underline" onClick={draft.discard}>
        <X className="size-3.5" aria-hidden /> {t('ccare.draft.clear')}
      </button>
    </p>
  );
};
