import { useTranslation } from 'react-i18next';
import { registerCopy } from '@/i18n';
import { pagesCabinetFlow } from '@/i18n/pagesCabinetFlow';
import type { usePortalNav } from './usePortalNav';
import { greetingFacts } from './greeting';

registerCopy(pagesCabinetFlow);

/** Under the client's name: "86 gündür birlikdəyik · Hədəf: Leipzig" (only what is known and allowed; one line on phones). */
export const GreetingLine = ({ nav }: { nav: Pick<ReturnType<typeof usePortalNav>, 'cases' | 'caseId' | 'next'> }) => {
  const { t } = useTranslation();
  const { days, city } = greetingFacts(nav.cases.find((c) => c.id === nav.caseId), nav.next.data);
  const parts = [
    days === null ? null : days === 0 ? t('cabFlow.greet.first') : days === 1 ? t('cabFlow.greet.day1') : t('cabFlow.greet.days', { n: days }),
    city ? t('cabFlow.greet.city', { city }) : null,
  ].filter(Boolean);
  if (!parts.length) return null;
  return (
    <p className="mt-0.5 text-xs text-muted max-sm:truncate sm:mt-1 sm:text-sm" data-testid="cabinet-greeting">
      {parts.join(' · ')}
    </p>
  );
};
