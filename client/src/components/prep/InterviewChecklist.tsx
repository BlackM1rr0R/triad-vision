import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { Check, ClipboardCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useLearningProgress } from '@/lib/learningProgress';
import { INTERVIEW_CHECKLIST, checkItemId } from './simulator';

/** Interview-day checklist (passport, appointment letter, contract, facts to know …); ticks saved per client (area "interview"). */
export const InterviewChecklist = ({ progress }: { progress: ReturnType<typeof useLearningProgress> }) => {
  const { t } = useTranslation();
  const done = INTERVIEW_CHECKLIST.filter((k) => progress.items.has(checkItemId(k))).length;
  const toggle = (key: string) => {
    const id = checkItemId(key);
    (progress.items.has(id) ? progress.undo(id) : progress.complete(id)).catch(() => toast.error(t('prep.page.error')));
  };
  return (
    <section className="card p-4 sm:p-5" aria-labelledby="isim-checklist">
      <h3 id="isim-checklist" className="flex items-center gap-2 text-base font-semibold text-ink">
        <ClipboardCheck className="size-4 text-link" aria-hidden /> {t('isim.checklistTitle')}
      </h3>
      <p className="mt-0.5 text-sm text-muted">{t('isim.checklistSub')}</p>
      <p className="mt-1 text-xs font-semibold text-muted">{t('isim.checklistProgress', { done, total: INTERVIEW_CHECKLIST.length })}</p>
      <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {INTERVIEW_CHECKLIST.map((k) => {
          const on = progress.items.has(checkItemId(k));
          return (
            <li key={k}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                disabled={progress.readOnly || progress.busy}
                onClick={() => toggle(k)}
                className="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left text-sm text-ink hover:bg-sunken disabled:cursor-not-allowed"
              >
                <span className={clsx('grid size-6 shrink-0 place-items-center rounded-md border-2', on ? 'border-success bg-success text-white' : 'border-line-strong bg-card')}>
                  {on && <Check className="size-3.5" aria-hidden />}
                </span>
                <span className={clsx(on && 'text-muted line-through')}>{t(`isim.check.${k}`)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {progress.readOnly && <p className="mt-2 text-xs text-muted">{t('isim.readOnly')}</p>}
    </section>
  );
};
