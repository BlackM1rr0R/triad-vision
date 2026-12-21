import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import clsx from 'clsx';
import { ArrowLeft, CalendarClock, CheckCircle2, Clapperboard, FileDown, FileText, Plus, Star, Trash2, UserRound, Users, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { useL10n } from '@/lib/l10n';
import type { L10n } from '@/lib/types';
import { registerCopy } from '@/i18n';
import { pagesPartnerFirms } from '@/i18n/pagesPartnerFirms';
import { ErrorRetry, Loading, Section } from '@/components/partnerPortal/ui';
import { emptySlot, firmError, fmtBerlin, statusTone, type CandidateStatus, type FirmInterview, type InterviewMode, type SlotDraft } from '@/components/partnerFirms/shared';
import { EmptyState } from '@/components/ui';
import { EmptyInbox } from '@/components/illustrations';

registerCopy(pagesPartnerFirms);

interface Row {
  caseId: string;
  name: string;
  profession: string | null;
  germanLevel: string | null;
  experienceYears: number | null;
  city: string | null;
  vacancy: { title: L10n; city: string | null } | null;
  status: CandidateStatus;
  source: 'PROPOSED' | 'ASSIGNED';
  reason: string | null;
  interview: FirmInterview | null;
}

interface Detail extends Row {
  education: string | null;
  drivingLicence: string | null;
  recognitionStatus: string | null;
  documents: { total: number; approved: number; items: { id: string; title: L10n; state: 'approved' | 'inReview' | 'missing' }[] };
  cv: { available: boolean };
  video: { available: boolean };
  interviews: FirmInterview[];
  visa: { steps: { key: string; state: 'done' | 'current' | 'upcoming'; reachedAt: string | null }[] } | null;
}

const KEY = ['partner-portal', 'candidates'] as const;

const StatusChip = ({ s }: { s: CandidateStatus }) => {
  const { t } = useTranslation();
  return <span className={clsx('badge', statusTone[s])}>{t(`partnerFirms.status.${s}`)}</span>;
};

/** /partner/candidates — candidates linked to the German partner firm (server lib/partnerFirms). */
export default function PartnerCandidatesPage() {
  const { t } = useTranslation();
  const { tr } = useL10n();
  const q = useQuery({ queryKey: KEY, queryFn: async () => (await api.get<{ items: Row[] }>('/partner/candidates')).data.items });
  if (q.isLoading) return <Loading />;
  if (q.isError || !q.data) return <ErrorRetry onRetry={() => q.refetch()} />;
  return (
    <Section title={t('partnerFirms.list.title')} icon={Users}>
      <p className="mb-4 text-sm text-muted">{t('partnerFirms.list.intro')}</p>
      {q.data.length === 0 ? (
        <EmptyState compact illustration={<EmptyInbox className="w-28" />} title={t('partnerFirms.list.empty')} />
      ) : (
        <ul className="divide-y divide-line">
          {q.data.map((r) => (
            <li key={r.caseId} className="flex min-h-14 flex-wrap items-center justify-between gap-3 py-3">
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                  {r.name} <StatusChip s={r.status} />
                </span>
                <span className="block text-xs text-muted">
                  {[r.profession, r.germanLevel && `${t('partnerFirms.detail.german')}: ${r.germanLevel}`, r.vacancy && tr(r.vacancy.title), t(`partnerFirms.source.${r.source}`)].filter(Boolean).join(' · ')}
                </span>
              </span>
              <Link to={`/partner/candidates/${r.caseId}`} className="btn-secondary btn-sm">
                {t('partnerFirms.list.open')}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** /partner/candidates/:caseId — profile, documents, decision, interviews, visa progress. */
export function PartnerCandidateDetailPage() {
  const { caseId = '' } = useParams();
  const { t, i18n } = useTranslation();
  const { tr } = useL10n();
  const qc = useQueryClient();
  const key = [...KEY, caseId];
  const q = useQuery({ queryKey: key, queryFn: async () => (await api.get<{ candidate: Detail }>(`/partner/candidates/${encodeURIComponent(caseId)}`)).data.candidate });
  const [reason, setReason] = useState('');
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: KEY });
  };
  const decide = useMutation({
    mutationFn: async (decision: 'SHORTLISTED' | 'ACCEPTED' | 'REJECTED') => api.post(`/partner/candidates/${encodeURIComponent(caseId)}/decision`, { decision, reason: reason.trim() || null }),
    onSuccess: () => {
      toast.success(t('partnerFirms.detail.saved'));
      setReason('');
      refresh();
    },
    onError: (e) => toast.error(firmError(t, e)),
  });
  if (q.isLoading) return <Loading />;
  if (q.isError || !q.data) return <ErrorRetry onRetry={() => q.refetch()} />;
  const c = q.data;
  const open = c.status === 'NEW' || c.status === 'SHORTLISTED';
  const facts: [string, string | null][] = [
    [t('partnerFirms.detail.profession'), c.profession],
    [t('partnerFirms.detail.experience'), c.experienceYears != null ? t('partnerFirms.detail.years', { count: c.experienceYears }) : null],
    [t('partnerFirms.detail.german'), c.germanLevel],
    [t('partnerFirms.detail.education'), c.education],
    [t('partnerFirms.detail.licence'), c.drivingLicence],
    [t('partnerFirms.detail.city'), c.city],
    [t('partnerFirms.detail.recognition'), c.recognitionStatus],
    [t('partnerFirms.detail.vacancy'), c.vacancy ? `${tr(c.vacancy.title)}${c.vacancy.city ? ` · ${c.vacancy.city}` : ''}` : null],
  ];
  const base = `/api/partner/candidates/${encodeURIComponent(caseId)}`;
  return (
    <div className="space-y-6">
      <Link to="/partner/candidates" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-link hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> {t('partnerFirms.detail.back')}
      </Link>
      <Section title={c.name} icon={UserRound} actions={<StatusChip s={c.status} />}>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {facts
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b border-line py-1.5">
                <dt className="text-muted">{k}</dt>
                <dd className="text-right font-medium text-ink">{v}</dd>
              </div>
            ))}
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          {c.cv.available ? (
            <a className="btn-secondary btn-sm" href={`${base}/cv.pdf?lang=${i18n.language === 'de' ? 'de' : 'en'}`}>
              <FileDown className="size-4" aria-hidden /> {t('partnerFirms.detail.cv')}
            </a>
          ) : (
            <p className="text-xs text-muted">{t('partnerFirms.detail.noCv')}</p>
          )}
        </div>
        {c.video.available && (
          <div className="mt-4">
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Clapperboard className="size-4" aria-hidden /> {t('partnerFirms.detail.video')}
            </p>
            <video controls preload="metadata" className="aspect-video w-full max-w-xl rounded-xl bg-navy-900" src={`${base}/video`} />
          </div>
        )}
      </Section>

      <Section title={t('partnerFirms.detail.documents')} icon={FileText} actions={<span className="text-xs text-muted">{t('partnerFirms.detail.documentsCount', { approved: c.documents.approved, total: c.documents.total })}</span>}>
        <ul className="divide-y divide-line text-sm">
          {c.documents.items.map((d) => (
            <li key={d.id} className="flex justify-between gap-3 py-2">
              <span className="text-ink">{tr(d.title)}</span>
              <span className={clsx('text-xs font-semibold', d.state === 'approved' ? 'text-success-fg' : d.state === 'inReview' ? 'text-warning-fg' : 'text-muted')}>{t(`partnerFirms.detail.docState.${d.state}`)}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t('partnerFirms.detail.decision')} icon={CheckCircle2}>
        {open ? (
          <div className="space-y-3">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink">{t('partnerFirms.detail.reason')}</span>
              <textarea className="input min-h-20" value={reason} maxLength={2000} onChange={(e) => setReason(e.target.value)} />
              <span className="mt-1 block text-xs text-muted">{t('partnerFirms.detail.reasonHint')}</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {c.status !== 'SHORTLISTED' && (
                <button type="button" className="btn-secondary btn-sm" disabled={decide.isPending} onClick={() => decide.mutate('SHORTLISTED')}>
                  <Star className="size-4" aria-hidden /> {t('partnerFirms.detail.shortlist')}
                </button>
              )}
              <button type="button" className="btn-primary btn-sm" disabled={decide.isPending} onClick={() => decide.mutate('ACCEPTED')}>
                <CheckCircle2 className="size-4" aria-hidden /> {t('partnerFirms.detail.accept')}
              </button>
              <button type="button" className="btn-secondary btn-sm text-danger" disabled={decide.isPending || reason.trim().length < 3} onClick={() => decide.mutate('REJECTED')}>
                <XCircle className="size-4" aria-hidden /> {t('partnerFirms.detail.reject')}
              </button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted">
            {t('partnerFirms.detail.final')}
            {c.reason ? ` — ${c.reason}` : ''}
          </p>
        )}
      </Section>

      <InterviewSection caseId={caseId} detail={c} onChange={refresh} />

      {c.visa && (
        <Section title={t('partnerFirms.detail.visa')} icon={CalendarClock}>
          <ol className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {c.visa.steps.map((s) => (
              <li key={s.key} className={clsx('rounded-xl border p-3 text-sm', s.state === 'done' ? 'border-success-border bg-success-bg' : s.state === 'current' ? 'border-primary' : 'border-line')}>
                <span className="block font-semibold text-ink">{t(`partnerFirms.detail.steps.${s.key}`)}</span>
                {s.reachedAt && <span className="text-xs text-muted">{new Date(s.reachedAt).toLocaleDateString(i18n.language)}</span>}
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-muted">{t('partnerFirms.detail.visaHint')}</p>
        </Section>
      )}
    </div>
  );
}

/** The firm's interview proposals for this candidate + the form for new slots (German time). */
export const InterviewSection = ({ caseId, detail, onChange }: { caseId: string; detail: Pick<Detail, 'status' | 'interviews'>; onChange: () => void }) => {
  const { t, i18n } = useTranslation();
  const [mode, setMode] = useState<InterviewMode>('VIDEO');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [location, setLocation] = useState('');
  const [minutes, setMinutes] = useState(45);
  const [note, setNote] = useState('');
  const [slots, setSlots] = useState<SlotDraft[]>([emptySlot(7)]);
  const [cancelReason, setCancelReason] = useState('');
  const hasOpen = detail.interviews.some((i) => i.status === 'OPEN');
  const canPropose = detail.status !== 'REJECTED' && !hasOpen;
  const send = useMutation({
    mutationFn: async () => api.post(`/partner/candidates/${encodeURIComponent(caseId)}/interviews`, { mode, meetingUrl: mode === 'VIDEO' ? meetingUrl : null, location: mode === 'IN_PERSON' ? location : null, minutes, note: note || null, slots }),
    onSuccess: () => {
      toast.success(t('partnerFirms.interview.sent'));
      setSlots([emptySlot(7)]);
      setNote('');
      onChange();
    },
    onError: (e) => toast.error(firmError(t, e)),
  });
  const cancel = useMutation({
    mutationFn: async (id: string) => api.post(`/partner/interviews/${encodeURIComponent(id)}/cancel`, { reason: cancelReason }),
    onSuccess: () => {
      setCancelReason('');
      onChange();
    },
    onError: (e) => toast.error(firmError(t, e)),
  });
  return (
    <Section title={t('partnerFirms.interview.title')} icon={CalendarClock}>
      {detail.interviews.length === 0 ? (
        <p className="mb-4 text-sm text-muted">{t('partnerFirms.interview.none')}</p>
      ) : (
        <ul className="mb-5 space-y-3">
          {detail.interviews.map((i) => (
            <li key={i.id} className="rounded-xl border border-line p-3 text-sm">
              <p className="font-semibold text-ink">
                {t(`partnerFirms.interview.modes.${i.mode}`)} · {t(`partnerFirms.interview.status.${i.status}`)}
              </p>
              <p className="text-xs text-muted">
                {i.status === 'BOOKED' && i.startsAt ? `${fmtBerlin(i.startsAt, i18n.language)} (${t('partnerFirms.interview.berlin')})` : i.slots.map((s) => fmtBerlin(s, i18n.language)).join(' · ')}
              </p>
              {i.cancelReason && <p className="text-xs text-muted">{i.cancelReason}</p>}
              {i.status !== 'CANCELLED' && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input className="input h-9 max-w-xs text-sm" placeholder={t('partnerFirms.interview.cancelReason')} value={cancelReason} maxLength={500} onChange={(e) => setCancelReason(e.target.value)} />
                  <button type="button" className="btn-secondary btn-sm text-danger" disabled={cancel.isPending || cancelReason.trim().length < 3} onClick={() => cancel.mutate(i.id)}>
                    <XCircle className="size-4" aria-hidden /> {t('partnerFirms.interview.cancel')}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {canPropose && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            send.mutate();
          }}
        >
          <h3 className="text-sm font-semibold text-ink">{t('partnerFirms.interview.propose')}</h3>
          <div className="flex flex-wrap gap-3">
            <label className="text-sm">
              <span className="mb-1 block text-muted">{t('partnerFirms.interview.mode')}</span>
              <select className="input h-10" value={mode} onChange={(e) => setMode(e.target.value as InterviewMode)}>
                <option value="VIDEO">{t('partnerFirms.interview.modes.VIDEO')}</option>
                <option value="IN_PERSON">{t('partnerFirms.interview.modes.IN_PERSON')}</option>
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-muted">{t('partnerFirms.interview.minutes')}</span>
              <input className="input h-10 w-28" type="number" min={15} max={180} step={15} value={minutes} onChange={(e) => setMinutes(Number(e.target.value) || 45)} />
            </label>
          </div>
          {mode === 'VIDEO' ? (
            <input className="input" type="url" required placeholder={t('partnerFirms.interview.link')} aria-label={t('partnerFirms.interview.link')} value={meetingUrl} maxLength={500} onChange={(e) => setMeetingUrl(e.target.value)} />
          ) : (
            <input className="input" required placeholder={t('partnerFirms.interview.location')} aria-label={t('partnerFirms.interview.location')} value={location} maxLength={300} onChange={(e) => setLocation(e.target.value)} />
          )}
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm text-muted">{t('partnerFirms.interview.slots')}</legend>
            {slots.map((s, idx) => (
              <div key={idx} className="flex flex-wrap items-center gap-2">
                <input className="input h-10 w-44" type="date" required value={s.day} onChange={(e) => setSlots((xs) => xs.map((x, j) => (j === idx ? { ...x, day: e.target.value } : x)))} />
                <input className="input h-10 w-32" type="time" required value={s.time} onChange={(e) => setSlots((xs) => xs.map((x, j) => (j === idx ? { ...x, time: e.target.value } : x)))} />
                {slots.length > 1 && (
                  <button type="button" className="btn-ghost btn-sm" aria-label={t('partnerFirms.interview.cancel')} onClick={() => setSlots((xs) => xs.filter((_, j) => j !== idx))}>
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                )}
              </div>
            ))}
            {slots.length < 5 && (
              <button type="button" className="btn-secondary btn-sm" onClick={() => setSlots((xs) => [...xs, emptySlot(7 + xs.length)])}>
                <Plus className="size-4" aria-hidden /> {t('partnerFirms.interview.addSlot')}
              </button>
            )}
          </fieldset>
          <textarea className="input min-h-16" placeholder={t('partnerFirms.interview.note')} aria-label={t('partnerFirms.interview.note')} value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
          <button type="submit" className="btn-primary btn-sm" disabled={send.isPending}>
            <CalendarClock className="size-4" aria-hidden /> {t('partnerFirms.interview.send')}
          </button>
        </form>
      )}
    </Section>
  );
};
