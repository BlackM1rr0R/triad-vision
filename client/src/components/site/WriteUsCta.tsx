import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MessageSquareText } from 'lucide-react';
import clsx from 'clsx';
import { buttonClass } from '@/components/ui/Button';
import { registerCopy } from '@/i18n';
import { pagesWriteUs } from '@/i18n/pagesWriteUs';

registerCopy(pagesWriteUs);

/** Where a request form used to be: a short card that leads to the single "Bizə yazın" message form (/contact#write-us). */
export const WriteUsCta = ({ className }: { className?: string }) => {
  const { t } = useTranslation();
  return (
    <div className={clsx('flex flex-col gap-4 rounded-3xl border border-line bg-card p-6 shadow-[var(--tv-shadow-card)] sm:flex-row sm:items-center sm:p-8', className)}>
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-link" aria-hidden>
        <MessageSquareText className="size-6" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-lg font-semibold text-ink">{t('writeUs.title')}</h2>
        <p className="mt-1 text-sm text-muted">{t('writeUs.text')}</p>
      </div>
      <Link to="/contact#write-us" className={buttonClass()}>
        {t('writeUs.button')}
      </Link>
    </div>
  );
};
