import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import { usePageTitle } from '@/lib/usePageTitle';
import { registerCopy } from '@/i18n';
import { pagesFirstWeeks } from '@/i18n/pagesFirstWeeks';
import { First30DaysCard, MyGermanyCard } from '@/components/portal/FirstWeeks';
import { useOverview } from '@/components/portal/useOverview';
import { usePortalNav } from '@/components/portal/usePortalNav';

registerCopy(pagesFirstWeeks);

/**
 * /account/life-guide — "Almaniyada həyat kitabçası": the first month in Germany by week, personalised by the destination
 * city (lib/lifeGuide). Readable at any time; the steps can be ticked once the visa is approved or the client is in Germany.
 */
export default function AccountLifeGuide() {
  const { t } = useTranslation();
  usePageTitle(t('fw.first30.pageTitle'));
  const overview = useOverview();
  const { stage } = usePortalNav();
  const approved = (overview.data?.cases ?? []).some((c) => c.status === 'APPROVED') || stage === 'IN_GERMANY';
  const locked = !overview.isLoading && !approved;
  return (
    <div className="space-y-5">
      <div>
        <h2 className="type-page-title">{t('fw.first30.pageTitle')}</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted">{t('fw.first30.pageSub')}</p>
      </div>
      {locked && (
        <p className="flex gap-2 rounded-xl border border-line bg-sunken px-4 py-3 text-sm text-ink/85">
          <Info className="mt-0.5 size-4 shrink-0 text-link" aria-hidden /> {t('fw.first30.notYet')}
        </p>
      )}
      <First30DaysCard full locked={locked} />
      {approved && <MyGermanyCard />}
    </div>
  );
}
