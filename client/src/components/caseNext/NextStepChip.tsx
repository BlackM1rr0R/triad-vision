import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { Compass } from 'lucide-react';
import { ruleText, TONE_STYLE, type NextStepSummary } from './api';

/**
 * Compact "Next step" of a cases-list row (server rules only). `dense`: one line (compact table).
 * `caseId`: the chip links to the case page, on the tab where the step is done (?tab=). A step that waits for the
 * team gets a red / amber "Sizdən gözlənilir" badge; one that waits for the client is muted ("Müştəridən gözlənilir").
 */
export const NextStepChip = ({ step, dense, className, caseId }: { step: NextStepSummary | null | undefined; dense?: boolean; className?: string; caseId?: string }) => {
  const { t } = useTranslation();
  if (!step) return <span className={clsx('text-xs text-muted', className)}>—</span>;
  const staff = step.waiting === 'staff';
  const client = step.waiting === 'client';
  // The team's own step is the one shown when the top step waits for the client.
  const shown = staff && step.staffCode && step.staffCode !== step.code ? { code: step.staffCode, params: step.staffParams ?? {} } : step;
  const text = ruleText(t, shown);
  const urgent = step.tone === 'urgent';
  const chip = (
    <span
      className={clsx(
        'inline-flex max-w-full items-start gap-1 rounded-md px-1.5 text-[11px] leading-snug font-semibold ring-1',
        dense ? 'py-0.5' : 'py-1',
        client ? 'bg-sunken text-muted ring-line' : TONE_STYLE[step.tone],
        caseId && 'transition hover:brightness-95',
        className,
      )}
      title={`${staff ? `${t('caseNext.waiting.staff')}: ` : client ? `${t('caseNext.waiting.client')}: ` : ''}${text}`}
    >
      {staff ? (
        <span className={clsx('shrink-0 rounded px-1 text-[10px] font-bold tracking-wide uppercase', urgent ? 'bg-danger-fg text-white' : 'bg-warning-fg text-white')}>{t('caseNext.waiting.staff')}</span>
      ) : client ? (
        <span className="shrink-0 rounded bg-card px-1 text-[10px] font-semibold ring-1 ring-line">{t('caseNext.waiting.client')}</span>
      ) : (
        <Compass className="mt-px size-3 shrink-0" aria-hidden />
      )}
      <span className={dense ? 'min-w-0 truncate' : 'line-clamp-2 min-w-0'}>{text}</span>
      {step.more > 0 && <span className="shrink-0">{t('caseNext.chip.more', { count: step.more })}</span>}
    </span>
  );
  if (!caseId) return chip;
  const to = `/admin/cases/${caseId}${step.tab && step.tab !== 'overview' ? `?tab=${step.tab}` : ''}`;
  return (
    <Link to={to} className="inline-flex max-w-full" onClick={(e) => e.stopPropagation()} aria-label={text}>
      {chip}
    </Link>
  );
};
