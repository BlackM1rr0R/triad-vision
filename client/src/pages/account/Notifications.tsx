import { useTranslation } from 'react-i18next';
import { usePageTitle } from '@/lib/usePageTitle';
import { useOverview } from '@/components/portal/useOverview';
import { ManagerCard } from '@/components/portal/Dashboard';
import { useNextStep } from '@/components/portal/usePortalNav';
import { openActions } from '@/components/notifications/center/clientGroups';
import { NotificationCenterPage } from '@/components/notifications/center/NotificationCenter';
import { RuleChangesCard } from '@/components/ruleChanges/ClientRuleChanges'; // "Qayda dəyişiklikləri" (latest two)

/**
 * Messages › Notifications: the notification center (what waits for the client first, then today / this week / older; type filters, infinite scroll, read / unread,
 * realtime) with the contact card and "call me back" beside it. The settings live in the profile.
 */
export default function Notifications() {
  const { t } = useTranslation();
  usePageTitle(t('portal.notifications'));
  const { data: overview } = useOverview();
  const next = useNextStep();
  return (
    <NotificationCenterPage
      actions={openActions(next.data)}
      prefs={{ to: '/account/profile' }}
      aside={
        <>
          <RuleChangesCard />
          <ManagerCard c={overview?.activeCase ?? null} />
        </>
      }
    />
  );
}
