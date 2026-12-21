import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, BadgeCheck, Briefcase, CircleUser, Coins, FolderOpen, GraduationCap, HardDrive, LayoutDashboard, MessagesSquare, Network, PauseCircle, UserCog, Users } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { usePageTitle } from '@/lib/usePageTitle';
import { errorCode } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { pagesPartnerPortal } from '@/i18n/pagesPartnerPortal';
import { pagesCaseProcessing } from '@/i18n/pagesCaseProcessing'; // visa kind filter + "rədd" KPI
import { pagesPartnerClients } from '@/i18n/pagesPartnerClients'; // own clients, sign-up link
import { PortalShell } from '@/components/portalShell/PortalShell'; // header + navigation in the look of the client cabinet
import { accessOf, usePartnerMe } from '@/components/partnerPortal/api';
import { pagesPartnerAccess } from '@/i18n/pagesPartnerAccess'; // team, own folder, messages, vacancies, permission levels
import { ErrorRetry, Loading } from '@/components/partnerPortal/ui';
import PartnerDashboardPage from './Dashboard';
import PartnerClientsPage from './Clients';
import PartnerClientDetailPage from './ClientDetail';
import PartnerCommissionsPage from './Commissions';
import PartnerProfilePage from './Profile';
import PartnerPeoplePage from './People';
import PartnerStudentsPage from './Students'; // colleges / language schools (registers pagesPartnerSchools)
import PartnerTeamPage from './Team';
import PartnerDrivePage from './Drive';
import PartnerMessagesPage from './Messages';
import PartnerVacanciesPage from './Vacancies';
import PartnerCandidatesPage, { PartnerCandidateDetailPage } from './Candidates'; // German partner firms: candidates, decisions, interview slots
import PartnerReferralsPage, { PartnerReferralDetailPage } from './Referrals'; // referrers: own team (sub-referrers), registers pagesReferrers
import { PortalNotificationBell, PortalNotificationsPage } from '@/components/notifications/PortalNotifications';

registerCopy(pagesPartnerPortal);
registerCopy(pagesCaseProcessing);
registerCopy(pagesPartnerClients);
registerCopy(pagesPartnerAccess);

/** Which sections stay visible (phones: the first four of the login's own ones); the others are behind "More". */
const ORDER = ['/partner', '/partner/people', '/partner/clients', '/partner/candidates', '/partner/vacancies', '/partner/messages', '/partner/commissions', '/partner/students', '/partner/referrals', '/partner/drive', '/partner/team', '/partner/profile'];

/**
 * Referral-partner portal, mounted at /partner/* behind RequireAuth roles=['AGENT']. Only logins linked to a
 * ReferralPartner may use it; an AGENT without that link is sent to the agent portal (which handles the rest).
 */
export default function PartnerApp() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { data: me, isLoading, isError, error, refetch } = usePartnerMe();
  usePageTitle(t('partnerPortal.title'));

  if (isError && errorCode(error) === 'NO_PARTNER_PROFILE') return <Navigate to="/agent" replace />;

  // What this login may use (lib/partnerAccess on the server checks every request; this only hides the rest).
  const areas = accessOf(me).areas;
  const tabs = [
    { to: '/partner', label: t('partnerPortal.nav.dashboard'), icon: LayoutDashboard, match: (p: string) => p === '/partner' || p === '/partner/' },
    ...(!areas.clients ? [] : [{ to: '/partner/people', label: t('partnerClients.nav'), icon: Users, match: (p: string) => p.startsWith('/partner/people') }]),
    // Colleges and language schools: referred students (stage with consent, attendance / exam records).
    ...(areas.clients && (me?.partner.category === 'SCHOOL' || me?.partner.category === 'LANGUAGE_SCHOOL')
      ? [{ to: '/partner/students', label: t('partnerSchools.nav'), icon: GraduationCap, match: (p: string) => p.startsWith('/partner/students') }]
      : []),
    ...(areas.cases ? [{ to: '/partner/clients', label: t('partnerPortal.nav.clients'), icon: FolderOpen, match: (p: string) => p.startsWith('/partner/clients') }] : []),
    ...(areas.commissions ? [{ to: '/partner/commissions', label: t('partnerPortal.nav.commissions'), icon: Coins, match: (p: string) => p.startsWith('/partner/commissions') }] : []),
    ...(areas.messages ? [{ to: '/partner/messages', label: t('partnerAccess.nav.messages'), icon: MessagesSquare, match: (p: string) => p.startsWith('/partner/messages') }] : []),
    // German partner firms (not referrers): candidates proposed to them or of their own cases.
    ...(areas.candidates ? [{ to: '/partner/candidates', label: t('partnerFirms.nav'), icon: BadgeCheck, match: (p: string) => p.startsWith('/partner/candidates') }] : []),
    ...(areas.vacancies ? [{ to: '/partner/vacancies', label: t('partnerAccess.nav.vacancies'), icon: Briefcase, match: (p: string) => p.startsWith('/partner/vacancies') }] : []),
    ...(areas.drive ? [{ to: '/partner/drive', label: t('partnerAccess.nav.drive'), icon: HardDrive, match: (p: string) => p.startsWith('/partner/drive') }] : []),
    // Referrers: "Komandam / Alt-referallar" (own subtree, sub-referrer requests).
    ...(areas.referrals ? [{ to: '/partner/referrals', label: t('referrers.nav'), icon: Network, match: (p: string) => p.startsWith('/partner/referrals') }] : []),
    ...(areas.team ? [{ to: '/partner/team', label: t('partnerAccess.nav.team'), icon: UserCog, match: (p: string) => p.startsWith('/partner/team') }] : []),
    { to: '/partner/profile', label: t('partnerPortal.nav.profile'), icon: CircleUser, match: (p: string) => p.startsWith('/partner/profile') },
  ];

  const onLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <PortalShell
      overline={t('partnerPortal.title')}
      title={t('partnerPortal.hello', { name: user?.firstName ?? '' })}
      subtitle={[me?.partner.name, user?.email].filter(Boolean).join(' · ')}
      actions={me && <PortalNotificationBell allTo="/partner/notifications" />}
      tabs={tabs}
      order={ORDER}
      layoutId="partner-tab"
      links={me?.alsoAgent ? [{ to: '/agent', label: t('partnerPortal.agentPortal'), icon: ArrowUpRight }] : []}
      logout={{ label: t('partnerPortal.logout'), run: () => void onLogout() }}
    >
      {isLoading ? (
        <Loading />
      ) : isError || !me ? (
        <ErrorRetry onRetry={() => refetch()} />
      ) : (
        <>
          {!me.partner.active && (
            <div className="flex items-start gap-4 rounded-2xl border border-warning-border bg-warning-bg p-5">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-card text-warning-fg">
                <PauseCircle className="size-5" aria-hidden />
              </span>
              <div>
                <p className="font-semibold text-warning-fg">{t('partnerPortal.inactiveTitle')}</p>
                <p className="mt-1 text-sm text-warning-fg">{t('partnerPortal.inactiveText')}</p>
              </div>
            </div>
          )}
          <Routes>
            <Route index element={<PartnerDashboardPage me={me} />} />
            {areas.clients && <Route path="people" element={<PartnerPeoplePage me={me} />} />}
            {areas.clients && (me.partner.category === 'SCHOOL' || me.partner.category === 'LANGUAGE_SCHOOL') && <Route path="students" element={<PartnerStudentsPage me={me} />} />}
            {areas.cases && <Route path="clients" element={<PartnerClientsPage />} />}
            {areas.cases && <Route path="clients/:id" element={<PartnerClientDetailPage />} />}
            {areas.commissions && <Route path="commissions" element={<PartnerCommissionsPage />} />}
            {areas.messages && <Route path="messages" element={<PartnerMessagesPage />} />}
            {areas.candidates && <Route path="candidates" element={<PartnerCandidatesPage />} />}
            {areas.candidates && <Route path="candidates/:caseId" element={<PartnerCandidateDetailPage />} />}
            {areas.vacancies && <Route path="vacancies" element={<PartnerVacanciesPage me={me} />} />}
            {areas.drive && <Route path="drive" element={<PartnerDrivePage />} />}
            {areas.team && <Route path="team" element={<PartnerTeamPage />} />}
            {areas.referrals && <Route path="referrals" element={<PartnerReferralsPage />} />}
            {areas.referrals && <Route path="referrals/:id" element={<PartnerReferralDetailPage />} />}
            <Route path="notifications" element={<PortalNotificationsPage />} />
            <Route path="profile" element={<PartnerProfilePage me={me} />} />
            <Route path="*" element={<Navigate to="/partner" replace />} />
          </Routes>
        </>
      )}
    </PortalShell>
  );
}
