import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Briefcase,
  Building2,
  CalendarClock,
  Car,
  CheckCircle2,
  Clock,
  Euro,
  Gift,
  Languages,
  ListChecks,
  MailWarning,
  MapPin,
  Send,
  Stamp,
  Users,
} from 'lucide-react';
import { api, errorCode } from '@/lib/api';
import { currentHref, useAuth } from '@/lib/auth';
import { useL10n } from '@/lib/l10n';
import { JobGallery } from '@/components/jobs/JobGallery';
import { vacancyImages } from '@/components/jobs/images';
import { usePageTitle } from '@/lib/usePageTitle';
import { isStaffRole } from '@/lib/types';
import i18n, { currentSiteLocale, registerCopy, registerLazyCopy } from '@/i18n';
import pagesJobs from '@/i18n/pagesJobs?lazy-copy';
import { PageHero, PageHeroSkeleton } from '@/components/layout/PageHero';
import { SalaryEstimate } from '@/components/tools/SalaryEstimate';
import { CompareToggle } from '@/components/jobs/CompareToggle';
import { CompareTray } from '@/components/jobs/CompareTray';
import { BudgetLink } from '@/components/budget/BudgetTeaser';
import { Spinner } from '@/components/ui/Spinner';
import { buttonClass } from '@/components/ui/Button';
import { Lost } from '@/components/illustrations';
import { Skeleton, SkeletonText } from '@/components/ui/Skeleton';
import { fmtDate } from '@/components/admin/labels';
import { GapList, ScoreRing } from '@/components/jobs/MatchMeter';
import { jobsError, useJobLabels } from '@/components/jobs/labels';
import { APPLICATION_STATUS_TONE, type ApplicationStatus, type Match, type PublicVacancy } from '@/components/jobs/types';
import { ApplyBar } from '@/components/jobs/ApplyBar'; // phones: salary + the apply box's action at the bottom
import { applyStateOf } from '@/components/jobs/applyState';
import { WriteUsCta } from '@/components/site/WriteUsCta'; // full / closed vacancy: link to the single "Bizə yazın" form
import { pagesPortalExtras } from '@/i18n/pagesPortalExtras';
import { pagesHomeJobs } from '@/i18n/pagesHomeJobs';
import { CompanyLogo } from '@/components/jobs/CompanyLogo';
import { WorkSceneCard } from '@/components/workScenes/WorkSceneCard'; // interactive workplace of this profession (/work-scenes/*)
import { sceneForProfession } from '@/lib/workScenes/meta';
import { FullNotice, PlacesBadge, PlacesBar } from '@/components/vacancyPlaces/PlacesBadge'; // free places, "Yer qalmayıb"
import { isFull, placesErrorText } from '@/components/vacancyPlaces/api';
import { accessOf, usePartnerMe } from '@/components/partnerPortal/api';
import { RegisterForVacancyDialog } from '@/components/partnerPortal/RegisterForVacancy'; // referrer: register a client for this vacancy
import { DeactivatedBadge, DeactivatedNotice, isDeactivated } from '@/components/vacancyActive/DeactivatedBadge'; // deactivated: visible, applications closed

registerLazyCopy(pagesJobs); // only the copy of the language in use, awaited before the page renders (vite/lazyCopy.ts)
registerCopy(pagesPortalExtras); // px.apply.*, px.scan.*
registerCopy(pagesHomeJobs); // homeX.job.* (phone apply summary)

const HERO = 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=2000&q=70';

interface MeResponse {
  match: Match;
  application: { id: string; status: ApplicationStatus; createdAt: string } | null;
  emailVerified: boolean;
  /** The client's running visa application (one at a time; older servers: absent). */
  activeCase?: { id: string; number: string; vacancyId: string | null } | null;
}

/** "Sizin aktiv müraciətiniz var" + link to it: applying is refused while a case runs (server 409 ACTIVE_CASE_EXISTS). */
const ActiveCaseNotice = ({ c }: { c: { id: string; number: string } }) => {
  const { t } = useTranslation();
  return (
    <div className="rounded-2xl border border-warning-border bg-warning-bg p-4 text-sm text-warning-fg" data-testid="active-case-notice">
      <p className="font-semibold">{t('jobsArea.detail.activeCaseTitle')}</p>
      <p className="mt-1 text-xs">{t('jobsArea.detail.activeCaseText', { number: c.number })}</p>
      <Link to={`/account/cases/${c.id}`} className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline">
        {t('jobsArea.detail.activeCaseCta')} <ArrowRight className="size-3.5" />
      </Link>
    </div>
  );
};

const Fact = ({ icon: Icon, label, children }: { icon: typeof MapPin; label: string; children: ReactNode }) => (
  <div className="flex items-start gap-3 py-2.5">
    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sunken text-muted">
      <Icon className="size-4" aria-hidden />
    </span>
    <div className="min-w-0">
      <p className="text-xs font-medium text-muted">{label}</p>
      <div className="text-sm font-semibold break-words text-ink">{children}</div>
    </div>
  </div>
);

/** What this visitor may do with the vacancy (components/jobs/applyState.ts), for the apply box and the phone bar. */
const useApply = (v: PublicVacancy | undefined) => {
  const { user } = useAuth();
  const isAgent = user?.role === 'AGENT';
  const isClient = user?.role === 'CLIENT';
  const partnerMe = usePartnerMe(isAgent && !!v);
  const me = useQuery({
    queryKey: ['job-me', v?.slug],
    queryFn: async () => (await api.get<MeResponse>(`/vacancies/${v!.slug}/me`)).data,
    enabled: isClient && !!v,
  });
  const state = v
    ? applyStateOf({
        v,
        role: user?.role ?? null,
        partner: { loading: partnerMe.isLoading, canRegister: !!partnerMe.data?.partner.isReferrer && accessOf(partnerMe.data).permissions.addClients },
        me: { loading: me.isLoading, data: me.data },
      })
    : 'loading';
  return { state, me: me.data };
};

const ApplyBox = ({ v, state, me: data, open, setOpen }: { v: PublicVacancy; state: ReturnType<typeof useApply>['state']; me: MeResponse | undefined; open: boolean; setOpen: (open: boolean) => void }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const L = useJobLabels();
  const { tr } = useL10n();
  const [message, setMessage] = useState('');
  const [registerOpen, setRegisterOpen] = useState(false);
  // No documents here: applying opens the visa application, where they are uploaded per requirement. (The server
  // still accepts the older multipart form with files / vaultIds — lib/applicationUploads.ts.)
  const apply = useMutation({
    mutationFn: async () => api.post(`/vacancies/${v.slug}/apply`, { message: message.trim() || undefined }),
    onSuccess: (res) => {
      const body = res.data as { caseId?: string | null } | undefined;
      toast.success(t('jobsArea.detail.success'));
      setOpen(false);
      void qc.invalidateQueries({ queryKey: ['job-me', v.slug] });
      void qc.invalidateQueries({ queryKey: ['my-applications'] });
      void qc.invalidateQueries({ queryKey: ['account-overview'] });
      // Applying started the visa application: straight to it (documents are the next step).
      if (body?.caseId) {
        toast.message(t('jobsArea.detail.caseStarted'));
        navigate(`/account/cases/${body.caseId}`);
      }
    },
    onError: (err) => {
      const code = errorCode(err);
      if (code === 'ALREADY_APPLIED') void qc.invalidateQueries({ queryKey: ['job-me', v.slug] });
      if (code === 'ACTIVE_CASE_EXISTS') {
        // The notice with the link to the running application replaces the form.
        setOpen(false);
        void qc.invalidateQueries({ queryKey: ['job-me', v.slug] });
        toast.error(t('jobsArea.detail.activeCaseTitle'));
        return;
      }
      // The last place was just taken / the vacancy closed meanwhile: say so and reload the free places.
      const placesText = placesErrorText(t, err);
      if (placesText) {
        toast.error(placesText);
        setOpen(false);
        void qc.invalidateQueries({ queryKey: ['job', v.slug] });
        return;
      }
      if (code && ['VAULT_DOCUMENT_NOT_FOUND', 'VAULT_DOCUMENT_EXPIRED', 'TOO_MANY_FILES'].includes(code)) {
        toast.error(t(`px.apply.${code}`));
        return;
      }
      // File errors of the application upload have their own texts (jobsArea.errors holds the vacancy-image ones).
      toast.error(i18n.exists(`jobsArea.applyErrors.${code}`) ? t(`jobsArea.applyErrors.${code}`) : jobsError(err));
    },
  });

  // Deactivated by staff / expired: visible, but nobody can apply (server: 409 VACANCY_CLOSED).
  if (state === 'deactivated') return <DeactivatedNotice alertAnchor="job-alert" />;
  // No free place: the vacancy stays visible, but nobody can apply (server: 409 VACANCY_FULL).
  if (state === 'full' && user?.role !== 'CLIENT') return <FullNotice alertAnchor="job-alert" />;
  if (state === 'signedOut') {
    const from = currentHref(location);
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted">{t('jobsArea.detail.loginToApply')}</p>
        <Link to="/login" state={{ from }} className={buttonClass({ size: 'lg', block: true })}>
          {t('jobsArea.detail.loginCta')} <ArrowRight className="size-4" />
        </Link>
        <Link to="/register" state={{ from }} className={buttonClass({ variant: 'outline', block: true })}>
          {t('jobsArea.detail.registerCta')}
        </Link>
      </div>
    );
  }
  if (state === 'loading') return <Spinner className="mx-auto size-6 text-primary" />;
  // Referrer (approved partner with the addClients permission): registers a client for this vacancy.
  if (state === 'referrer') {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted">{t('jobsArea.detail.referrerHint')}</p>
        <button type="button" className={buttonClass({ size: 'lg', block: true })} onClick={() => setRegisterOpen(true)} data-testid="register-client-btn">
          <Users className="size-4" /> {t('jobsArea.detail.registerClient')}
        </button>
        <RegisterForVacancyDialog vacancy={registerOpen ? { id: v.id, title: tr(v.title) } : null} onClose={() => setRegisterOpen(false)} />
      </div>
    );
  }
  if (state === 'otherRole') {
    const note = user?.role === 'COMPANY' ? t('jobsArea.detail.employersCannotApply') : isStaffRole(user?.role) ? t('jobsArea.detail.staffCannotApply') : t('jobsArea.detail.otherRoleNote');
    return <p className="rounded-xl bg-sunken px-4 py-3 text-sm text-muted">{note}</p>;
  }
  // Signed-in client. The states below all have `data`, except "apply" when the check itself failed.
  const applied = state === 'applied' ? data?.application : null;

  return (
    <div className="space-y-5">
      {data && (
        <div className="rounded-2xl border border-line bg-sunken p-4">
          <div className="flex items-center gap-4">
            <ScoreRing score={data.match.score} />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">{t('jobsArea.detail.matchTitle')}</p>
              <p className="text-xs text-muted">{t('jobsArea.detail.matchHint')}</p>
            </div>
          </div>
          <GapList match={data.match} className="mt-3" />
          {data.match.gaps.length > 0 && (
            <Link to="/account/profile" className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-link hover:text-link-hover">
              {t('jobsArea.detail.completeProfile')} <ArrowRight className="size-3.5" />
            </Link>
          )}
        </div>
      )}

      {applied ? (
        <div className="rounded-2xl border border-success-border bg-success-bg p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-success-fg">
            <CheckCircle2 className="size-4" aria-hidden /> {t('jobsArea.detail.applied', { date: fmtDate(applied.createdAt) })}
          </p>
          <p className="mt-2 text-xs text-success-fg">
            {t('jobsArea.detail.status')} <span className={`badge ${APPLICATION_STATUS_TONE[applied.status]}`}>{L.appStatus(applied.status)}</span>
          </p>
          <Link to="/account/applications" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-success-fg hover:underline">
            {t('jobsArea.detail.myApplications')} <ArrowRight className="size-3.5" />
          </Link>
        </div>
      ) : state === 'activeCase' && data?.activeCase ? (
        <ActiveCaseNotice c={data.activeCase} />
      ) : state === 'full' ? (
        <FullNotice alertAnchor="job-alert" />
      ) : state === 'verifyEmail' ? (
        <div className="rounded-2xl border border-warning-border bg-warning-bg p-4 text-sm text-warning-fg">
          <p className="flex items-center gap-2 font-semibold">
            <MailWarning className="size-4" aria-hidden /> {t('jobsArea.detail.verifyTitle')}
          </p>
          <p className="mt-1 text-xs">{t('jobsArea.detail.verifyText')}</p>
        </div>
      ) : open ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            apply.mutate();
          }}
          className="space-y-3"
        >
          <div>
            <label htmlFor="apply-msg" className="label">
              {t('jobsArea.detail.messageLabel')}
            </label>
            <textarea
              id="apply-msg"
              className="input min-h-28"
              maxLength={2000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t('jobsArea.detail.messagePlaceholder')}
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" className={buttonClass({ className: 'flex-1' })} disabled={apply.isPending}>
              {apply.isPending ? <Spinner className="size-4" /> : <Send className="size-4" />} {t('jobsArea.detail.send')}
            </button>
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>
              {t('jobsArea.common.cancel')}
            </button>
          </div>
          <p className="text-xs text-muted">{t('jobsArea.detail.privacy')}</p>
        </form>
      ) : (
        <button type="button" className={buttonClass({ size: 'lg', block: true })} onClick={() => setOpen(true)}>
          <Send className="size-4" /> {state === 'reapply' ? t('jobsArea.detail.reapply') : t('jobsArea.detail.apply')}
        </button>
      )}
    </div>
  );
};

/**
 * Loading state in the final layout: the hero (with the title already known from the board's cached list, so
 * the clicked card can morph into it) and placeholders for the description and the side column.
 */
const JobDetailSkeleton = ({ slug }: { slug: string }) => {
  const { t } = useTranslation();
  const { tr } = useL10n();
  const qc = useQueryClient();
  const cached = qc
    .getQueriesData<{ items: PublicVacancy[] }>({ queryKey: ['jobs'] })
    .flatMap(([, d]) => d?.items ?? [])
    .find((x) => x.slug === slug);
  return (
    <>
      {cached ? (
        <PageHero title={tr(cached.title)} image={HERO} crumb={{ to: '/jobs', label: t('nav.jobs') }} morph={{ kind: 'job', id: slug }} />
      ) : (
        <PageHeroSkeleton />
      )}
      <section className="section-sm bg-sunken" role="status" aria-label={t('ui.loading')}>
        <div className="container-x grid gap-6 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-10">
          <div className="min-w-0 space-y-6">
            <Skeleton className="h-4 w-24" />
            <div className="card card-pad space-y-4">
              <Skeleton className="h-5 w-40" />
              <SkeletonText lines={5} />
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              <div className="card card-pad space-y-3">
                <Skeleton className="h-5 w-32" />
                <SkeletonText lines={3} />
              </div>
              <div className="card card-pad space-y-3">
                <Skeleton className="h-5 w-32" />
                <SkeletonText lines={3} />
              </div>
            </div>
          </div>
          <div className="space-y-6">
            <div className="card card-pad space-y-3">
              <Skeleton className="h-5 w-1/2" />
              <SkeletonText lines={4} />
              <Skeleton className="h-11 w-full" />
            </div>
          </div>
        </div>
      </section>
    </>
  );
};

export default function JobDetail() {
  const { slug = '' } = useParams();
  const { t } = useTranslation();
  const { tr, trList } = useL10n();
  const L = useJobLabels();
  const { data, isLoading, error } = useQuery({
    queryKey: ['job', slug],
    queryFn: async () => (await api.get<{ vacancy: PublicVacancy }>(`/vacancies/${slug}`)).data.vacancy,
    retry: (n, err) => errorCode(err) !== 'VACANCY_NOT_FOUND' && n < 2,
  });
  usePageTitle(data ? tr(data.title) : t('jobsArea.board.title'));
  const apply = useApply(data);
  const [formOpen, setFormOpen] = useState(false);
  // Opened from the phone bar: the cursor goes into the form the bar scrolls to.
  const focusForm = useRef(false);
  useEffect(() => {
    if (formOpen && focusForm.current) document.getElementById('apply-msg')?.focus({ preventScroll: true });
    focusForm.current = false;
  }, [formOpen]);

  if (isLoading) return <JobDetailSkeleton slug={slug} />;
  if (error || !data) {
    return (
      <section className="flex min-h-[80vh] items-center bg-sunken pt-28">
        <div className="container-x">
          <div className="card mx-auto max-w-lg rounded-3xl p-8 text-center">
            <Lost className="mx-auto w-40" />
            <h1 className="mt-4 font-display text-2xl font-semibold text-ink">{t('jobsArea.detail.notFound')}</h1>
            <p className="mt-2 text-sm text-muted">{t('jobsArea.detail.notFoundText')}</p>
            <Link to="/jobs" className={buttonClass({ className: 'mt-6' })}>
              {t('jobsArea.detail.toBoard')}
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const v = data;
  const description = tr(v.description);
  const requirements = trList(v.requirements);
  const benefits = trList(v.benefits);
  const salary = L.salary(v.salaryMin, v.salaryMax);

  return (
    <>
      <PageHero title={tr(v.title)} image={HERO} crumb={{ to: '/jobs', label: t('nav.jobs') }} morph={{ kind: 'job', id: v.slug }}>
        <div className="mt-5 flex flex-wrap gap-2 text-sm">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-ink shadow-[var(--tv-shadow-card)]">
            {v.companyLogo && v.companyName ? (
              <CompanyLogo logo={v.companyLogo} name={v.companyName} className="-my-1 -ml-1.5 size-7 rounded-full p-0.5" />
            ) : (
              <Building2 className="size-4 text-muted" aria-hidden />
            )}{' '}
            {v.companyName ?? t('jobsArea.common.confidentialEmployer')}
          </span>
          {v.city && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-ink shadow-[var(--tv-shadow-card)]">
              <MapPin className="size-4 text-muted" aria-hidden /> {v.city}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-ink shadow-[var(--tv-shadow-card)]">
            <Clock className="size-4 text-muted" aria-hidden /> {L.employmentType(v.employmentType)}
          </span>
          {salary && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-ink shadow-[var(--tv-shadow-card)]">
              <Euro className="size-4 text-muted" aria-hidden /> {salary}
            </span>
          )}
          {isDeactivated(v) ? <DeactivatedBadge long className="rounded-full px-3 py-1.5 text-sm" /> : <PlacesBadge v={v} className="rounded-full px-3 py-1.5 text-sm" />}
        </div>
      </PageHero>

      <section className="section-sm bg-sunken">
        <div className="container-x grid gap-6 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-10">
          <div className="min-w-0 space-y-6">
            <Link to="/jobs" className="-my-2 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-muted max-md:mb-2 hover:text-ink">
              <ArrowLeft className="size-4" /> {t('jobsArea.detail.back')}
            </Link>

            {/* Tablets: the facts and the apply box come after the whole text — a short summary with a jump to them (phones: ApplyBar). */}
            {!isDeactivated(v) && !isFull(v) && (
              <div className="card flex items-center justify-between gap-3 rounded-2xl p-4 max-md:hidden lg:hidden">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-muted">{t('homeX.job.applyBar')}</p>
                  {salary && (
                    <p className="font-display text-lg font-semibold text-ink">
                      {salary} <span className="text-xs font-medium text-muted">{t('jobsArea.common.perMonth')}</span>
                    </p>
                  )}
                </div>
                <a href="#apply-box" className={buttonClass({ className: 'shrink-0' })}>
                  {t('homeX.job.apply')} <ArrowRight className="size-4" aria-hidden />
                </a>
              </div>
            )}

            {vacancyImages(v).length > 0 && <JobGallery images={vacancyImages(v)} title={tr(v.title)} />}

            <article className="card card-pad rounded-3xl">
              <h2 className="font-display text-xl font-semibold text-ink">{t('jobsArea.detail.about')}</h2>
              <div className="mt-4 max-w-[70ch] space-y-3 leading-relaxed text-ink">
                {description.split(/\n{2,}/).map((p, i) => (
                  <p key={i} className="whitespace-pre-line">
                    {p}
                  </p>
                ))}
              </div>
            </article>

            {(requirements.length > 0 || benefits.length > 0) && (
              <div className="grid gap-6 md:grid-cols-2">
                {requirements.length > 0 && (
                  <div className="card card-pad rounded-3xl">
                    <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
                      <span className="grid size-9 place-items-center rounded-xl chip-sky"><ListChecks className="size-4.5" aria-hidden /></span> {t('jobsArea.detail.requirements')}
                    </h2>
                    <ul className="mt-4 space-y-2.5">
                      {requirements.map((r) => (
                        <li key={r} className="flex items-start gap-2.5 text-sm text-ink">
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /> {r}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {benefits.length > 0 && (
                  <div className="card card-pad rounded-3xl">
                    <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
                      <span className="grid size-9 place-items-center rounded-xl chip-peach"><Gift className="size-4.5" aria-hidden /></span> {t('jobsArea.detail.benefits')}
                    </h2>
                    <ul className="mt-4 space-y-2.5">
                      {benefits.map((b) => (
                        <li key={b} className="flex items-start gap-2.5 text-sm text-ink">
                          <BadgeCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /> {b}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {v.visaCategory && (
              <Link
                to={`/visas/${v.visaCategory.slug}`}
                className="group card card-interactive flex items-center gap-4 rounded-3xl p-5"
              >
                <span className="grid size-12 shrink-0 place-items-center rounded-xl chip-soft">
                  <Stamp className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-muted">{t('jobsArea.detail.visaRoute')}</span>
                  <span className="block font-semibold text-ink">
                    {tr(v.visaCategory.title)} · {v.visaCategory.visaLabel}
                  </span>
                </span>
                <ArrowRight className="size-5 shrink-0 text-muted group-hover:text-ink" aria-hidden />
              </Link>
            )}

            {/* More vacancies of this profession in this city (/jobs/in/:city/:profession, server lib/jobLandings.ts). */}
            {v.landing && (v.landing.label[currentSiteLocale()] ?? v.landing.label.en) && (
              <Link to={v.landing.path} className="group card card-interactive flex items-center gap-4 rounded-3xl p-5">
                <span className="grid size-12 shrink-0 place-items-center rounded-xl chip-sky">
                  <MapPin className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1 font-semibold text-ink">{v.landing.label[currentSiteLocale()] ?? v.landing.label.en}</span>
                <ArrowRight className="size-5 shrink-0 text-muted group-hover:text-ink" aria-hidden />
              </Link>
            )}

            {/* A full / deactivated vacancy offers the "write us" CTA (the public job-alert box was removed). */}
            {(isFull(v) || isDeactivated(v)) && (
              <div id="job-alert" className="scroll-mt-28">
                <WriteUsCta />
              </div>
            )}
            <WorkSceneCard scene={sceneForProfession(v.profession)} />
          </div>

          <aside className="min-w-0">
            <div className="card sticky top-28 rounded-3xl p-5 sm:p-6">
              <div className="divide-y divide-line">
                {salary && (
                  <Fact icon={Euro} label={t('jobsArea.detail.facts.salary')}>
                    {salary} <span className="text-xs font-medium text-muted">{t('jobsArea.common.perMonth')}</span>
                    <SalaryEstimate min={v.salaryMin} max={v.salaryMax} className="mt-1 font-normal" />
                    <BudgetLink gross={v.salaryMin} grossMax={v.salaryMax} place={v.city} visa={v.visaCategory?.slug} className="mt-0.5 font-normal" />
                  </Fact>
                )}
                {v.city && <Fact icon={MapPin} label={t('jobsArea.detail.facts.location')}>{v.city}</Fact>}
                <Fact icon={Clock} label={t('jobsArea.detail.facts.type')}>{L.employmentType(v.employmentType)}</Fact>
                <Fact icon={Languages} label={t('jobsArea.detail.facts.german')}>
                  {v.germanLevel && v.germanLevel !== 'none' ? t('jobsArea.common.germanMin', { level: v.germanLevel }) : t('jobsArea.german.none')}
                </Fact>
                {v.minExperience ? <Fact icon={Briefcase} label={t('jobsArea.detail.facts.experience')}>{t('jobsArea.common.minExperience', { count: v.minExperience })}</Fact> : null}
                {v.drivingLicence && <Fact icon={Car} label={t('jobsArea.detail.facts.licence')}>{v.drivingLicence}</Fact>}
                <Fact icon={Users} label={t('jobsArea.detail.facts.positions')}>
                  {v.positions} <PlacesBadge v={v} className="ml-1 align-middle" />
                  {!isDeactivated(v) && <PlacesBar v={v} className="mt-2 max-w-xs" />}
                </Fact>
                {v.validThrough && <Fact icon={CalendarClock} label={t('jobsArea.detail.facts.closes')}>{fmtDate(v.validThrough)}</Fact>}
              </div>
              <div id="apply-box" className="mt-5 scroll-mt-28 border-t border-line pt-5">
                <ApplyBox v={v} state={apply.state} me={apply.me} open={formOpen} setOpen={setFormOpen} />
              </div>
              <CompareToggle v={v} size="md" className="mt-3 w-full justify-center" />
            </div>
          </aside>
        </div>
      </section>
      <CompareTray />
      <ApplyBar
        state={apply.state}
        salary={salary}
        appliedAt={apply.me?.application?.createdAt}
        activeCaseId={apply.me?.activeCase?.id}
        onApply={() => {
          focusForm.current = true;
          setFormOpen(true);
        }}
      />
    </>
  );
}
