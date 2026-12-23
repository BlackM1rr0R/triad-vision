import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ErrorState } from '@/components/ui/ErrorState';
import clsx from 'clsx';
import { Car, CheckCircle2, GraduationCap, Languages, MapPin, ShieldCheck, Timer, UserCheck, Users, Video, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { useL10n } from '@/lib/l10n';
import type { L10n } from '@/lib/types';
import { Spinner } from '@/components/ui/Spinner';
import { fmtDate } from '@/components/admin/labels';
import { ScoreRing } from '@/components/jobs/MatchMeter';
import { toastJobsError, useJobLabels } from '@/components/jobs/labels';
import { APPLICATION_STATUS_TONE, type AnonProfile, type ApplicationStatus } from '@/components/jobs/types';
import { SearchEmpty } from '@/components/illustrations';
import { Empty, Loading, Section } from './shared';
import { CvDownloadButton } from '@/components/cv/CvDownloadButton';
import { SharedProfile, useSharedProfiles } from '@/components/aiEmployer/SharedProfile';
import { EmployerSkillVideos, useEmployerSkillVideos } from '@/components/skillVideos/EmployerSkillVideos';
import { PartyChatButton, PartyConversations, PartyThreadFromQuery, usePartyThreads } from '@/components/messagingPlus/PartyThread';
import { CandidateVotes, type EmployerVote } from '@/components/employerExtras/CandidateVotes';
import { VisaProgress, type VisaProgressData } from '@/components/placement/VisaProgress';
import { CandidateCompare, MAX_COMPARE } from './CandidateCompare';
import { useCompanyAccess } from './access'; // votes / decisions need decideCandidates

interface Item {
  id: string;
  status: ApplicationStatus;
  matchScore: number | null;
  companyNote: string | null;
  updatedAt: string;
  vacancy: { id: string; title: L10n; slug: string };
  candidate: AnonProfile;
  /** Team votes (colleagues of this company); `mine` marks the signed-in user's vote. */
  votes?: EmployerVote[];
  /** Visa progress of the case for this vacancy (stage + dates + approximate arrival), null without a case. */
  visa?: VisaProgressData | null;
}

type Action = 'INTERVIEW' | 'ACCEPT' | 'REJECT';
const FILTERS = ['', 'PROPOSED', 'INTERVIEW', 'ACCEPTED', 'REJECTED'] as const;

const DecisionBox = ({ item, onDone }: { item: Item; onDone: () => void }) => {
  const { t } = useTranslation();
  const [note, setNote] = useState('');
  const [pending, setPending] = useState<Action | null>(null);
  const m = useMutation({
    mutationFn: (action: Action) => api.post(`/company/candidates/${item.id}/decision`, { action, note: note.trim() || undefined }),
    onSuccess: () => {
      toast.success(t('jobsArea.portal.candidates.saved'));
      setNote('');
      onDone();
    },
    onError: toastJobsError,
    onSettled: () => setPending(null),
  });
  const run = (a: Action) => {
    setPending(a);
    m.mutate(a);
  };
  return (
    <div className="mt-4 space-y-3 border-t border-line pt-4">
      <label className="sr-only" htmlFor={`note-${item.id}`}>
        {t('jobsArea.portal.candidates.note')}
      </label>
      <textarea
        id={`note-${item.id}`}
        className="input min-h-16 text-sm"
        maxLength={2000}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={t('jobsArea.portal.candidates.notePlaceholder')}
      />
      <div className="flex flex-wrap gap-2">
        {item.status === 'PROPOSED' && (
          <button type="button" className="btn-secondary btn-sm" disabled={m.isPending} onClick={() => run('INTERVIEW')}>
            {pending === 'INTERVIEW' ? <Spinner className="size-3.5" /> : <Video className="size-3.5" />} {t('jobsArea.portal.candidates.interview')}
          </button>
        )}
        <button type="button" className="btn-primary btn-sm" disabled={m.isPending} onClick={() => run('ACCEPT')}>
          {pending === 'ACCEPT' ? <Spinner className="size-3.5" /> : <CheckCircle2 className="size-3.5" />} {t('jobsArea.portal.candidates.accept')}
        </button>
        <button type="button" className="btn-secondary btn-sm text-danger" disabled={m.isPending} onClick={() => run('REJECT')}>
          {pending === 'REJECT' ? <Spinner className="size-3.5" /> : <XCircle className="size-3.5" />} {t('jobsArea.portal.candidates.reject')}
        </button>
      </div>
    </div>
  );
};

export const CompanyCandidates = () => {
  const { t } = useTranslation();
  const { tr } = useL10n();
  const L = useJobLabels();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const vacancyId = params.get('vacancyId') ?? '';
  const canDecide = useCompanyAccess().canDo('decideCandidates');
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['company-candidates', status, vacancyId],
    queryFn: async () =>
      (await api.get<{ items: Item[] }>('/company/candidates', { params: { status: status || undefined, vacancyId: vacancyId || undefined } })).data.items,
  });
  // Compare 2–3 candidates side by side (server: GET /company/candidates/compare).
  const [picked, setPicked] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX_COMPARE ? p : [...p, id]));
  const profiles = useSharedProfiles();
  const skillVideos = useEmployerSkillVideos(); // approved + consented skill videos, by application
  // Three-party threads (messaging plus): "Söhbət" on a card once Triad Vision opened the conversation.
  const threads = usePartyThreads();
  const threadByApp = new Map((threads.data ?? []).filter((th) => th.applicationId).map((th) => [th.applicationId!, th]));
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['company-candidates'] });
    void qc.invalidateQueries({ queryKey: ['company-dashboard'] });
  };
  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  return (
    <Section title={t('jobsArea.portal.candidates.title')} icon={Users}>
      <p className="-mt-2 mb-5 flex items-start gap-2 text-xs text-muted">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden /> {t('jobsArea.portal.candidates.privacy')}
      </p>
      <PartyThreadFromQuery />
      <div className="mb-5 empty:hidden">
        <PartyConversations threads={threads.data} exclude={new Set((data ?? []).map((a) => a.id))} />
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f || 'all'}
            type="button"
            onClick={() => setFilter('status', f)}
            aria-pressed={status === f}
            className={clsx(
              'inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm font-semibold transition-colors sm:min-h-10',
              status === f ? 'border-primary bg-primary text-primary-contrast' : 'border-line bg-card text-muted hover:border-line-strong hover:text-ink',
            )}
          >
            {f ? L.appStatus(f) : t('jobsArea.common.all')}
          </button>
        ))}
        {vacancyId && (
          <button type="button" onClick={() => setFilter('vacancyId', '')} className="inline-flex min-h-11 items-center gap-1 rounded-full bg-sunken px-3.5 text-sm font-semibold text-link sm:min-h-10">
            {t('jobsArea.portal.candidates.oneVacancy')} <XCircle className="size-3.5" />
          </button>
        )}
      </div>

      {!!data?.length && (
        <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
          <button type="button" className="btn-secondary btn-sm" disabled={picked.length < 2} onClick={() => setComparing(true)}>
            {t('employerCompare.button')} ({picked.length})
          </button>
          <span className="text-muted">{picked.length >= MAX_COMPARE ? t('employerCompare.max') : t('employerCompare.hint')}</span>
          {picked.length > 0 && (
            <button type="button" className="font-semibold text-link hover:underline" onClick={() => setPicked([])}>
              {t('employerCompare.clear')}
            </button>
          )}
        </div>
      )}
      {comparing && picked.length >= 2 && <CandidateCompare ids={picked} videos={skillVideos.data} onClose={() => setComparing(false)} />}
      {isLoading ? (
        <Loading />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : !data?.length ? (
        <Empty icon={UserCheck} illustration={<SearchEmpty className="w-32" />} title={t('jobsArea.portal.candidates.empty')} text={t('jobsArea.portal.candidates.emptyText')} />
      ) : (
        <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {data.map((a) => (
            <li key={a.id} className="min-w-0 rounded-2xl border border-line bg-card p-5 shadow-[var(--tv-shadow-card)]">
              <div className="flex items-start gap-4">
                {a.matchScore != null && <ScoreRing score={a.matchScore} size={56} />}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-lg font-semibold text-ink">
                      <input
                        type="checkbox"
                        className="size-5 accent-[var(--color-primary)]"
                        checked={picked.includes(a.id)}
                        disabled={!picked.includes(a.id) && picked.length >= MAX_COMPARE}
                        onChange={() => toggle(a.id)}
                        aria-label={t('employerCompare.select', { name: a.candidate.name })}
                      />
                      {a.candidate.name}
                    </label>
                    <span className={clsx('badge', APPLICATION_STATUS_TONE[a.status])}>{L.appStatus(a.status)}</span>
                  </div>
                  <p className="truncate text-sm text-muted">
                    {a.candidate.profession ?? '—'} · {tr(a.vacancy.title)}
                  </p>
                </div>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
                <div className="flex items-center gap-2">
                  <Timer className="size-4 shrink-0 text-muted" aria-hidden />
                  <dt className="sr-only">{t('jobsArea.profile.experience')}</dt>
                  <dd>{a.candidate.experienceYears != null ? L.years(a.candidate.experienceYears) : '—'}</dd>
                </div>
                <div className="flex items-center gap-2">
                  <Languages className="size-4 shrink-0 text-muted" aria-hidden />
                  <dt className="sr-only">{t('jobsArea.profile.german')}</dt>
                  <dd>{L.german(a.candidate.germanLevel)}</dd>
                </div>
                <div className="flex items-center gap-2">
                  <GraduationCap className="size-4 shrink-0 text-muted" aria-hidden />
                  <dt className="sr-only">{t('jobsArea.profile.education')}</dt>
                  <dd className="truncate">{L.education(a.candidate.education) || '—'}</dd>
                </div>
                <div className="flex items-center gap-2">
                  <Car className="size-4 shrink-0 text-muted" aria-hidden />
                  <dt className="sr-only">{t('jobsArea.profile.licence')}</dt>
                  <dd className="truncate">{a.candidate.drivingLicence || '—'}</dd>
                </div>
                <div className="col-span-2 flex items-center gap-2">
                  <MapPin className="size-4 shrink-0 text-muted" aria-hidden />
                  <dt className="sr-only">{t('jobsArea.profile.city')}</dt>
                  <dd className="truncate">{a.candidate.city ? t('jobsArea.portal.candidates.from', { city: a.candidate.city }) : '—'}</dd>
                </div>
              </dl>
              {a.companyNote && <p className="mt-3 rounded-xl bg-sunken px-3 py-2 text-sm text-ink">{a.companyNote}</p>}
              {profiles.data?.get(a.id) && <SharedProfile profile={profiles.data.get(a.id)!} />}
              {a.visa && (
                <div className="mt-3 rounded-xl border border-line p-3">
                  <p className="mb-2 text-xs font-semibold text-ink">
                    {t('placement.public.visa.title')} <span className="font-normal text-muted">({t('placement.public.visa.approximate')})</span>
                  </p>
                  <VisaProgress visa={a.visa} />
                </div>
              )}
              <EmployerSkillVideos applicationId={a.id} videos={skillVideos.data?.get(a.id)} />
              <CvDownloadButton url={`/company/candidates/${a.id}/cv.pdf`} anonymised className="mt-3" />
              <PartyChatButton thread={threadByApp.get(a.id)} className="mt-3 ml-2" />
              <p className="mt-3 text-[11px] text-muted">{t('jobsArea.portal.candidates.updated', { date: fmtDate(a.updatedAt) })}</p>
              {(a.status === 'PROPOSED' || a.status === 'INTERVIEW' || !!a.votes?.length) && (
                <CandidateVotes key={(a.votes ?? []).map((v) => v.id + v.updatedAt).join()} applicationId={a.id} status={a.status} votes={a.votes ?? []} onDone={refresh} canVote={canDecide} />
              )}
              {(a.status === 'PROPOSED' || a.status === 'INTERVIEW') && canDecide && <DecisionBox item={a} onDone={refresh} />}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
};
