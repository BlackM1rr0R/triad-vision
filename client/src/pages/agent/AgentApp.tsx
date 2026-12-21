import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { CircleUser, Coins, LayoutDashboard, PauseCircle, ShieldAlert, UserPlus, Users } from 'lucide-react';
import { PortalShell } from '@/components/portalShell/PortalShell'; // same header and navigation as the partner and employer cabinets
import { useAuth } from '@/lib/auth';
import { usePageTitle } from '@/lib/usePageTitle';
import { registerCopy } from '@/i18n';
import { pagesAgents } from '@/i18n/pagesAgents';
import { ErrorRetry, Loading, Section, useAgentMe } from '@/components/agents/portal';
import { errorCode } from '@/lib/api';
import { usePartnerMe } from '@/components/partnerPortal/api';
import AgentDashboardPage from './Dashboard';
import AgentReferralsPage from './Referrals';
import AgentEarningsPage from './Earnings';
import AgentProfilePage from './Profile';
import AgentLeadsPage from './Leads'; // "Yeni müştəri" form + my leads
import { PortalNotificationBell, PortalNotificationsPage } from '@/components/notifications/PortalNotifications';

registerCopy(pagesAgents);

/** Sections in order of importance: the first four stay in the phone bar, the rest are behind "More". */
const ORDER = ['/agent', '/agent/leads', '/agent/referrals', '/agent/earnings', '/agent/profile'];

/** Agent (partner) portal, mounted at /agent/* behind RequireAuth roles=['AGENT']. */
export default function AgentApp() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { data: me, isLoading, isError, error, refetch } = useAgentMe();
  usePageTitle(t('agents.portal.title'));
  // A referral partner's login without an Agent row belongs in the partner portal.
  const noAgent = isError && errorCode(error) === 'NO_AGENT_PROFILE';
  const partnerMe = usePartnerMe(noAgent);
  if (noAgent && partnerMe.data) return <Navigate to="/partner" replace />;

  const tabs = [
    { to: '/agent', label: t('agents.portal.nav.dashboard'), icon: LayoutDashboard, match: (p: string) => p === '/agent' || p === '/agent/' },
    { to: '/agent/referrals', label: t('agents.portal.nav.referrals'), icon: Users, match: (p: string) => p.startsWith('/agent/referrals') },
    { to: '/agent/leads', label: t('px.leads.nav'), icon: UserPlus, match: (p: string) => p.startsWith('/agent/leads') },
    { to: '/agent/earnings', label: t('agents.portal.nav.earnings'), icon: Coins, match: (p: string) => p.startsWith('/agent/earnings') },
    { to: '/agent/profile', label: t('agents.portal.nav.profile'), icon: CircleUser, match: (p: string) => p.startsWith('/agent/profile') },
  ];

  const onLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <PortalShell
      overline={t('agents.portal.title')}
      title={t('agents.portal.hello', { name: user?.firstName ?? '' })}
      subtitle={[me?.agent.code, user?.email].filter(Boolean).join(' · ')}
      status={
        me && (
          <span className={clsx('badge mt-1 sm:mt-2', me.agent.status === 'ACTIVE' ? 'bg-success-bg text-success-fg max-sm:hidden' : 'bg-warning-bg text-warning-fg')}>
            {t(`agents.agentStatus.${me.agent.status}`)}
          </span>
        )
      }
      actions={me && <PortalNotificationBell allTo="/agent/notifications" />}
      tabs={tabs}
      order={ORDER}
      layoutId="agent-tab"
      logout={{ label: t('agents.portal.logout'), run: () => void onLogout() }}
    >
      {isLoading || (noAgent && partnerMe.isLoading) ? (
        <Loading />
      ) : isError || !me ? (
        errorCode(error) === 'NO_AGENT_PROFILE' ? (
          <Section>
            <div className="flex items-start gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-danger-bg text-danger-fg">
                <ShieldAlert className="size-6" aria-hidden />
              </span>
              <p className="text-sm text-muted">{t('agents.portal.noProfile')}</p>
            </div>
          </Section>
        ) : (
          <ErrorRetry onRetry={() => refetch()} />
        )
      ) : (
        <>
          {me.agent.status === 'PAUSED' && (
            <div className="flex items-start gap-4 rounded-2xl border border-warning-border bg-warning-bg p-5">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-card text-warning-fg">
                <PauseCircle className="size-5" aria-hidden />
              </span>
              <div>
                <p className="font-semibold text-warning-fg">{t('agents.portal.pausedTitle')}</p>
                <p className="mt-1 text-sm text-warning-fg">{t('agents.portal.pausedText')}</p>
              </div>
            </div>
          )}
          <Routes>
            <Route index element={<AgentDashboardPage me={me} />} />
            <Route path="referrals" element={<AgentReferralsPage />} />
            <Route path="earnings" element={<AgentEarningsPage />} />
            <Route path="leads" element={<AgentLeadsPage me={me} />} />
            <Route path="notifications" element={<PortalNotificationsPage />} />
            <Route path="profile" element={<AgentProfilePage me={me} />} />
            <Route path="*" element={<Navigate to="/agent" replace />} />
          </Routes>
        </>
      )}
    </PortalShell>
  );
}
