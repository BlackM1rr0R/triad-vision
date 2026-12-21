import { useEffect, useRef } from 'react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { Ban, Check, X } from 'lucide-react';
import { stepLabel } from '@/components/portal/stepLabel';
import type { CaseStatus } from '@/lib/types';
import type { CaseStages } from '../types';

/**
 * The stages of a case as the client sees them: the same eight steps, names (portal.steps / contractByType) and
 * current step. The states come from the server's single source (lib/docProgress buildOverview → `stats.stages`),
 * so staff and client never look at two different versions. Nothing is shown when the server could not compute them.
 */
const useStageLabel = (status: CaseStatus, visaType?: string | null) => {
  const { t } = useTranslation();
  return (key: string) =>
    key === 'result' && status === 'REJECTED' ? t('admin.case.stepper.rejected') : key === 'result' && status === 'APPROVED' ? t('admin.case.stepper.approved') : stepLabel(t, key, visaType);
};

const Cancelled = () => {
  const { t } = useTranslation();
  return (
    <p className="inline-flex items-center gap-1.5 rounded-md bg-sunken px-2.5 py-1 text-xs font-semibold text-muted">
      <Ban className="size-3.5" aria-hidden /> {t('admin.case.stepper.cancelled')}
    </p>
  );
};

type Props = { stages?: CaseStages | null; status: CaseStatus; visaType?: string | null };

/** Full row of the eight steps (Ümumi tab); scrolls sideways on narrow screens, opened at the current step. */
export const WorkflowStepper = ({ stages, status, visaType }: Props) => {
  const { t } = useTranslation();
  const label = useStageLabel(status, visaType);
  const listRef = useRef<HTMLOListElement>(null);
  const currentKey = stages?.steps.find((s) => s.state === 'current')?.key;
  useEffect(() => {
    const list = listRef.current;
    const el = list?.querySelector<HTMLElement>('[aria-current="step"]');
    if (list && el && list.scrollWidth > list.clientWidth) list.scrollLeft = el.offsetLeft - (list.clientWidth - el.offsetWidth) / 2;
  }, [currentKey]);
  if (!stages?.steps.length) return null;
  const steps = stages.steps;
  return (
    <div>
      {status === 'CANCELLED' && (
        <div className="mb-3">
          <Cancelled />
        </div>
      )}
      <ol ref={listRef} tabIndex={0} className="rounded-md relative flex items-start overflow-x-auto py-1 [scrollbar-width:thin]" aria-label={t('admin.case.stepper.aria')}>
        {steps.map((s, i) => {
          const failed = status === 'REJECTED' && s.key === 'result';
          const done = s.state === 'done';
          const active = s.state === 'current';
          return (
            <li key={s.key} className="flex min-w-[88px] flex-1 flex-col items-center text-center" aria-current={active ? 'step' : undefined}>
              <div className="flex w-full items-center">
                <span className={clsx('h-0.5 flex-1', i === 0 ? 'bg-transparent' : steps[i - 1].state === 'done' ? 'bg-primary' : 'bg-line')} />
                <span
                  className={clsx(
                    'grid size-7 shrink-0 place-items-center rounded-full border-2 text-[11px] font-bold transition',
                    failed && 'border-danger bg-danger text-white',
                    !failed && done && 'border-primary bg-primary text-primary-contrast',
                    !failed && active && 'border-primary bg-card text-link ring-4 ring-focus/15',
                    !failed && !done && !active && 'border-line bg-card text-muted',
                  )}
                  aria-hidden
                >
                  {failed ? <X className="size-3.5" /> : done ? <Check className="size-3.5" /> : i + 1}
                </span>
                <span className={clsx('h-0.5 flex-1', i === steps.length - 1 ? 'bg-transparent' : done ? 'bg-primary' : 'bg-line')} />
              </div>
              <span className={clsx('mt-1.5 px-1 text-[11px] leading-tight', active ? 'font-bold text-ink' : done ? 'font-medium text-ink' : 'font-medium text-muted')}>
                {label(s.key)}
                <span className="sr-only"> ({t(`caseLayout.stage.${s.state}`)})</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

/** One line + eight segments: "Mərhələ 4 / 8 · Səfirlik sənədləri" (next-step card, quick preview of the cases list). */
export const StageStrip = ({ stages, status, visaType, className }: Props & { className?: string }) => {
  const { t } = useTranslation();
  const label = useStageLabel(status, visaType);
  if (!stages?.steps.length) return null;
  const steps = stages.steps;
  const at = steps.findIndex((s) => s.state === 'current');
  const finished = status === 'APPROVED' || status === 'REJECTED';
  const next = at >= 0 ? steps[at + 1] : undefined;
  return (
    <div className={className}>
      {status === 'CANCELLED' ? (
        <Cancelled />
      ) : (
        <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-muted">
          <span>
            {at >= 0 && <>{t('caseLayout.stage.of', { n: at + 1, total: steps.length })} · </>}
            <span className="font-semibold text-ink">{at >= 0 ? label(steps[at].key) : finished ? label('result') : null}</span>
          </span>
          {next && <span>{t('caseLayout.stage.next', { stage: label(next.key) })}</span>}
        </p>
      )}
      <ol className="mt-1.5 flex gap-1" aria-label={t('admin.case.stepper.aria')}>
        {steps.map((s) => (
          <li
            key={s.key}
            className={clsx(
              'h-1.5 flex-1 rounded-full',
              status === 'REJECTED' && s.key === 'result' ? 'bg-danger' : s.state === 'done' ? 'bg-primary' : s.state === 'current' ? 'bg-highlight' : 'bg-line',
            )}
            aria-current={s.state === 'current' ? 'step' : undefined}
            title={label(s.key)}
          >
            <span className="sr-only">
              {label(s.key)} ({t(`caseLayout.stage.${s.state}`)})
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
};
