import { Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { Briefcase, Building2, ClipboardList, Clock3, FileSignature, FileText, Handshake, LayoutDashboard, Package, ShieldAlert, ShieldCheck, Users, Video, Workflow } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { usePageTitle } from '@/lib/usePageTitle';
import { registerCopy, registerLazyCopy } from '@/i18n';
import pagesJobs from '@/i18n/pagesJobs?lazy-copy';
import { pagesSign } from '@/i18n/pagesSign';
import { PortalShell } from '@/components/portalShell/PortalShell'; // header + navigation in the look of the client cabinet
import { useJobLabels } from '@/components/jobs/labels';
import { COMPANY_STATUS_TONE } from '@/components/jobs/types';
import { CompanyInvoices } from '@/components/company/CompanyInvoices';
import { CompanyQuotes } from '@/components/company/CompanyQuotes';
import { pagesQuotes } from '@/i18n/pagesQuotes';
import { CompanyDashboard } from '@/components/company/CompanyDashboard';
import { CompanyVacancies, CompanyVacancyEditor } from '@/components/company/CompanyVacancies';
import { CompanyCandidatesArea } from '@/components/pool/CompanyPool'; // proposed candidates + anonymous candidate pool
import { CompanyWorkers } from '@/components/company/CompanyWorkers';
import { CompanyProfile } from '@/components/company/CompanyProfile';
import { CompanyInterviews } from '@/components/company/Interviews';
import { Loading, Section, useCompany } from '@/components/company/shared';
import { CompanyContracts } from '@/components/company/CompanyContracts';
import { CompanyForms } from '@/components/company/CompanyForms'; // official forms to complete + sign (Erklärung zum Beschäftigungsverhältnis)
import { pagesOfficialForms } from '@/i18n/pagesOfficialForms';
import { CompanyAvv, useCompanyAvv } from '@/components/company/CompanyAvv'; // AVV (Art. 28 DSGVO): shown once the owner approved the template
import { pagesAvv } from '@/i18n/pagesAvv';
import { CompanyRequests } from '@/components/requests/CompanyRequests';
import { pagesRequests } from '@/i18n/pagesRequests';
import { PortalNotificationBell, PortalNotificationsPage } from '@/components/notifications/PortalNotifications';
import { CompanyLogo } from '@/components/jobs/CompanyLogo';
import { CompanyPipeline } from '@/components/pipeline/CompanyPipeline'; // candidate pipeline: board / list / arrivals strip (live)
import { CompanyConfigurator } from '@/components/configurator/CompanyConfigurator'; // package configurator → offer request
import { pagesEmployerPipeline } from '@/i18n/pagesEmployerPipeline';
import { pagesConfigurator } from '@/i18n/pagesConfigurator';
import { CompanyNovruzCard } from '@/components/novruz/CompanyNovruzCard'; // Novruz greeting cards for the own workers
import { CompanyGate, useCompanyAccess, type CompanyPerm } from '@/components/company/access'; // employer roles (menu + page gates; the server enforces)

registerLazyCopy(pagesJobs); // only the copy of the language in use, awaited before the page renders (vite/lazyCopy.ts)
registerCopy(pagesSign);
registerCopy(pagesRequests);
registerCopy(pagesQuotes);
registerCopy(pagesOfficialForms);
registerCopy(pagesAvv);
registerCopy(pagesEmployerPipeline);
registerCopy(pagesConfigurator);

/** Which sections stay visible (phones: the first four the member may open); the others are behind "More". */
const ORDER = ['/company', '/company/candidates', '/company/vacancies', '/company/workers', '/company/interviews', '/company/requests', '/company/pipeline', '/company/contracts', '/company/forms', '/company/invoices', '/company/quotes'];

/** Employer portal, mounted at /company/* behind RequireAuth roles=['COMPANY']. */
export default function CompanyApp() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const L = useJobLabels();
  const { data: company, isLoading, isError, refetch } = useCompany();
  const avv = useCompanyAvv(); // 404 until the AVV template is approved → no tab
  const access = useCompanyAccess();
  usePageTitle(t('jobsArea.portal.title'));

  type Tab = { to: string; label: string; icon: typeof Briefcase; match: (p: string) => boolean; all?: CompanyPerm[]; any?: CompanyPerm[] };
  const allTabs: Tab[] = [
    { to: '/company', label: t('jobsArea.portal.nav.dashboard'), icon: LayoutDashboard, match: (p: string) => p === '/company' || p === '/company/' },
    { to: '/company/vacancies', label: t('jobsArea.portal.nav.vacancies'), icon: Briefcase, match: (p: string) => p.startsWith('/company/vacancies') },
    { to: '/company/candidates', label: t('jobsArea.portal.nav.candidates'), icon: Users, match: (p: string) => p.startsWith('/company/candidates'), all: ['viewCandidatePool'] },
    { to: '/company/requests', label: t('requests.nav'), icon: ClipboardList, match: (p: string) => p.startsWith('/company/requests'), any: ['viewPipeline', 'createRequests'] },
    { to: '/company/pipeline', label: t('employerPipeline.nav'), icon: Workflow, match: (p: string) => p.startsWith('/company/pipeline'), all: ['viewPipeline'] },
    { to: '/company/workers', label: t('jobsArea.portal.nav.workers'), icon: Handshake, match: (p: string) => p.startsWith('/company/workers') || p.startsWith('/company/novruz-card'), all: ['viewWorkers'] },
    { to: '/company/interviews', label: t('ops.company.title'), icon: Video, match: (p: string) => p.startsWith('/company/interviews') },
    { to: '/company/contracts', label: t('esign.portal.companyTitle'), icon: FileSignature, match: (p: string) => p.startsWith('/company/contracts'), any: ['viewContracts', 'signEzb', 'signAvv'] },
    { to: '/company/forms', label: t('officialForms.company.nav'), icon: FileText, match: (p: string) => p.startsWith('/company/forms'), all: ['fillEzb', 'viewSalaries'] },
    ...(avv.isSuccess ? [{ to: '/company/avv', label: t('avv.nav'), icon: ShieldCheck, match: (p: string) => p.startsWith('/company/avv'), any: ['signAvv', 'viewContracts'] as CompanyPerm[] }] : []),
    { to: '/company/configurator', label: t('packageConfigurator.nav'), icon: Package, match: (p: string) => p.startsWith('/company/configurator'), all: ['manageBilling'] },
    { to: '/company/quotes', label: t('companyQuotes.nav'), icon: FileSignature, match: (p: string) => p.startsWith('/company/quotes'), all: ['viewInvoices'] },
    { to: '/company/invoices', label: t('jobsArea.portal.nav.invoices'), icon: FileText, match: (p: string) => p.startsWith('/company/invoices'), all: ['viewInvoices'] },
    { to: '/company/profile', label: t('jobsArea.portal.nav.profile'), icon: Building2, match: (p: string) => p.startsWith('/company/profile') },
  ];
  const tabs = allTabs.filter((tab) => access.can(...(tab.all ?? [])) && (!tab.any || access.canAny(...tab.any)));

  const suspended = company?.status === 'SUSPENDED';
  const onLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <PortalShell
      overline={t('jobsArea.portal.title')}
      title={company?.name ?? ' '}
      subtitle={`${t('jobsArea.portal.hello', { name: user?.firstName ?? '' })} · ${user?.email ?? ''}`}
      logo={company?.logo && <CompanyLogo logo={company.logo} name={company.name} className="size-10 sm:mt-1 sm:size-16" />}
      status={company && <span className={clsx('badge mt-1 sm:mt-2', COMPANY_STATUS_TONE[company.status], company.status === 'ACTIVE' && 'max-sm:hidden')}>{L.companyStatus(company.status)}</span>}
      actions={company && <PortalNotificationBell allTo="/company/notifications" />}
      tabs={suspended ? [] : tabs}
      order={ORDER}
      layoutId="company-tab"
      logout={{ label: t('nav.logout'), run: () => void onLogout() }}
    >
      {isLoading ? (
        <Loading />
      ) : isError || !company ? (
        <Section>
          <p className="text-sm text-muted">{t('jobsArea.errors.generic')}</p>
          <button type="button" className="btn-ghost btn-sm mt-4" onClick={() => refetch()}>
            {t('jobsArea.common.retry')}
          </button>
        </Section>
      ) : suspended ? (
        <Section>
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-danger-bg text-danger-fg">
              <ShieldAlert className="size-6" aria-hidden />
            </span>
            <div>
              <p className="type-section-title text-ink">{t('jobsArea.portal.suspendedTitle')}</p>
              <p className="mt-1 text-sm text-muted">{t('jobsArea.portal.suspendedText')}</p>
              <Link to="/contact" className="btn-primary btn-sm mt-4">
                {t('jobsArea.portal.contactUs')}
              </Link>
            </div>
          </div>
        </Section>
      ) : (
        <>
          {company.status === 'PENDING' && (
            <div className="flex items-start gap-4 rounded-2xl border border-warning-border bg-warning-bg p-5">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-card text-warning-fg">
                <Clock3 className="size-5" aria-hidden />
              </span>
              <div>
                <p className="font-semibold text-warning-fg">{t('jobsArea.portal.pendingTitle')}</p>
                <p className="mt-1 text-sm text-warning-fg">{t('jobsArea.portal.pendingText')}</p>
              </div>
            </div>
          )}
          <Routes>
            <Route index element={<CompanyDashboard />} />
            <Route path="vacancies" element={<CompanyVacancies company={company} />} />
            <Route path="vacancies/new" element={<CompanyGate all={['manageVacancies']}><CompanyVacancyEditor company={company} /></CompanyGate>} />
            {/* The editor only with manageVacancies (the server refuses saves anyway): others see the no-access notice. */}
            <Route path="vacancies/:id" element={<CompanyGate all={['manageVacancies']}><CompanyVacancyEditor company={company} /></CompanyGate>} />
            <Route path="candidates/*" element={<CompanyGate all={['viewCandidatePool']}><CompanyCandidatesArea /></CompanyGate>} />
            <Route path="requests/*" element={<CompanyGate any={['viewPipeline', 'createRequests']}><CompanyRequests /></CompanyGate>} />
            <Route path="pipeline" element={<CompanyGate all={['viewPipeline']}><CompanyPipeline /></CompanyGate>} />
            <Route path="workers" element={<CompanyGate all={['viewWorkers']}><CompanyWorkers /></CompanyGate>} />
            <Route path="novruz-card" element={<CompanyGate all={['viewWorkers']}><CompanyNovruzCard /></CompanyGate>} />
            <Route path="interviews" element={<CompanyInterviews />} />
            <Route path="contracts" element={<CompanyGate any={['viewContracts', 'signEzb', 'signAvv']}><CompanyContracts /></CompanyGate>} />
            <Route path="contracts/:signerId" element={<CompanyGate any={['viewContracts', 'signEzb', 'signAvv']}><CompanyContracts /></CompanyGate>} />
            <Route path="forms" element={<CompanyGate all={['fillEzb', 'viewSalaries']}><CompanyForms /></CompanyGate>} />
            <Route path="forms/:id" element={<CompanyGate all={['fillEzb', 'viewSalaries']}><CompanyForms /></CompanyGate>} />
            <Route path="avv" element={<CompanyGate any={['signAvv', 'viewContracts']}><CompanyAvv /></CompanyGate>} />
            <Route path="configurator" element={<CompanyGate all={['manageBilling']}><CompanyConfigurator /></CompanyGate>} />
            <Route path="quotes" element={<CompanyGate all={['viewInvoices']}><CompanyQuotes /></CompanyGate>} />
            <Route path="quotes/:id" element={<CompanyGate all={['viewInvoices']}><CompanyQuotes /></CompanyGate>} />
            <Route path="invoices" element={<CompanyGate all={['viewInvoices']}><CompanyInvoices /></CompanyGate>} />
            <Route path="notifications" element={<PortalNotificationsPage />} />
            <Route path="profile" element={<CompanyProfile company={company} />} />
            <Route path="*" element={<Navigate to="/company" replace />} />
          </Routes>
        </>
      )}
    </PortalShell>
  );
}
