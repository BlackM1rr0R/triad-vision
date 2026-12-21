import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { ChevronDown, Sparkles } from 'lucide-react';
import { CaseAiSummary } from '@/components/aiStaff/CaseAiSummary';
import { CaseAiChecks } from '@/components/aiCase/CaseAiChecks';
import { useStaffNav } from '@/components/command/navPrefs';
import { registerFold } from './sections';

/**
 * The AI cards of the case at the bottom of "Ümumi", folded until someone opens them (kept per user, navPrefs
 * `ui.caseAi`). Folded cards are not mounted; open ones only show stored results: a check runs on its own button.
 * A link to one of the cards (#case-ai, #case-ai-summary) opens the fold for this visit.
 */
export const AiFold = ({ caseId }: { caseId: string }) => {
  const { t } = useTranslation();
  const { ui, setUi } = useStaffNav();
  const [jumped, setJumped] = useState(false);
  useEffect(() => registerFold(['case-ai', 'case-ai-summary'], () => setJumped(true)), []);
  const open = jumped || !!ui.caseAi;
  return (
    <section>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="case-ai-cards"
        onClick={() => {
          setJumped(false);
          setUi({ caseAi: !open });
        }}
        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-line bg-card px-4 py-2.5 text-left transition-colors hover:border-line-strong"
      >
        <Sparkles className="size-4 shrink-0 text-muted" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">{t('caseLayout.ai.title')}</span>
          <span className="block text-xs text-muted">{t('caseLayout.ai.hint')}</span>
        </span>
        <ChevronDown className={clsx('size-4 shrink-0 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      <div id="case-ai-cards" hidden={!open}>
        {open && (
          <div className="stack-page pt-4">
            <div id="case-ai-summary">
              <CaseAiSummary caseId={caseId} />
            </div>
            <CaseAiChecks caseId={caseId} />
          </div>
        )}
      </div>
    </section>
  );
};
