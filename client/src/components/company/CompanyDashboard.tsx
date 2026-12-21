import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ErrorState } from '@/components/ui/ErrorState';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Briefcase, CalendarCheck, Handshake, Plus, UserCheck, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { STEP_KEYS } from '@/lib/caseStatus';
import { useL10n } from '@/lib/l10n';
import type { L10n } from '@/lib/types';
import { fmtDate } from '@/components/admin/labels';
import { buttonClass } from '@/components/ui';
import { ScorePill } from '@/components/jobs/MatchMeter';
import type { AnonProfile } from '@/components/jobs/types';
import { Employer, SearchEmpty } from '@/components/illustrations';
import { SkeletonBlock } from '@/components/ui/Skeleton';
import { NextTaskCard } from '@/components/portalShell/NextTaskCard';
import { companyTasks } from '@/components/portalShell/tasks';
import { useMySignatures } from '@/components/esign/MySignatures';
import { Empty, Kpi, Loading, Section } from './shared';
import { useCompanyAccess } from './access';
import { NovruzBanner } from '@/components/novruz/NovruzInfo'; // Novruz reminder, 1–21 March

interface Dashboard {
  company: { status: string; name: string };
  vacancies: Partial<Record<'DRAFT' | 'PENDING' | 'OPEN' | 'CLOSED', number>>;
  applications: Partial<Record<'PROPOSED' | 'INTERVIEW' | 'ACCEPTED' | 'REJECTED', number>>;
  workers: { total: number; approved: number; byStep: number[] };
  awaitingDecision: { id: string; matchScore: number | null; updatedAt: string; vacancy: { id: string; title: L10n }; candidate: AnonProfile }[];
}

/**
 * "Do this now": only from answers this member may load anyway (same requests and cache keys as the pages behind
 * the links), and only for what the member may act on. Nothing is asked before the member's permissions are known.
 */
const CompanyNext = ({ d }: { d: Dashboard }) => {
  const { data: access, can, canAny, canDo } = useCompanyAccess();
  const known = !!access;
  const signatures = useMySignatures({ enabled: known && canAny('viewContracts', 'signEzb', 'signAvv') });
  const forms = useQuery({
    queryKey: ['company-forms'],
    queryFn: async () => (await api.get<{ open: number }>('/company/forms')).data,
    enabled: known && can('fillEzb', 'viewSalaries') && canDo('submitEzb'),
  });
  const quotes = useQuery({
    queryKey: ['company-quotes'],
    queryFn: async () => (await api.get<{ quotes: { status: string }[] }>('/company/quotes')).data.quotes,
    enabled: known && can('viewInvoices') && canDo('respondQuotes'),
  });
  // In review: the notice above says what happens next; tasks start once the account is open.
  if (d.company.status === 'PENDING') return null;
  // Wait for the answers: the card must not say "nothing to do" first and change a moment later.
  if (signatures.isLoading || forms.isLoading || quotes.isLoading) return <SkeletonBlock className="h-44 rounded-3xl" />;
  const vacancies = known && can('manageVacancies');
  const tasks = companyTasks({
    candidates: known && canDo('decideCandidates') ? d.applications.PROPOSED : undefined,
    sign: signatures.data?.filter((x) => x.myTurn).length,
    forms: forms.data?.open,
    quotes: quotes.data?.filter((x) => x.status === 'SENT' || x.status === 'VIEWED').length,
    drafts: vacancies ? d.vacancies.DRAFT : undefined,
    vacancies: vacancies ? Object.values(d.vacancies).reduce((a, n) => a + (n ?? 0), 0) : undefined,
  });
  return <NextTaskCard tasks={tasks} area="company" />;
};

export const CompanyDashboard = () => {
  const { t } = useTranslation();
  const { tr } = useL10n();
  const { can } = useCompanyAccess(); // cosmetic: the server refuses what the member may not do
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['company-dashboard'],
    queryFn: async () => (await api.get<Dashboard>('/company/dashboard')).data,
  });
  if (isError) return <ErrorState onRetry={() => void refetch()} />;
  if (isLoading || !data) return <Loading />;
  const maxStep = Math.max(1, ...data.workers.byStep);

  return (
    <div className="space-y-4 sm:space-y-6">
      <CompanyNext d={data} />
      <NovruzBanner />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi
          label={t('jobsArea.portal.dashboard.openVacancies')}
          value={data.vacancies.OPEN ?? 0}
          hint={t('jobsArea.portal.dashboard.pendingHint', { count: data.vacancies.PENDING ?? 0 })}
          icon={Briefcase}
        />
        <Kpi label={t('jobsArea.portal.dashboard.proposed')} value={data.applications.PROPOSED ?? 0} hint={t('jobsArea.portal.dashboard.proposedHint')} icon={UserCheck} tone="violet" />
        <Kpi label={t('jobsArea.portal.dashboard.interviews')} value={data.applications.INTERVIEW ?? 0} icon={CalendarCheck} tone="warn" />
        <Kpi
          label={t('jobsArea.portal.dashboard.workers')}
          value={data.workers.total}
          hint={t('jobsArea.portal.dashboard.approvedHint', { count: data.workers.approved })}
          icon={Handshake}
          tone="good"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Section
          title={t('jobsArea.portal.dashboard.awaiting')}
          icon={Users}
          actions={
            <Link to="/company/candidates" className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-link hover:text-link-hover">
              {t('jobsArea.portal.dashboard.viewAll')} <ArrowRight className="size-3.5" />
            </Link>
          }
        >
          {data.awaitingDecision.length === 0 ? (
            <Empty icon={UserCheck} illustration={<SearchEmpty className="w-32" />} title={t('jobsArea.portal.dashboard.noAwaiting')} text={t('jobsArea.portal.dashboard.noAwaitingText')} />
          ) : (
            <ul className="divide-y divide-line">
              {data.awaitingDecision.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{a.candidate.name}</p>
                    <p className="truncate text-xs text-muted">
                      {[a.candidate.profession, tr(a.vacancy.title)].filter(Boolean).join(' · ')} · {fmtDate(a.updatedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <ScorePill score={a.matchScore} />
                    <Link to="/company/candidates" className="btn-ghost btn-sm">
                      {t('jobsArea.portal.dashboard.decide')}
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title={t('jobsArea.portal.dashboard.workersByStep')} icon={Handshake}>
          {data.workers.total === 0 ? (
            <Empty icon={Handshake} illustration={<Employer className="w-32" />} title={t('jobsArea.portal.workers.empty')} text={t('jobsArea.portal.workers.emptyText')} />
          ) : (
            <ul className="space-y-3">
              {STEP_KEYS.map((k, i) => (
                <li key={k} className="grid grid-cols-[minmax(0,9rem)_1fr_2rem] items-center gap-3 text-sm">
                  <span className="truncate text-ink">{t(`portal.steps.${k}`)}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-sunken">
                    <span className="block h-full rounded-full bg-primary" style={{ width: `${(data.workers.byStep[i] / maxStep) * 100}%` }} />
                  </span>
                  <span className="num text-right font-semibold text-ink">{data.workers.byStep[i]}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <div className="flex flex-wrap gap-3">
        {can('manageVacancies') && (
          <Link to="/company/vacancies/new" className={buttonClass({ variant: 'primary', size: 'md' })}>
            <Plus className="size-4" /> {t('jobsArea.portal.vacancies.new')}
          </Link>
        )}
        {can('viewWorkers') && (
          <Link to="/company/workers" className={buttonClass({ variant: 'outline', size: 'md' })}>
            {t('jobsArea.portal.nav.workers')} <ArrowRight className="size-4" />
          </Link>
        )}
      </div>
    </div>
  );
};
