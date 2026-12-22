import { useTranslation } from 'react-i18next';
import { OnboardingAdminPanel } from '@/components/journey/OnboardingAdmin';
import { First30AdminCard } from '@/components/postArrival/First30AdminCard'; // the client's "first 30 days in Germany" ticks (read only)
import RenewalPanel from '@/components/postArrival/RenewalPanel';
import PermitPanel from '@/components/postArrival/PermitPanel';
import CaseCheckInsPanel from '@/components/postArrival/CaseCheckInsPanel';
import { CaseEmployerChecklistCard } from '@/components/employerExtras/ArrivalChecklist'; // employer's arrival checklist with progress
import { CaseArrivalPanel } from '@/components/arrival/CaseArrivalPanel'; // arrival plan: approve / ask for changes + the German address
import { AdminCode95Panel } from '@/components/code95/AdminCode95Panel'; // Cod 95 after the visa (truck drivers)
import { CaseStoryPanel } from '../CaseStoryPanel'; // success story for /stories with the client's consent record
import type { CaseTabProps } from './types';

/**
 * Gəlişdən sonra: arrival plan / onboarding checklist, post-arrival check-ins with the churn risk, and the
 * residence-title renewal / probation end. Before the visa decision only a short note is shown.
 */
export default function PostArrivalTab({ c }: CaseTabProps) {
  const { t } = useTranslation();
  const approved = c.status === 'APPROVED';
  return (
    <div className="stack-page">
      {!approved && <p className="rounded-xl border border-dashed border-line bg-card px-4 py-6 text-center text-sm text-muted">{t('caseLayout.postArrival.notYet')}</p>}
      {approved && <CaseArrivalPanel caseId={c.id} />}
      {approved && (
        <div id="case-onboarding">
          <OnboardingAdminPanel caseId={c.id} />
        </div>
      )}
      {approved && <First30AdminCard caseId={c.id} />}
      {/* The employer's own arrival checklist (housing, Wohnungsgeberbestätigung, buddy …) with progress and overdue items. */}
      {approved && <CaseEmployerChecklistCard caseId={c.id} />}
      {approved && <CaseCheckInsPanel caseId={c.id} />}
      {/* Success story (home + /stories) — only with the client's explicit, recorded consent; renders nothing before the visa unless a story exists. */}
      <CaseStoryPanel caseId={c.id} />
      {/* Cod 95 (truck drivers): payment, appointment in Lithuania, done — renders nothing when not relevant. */}
      <AdminCode95Panel caseId={c.id} caseStatus={c.status} />
      {/* Residence title expiry → renewal case, probation end, links to / from the renewal (renders nothing when not relevant). */}
      <RenewalPanel caseId={c.id} status={c.status} />
      {/* Expiry reminders: Blue Card / residence permit, health insurance, passport (90 / 60 / 30 days). */}
      <PermitPanel caseId={c.id} status={c.status} />
    </div>
  );
}
