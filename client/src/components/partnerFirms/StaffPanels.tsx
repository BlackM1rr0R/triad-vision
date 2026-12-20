import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import clsx from 'clsx';
import { Building2, CalendarClock, Send, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { pagesPartnerFirms } from '@/i18n/pagesPartnerFirms';
import { firmError, fmtBerlin, statusTone, type CandidateStatus, type FirmInterview, type InterviewStatus } from './shared';

registerCopy(pagesPartnerFirms);

interface Link_ {
  id: string;
  partnerId: string;
  partnerName: string | null;
  source: 'PROPOSED' | 'ASSIGNED';
  status: CandidateStatus;
  reason: string | null;
  decidedAt: string | null;
  decidedByKind: 'PARTNER' | 'STAFF' | null;
}
type StaffInterview = FirmInterview & { partnerId: string; partnerName: string | null; caseId?: string; case?: { number: string; client: string } | null };

const OVERRIDE = ['SHORTLISTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN'] as const;

/**
 * Case page (Ümumi tab, #partner-firms): German partner firms this candidate was proposed to (or the case's own firm),
 * their decisions, interview proposals; staff propose to a firm, override a status (reason, audited) or cancel an
 * interview. Server: /api/admin/partner-candidates/cases/:caseId.
 */
export const CasePartnerFirmsPanel = ({ caseId }: { caseId: string }) => {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const key = ['admin', 'partner-candidates', caseId];
  const q = useQuery({
    queryKey: key,
    queryFn: async () => (await api.get<{ links: Link_[]; interviews: StaffInterview[]; firms: { id: string; name: string }[]; sharingAllowed: boolean }>(`/admin/partner-candidates/cases/${encodeURIComponent(caseId)}`)).data,
  });
  const [firm, setFirm] = useState('');
  const [over, setOver] = useState<{ partnerId: string; status: string; reason: string } | null>(null);
  const [cancel, setCancel] = useState<{ id: string; reason: string } | null>(null);
  const done = () => void qc.invalidateQueries({ queryKey: key });
  const propose = useMutation({ mutationFn: async () => api.post(`/admin/partner-candidates/cases/${encodeURIComponent(caseId)}/propose`, { partnerId: firm }), onSuccess: () => (setFirm(''), done()), onError: (e) => toast.error(firmError(t, e)) });
  const override = useMutation({ mutationFn: async () => api.post(`/admin/partner-candidates/cases/${encodeURIComponent(caseId)}/status`, over), onSuccess: () => (setOver(null), done()), onError: (e) => toast.error(firmError(t, e)) });
  const cancelIv = useMutation({ mutationFn: async () => api.post(`/admin/partner-candidates/interviews/${encodeURIComponent(cancel!.id)}/cancel`, { reason: cancel!.reason }), onSuccess: () => (setCancel(null), done()), onError: (e) => toast.error(firmError(t, e)) });
  if (!q.data) return null;
  const d = q.data;
  return (
    <section id="partner-firms" className="card scroll-mt-32 p-5 sm:p-6" aria-labelledby="partner-firms-h">
      <h2 id="partner-firms-h" className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
        <Building2 className="size-5 text-primary" aria-hidden /> {t('partnerFirms.admin.title')}
      </h2>
      <p className="mt-1 text-xs text-muted">{t('partnerFirms.admin.intro')}</p>
      {d.links.length === 0 ? (
        <p className="mt-3 text-sm text-muted">{t('partnerFirms.admin.none')}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line text-sm">
          {d.links.map((l) => (
            <li key={l.partnerId} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="min-w-0">
                <span className="font-semibold text-ink">{l.partnerName}</span>{' '}
                <span className={clsx('rounded-full px-2 py-0.5 text-xs font-semibold', statusTone[l.status])}>{t(`partnerFirms.status.${l.status}`)}</span>
                <span className="block text-xs text-muted">
                  {[t(`partnerFirms.source.${l.source}`), l.decidedByKind && t(`partnerFirms.admin.by.${l.decidedByKind}`), l.decidedAt && new Date(l.decidedAt).toLocaleString(i18n.language), l.reason].filter(Boolean).join(' · ')}
                </span>
              </span>
              <button type="button" className="btn-secondary btn-sm" onClick={() => setOver({ partnerId: l.partnerId, status: 'SHORTLISTED', reason: '' })}>
                {t('partnerFirms.admin.override')}
              </button>
            </li>
          ))}
        </ul>
      )}
      {over && (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border border-line p-3">
          <select className="input h-10" aria-label={t('partnerFirms.admin.override')} value={over.status} onChange={(e) => setOver({ ...over, status: e.target.value })}>
            {OVERRIDE.map((s) => (
              <option key={s} value={s}>
                {t(`partnerFirms.status.${s}`)}
              </option>
            ))}
          </select>
          <input className="input h-10 min-w-56 flex-1" placeholder={t('partnerFirms.admin.overrideReason')} aria-label={t('partnerFirms.admin.overrideReason')} value={over.reason} maxLength={2000} onChange={(e) => setOver({ ...over, reason: e.target.value })} />
          <button type="button" className="btn-primary btn-sm" disabled={override.isPending || over.reason.trim().length < 3} onClick={() => override.mutate()}>
            {t('partnerFirms.admin.override')}
          </button>
        </div>
      )}

      {d.interviews.length > 0 && (
        <ul className="mt-4 space-y-2 text-sm">
          {d.interviews.map((i) => (
            <li key={i.id} className="rounded-xl border border-line p-3">
              <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                <CalendarClock className="size-4" aria-hidden /> {i.partnerName} · {t(`partnerFirms.interview.modes.${i.mode}`)} · {t(`partnerFirms.interview.status.${i.status}`)}
              </p>
              <p className="text-xs text-muted">{i.status === 'BOOKED' && i.startsAt ? `${fmtBerlin(i.startsAt, i18n.language)} (${t('partnerFirms.interview.berlin')})` : i.slots.map((s) => fmtBerlin(s, i18n.language)).join(' · ')}</p>
              {i.status !== 'CANCELLED' &&
                (cancel?.id === i.id ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <input className="input h-9 flex-1" placeholder={t('partnerFirms.interview.cancelReason')} aria-label={t('partnerFirms.interview.cancelReason')} value={cancel.reason} maxLength={500} onChange={(e) => setCancel({ ...cancel, reason: e.target.value })} />
                    <button type="button" className="btn-secondary btn-sm text-danger" disabled={cancelIv.isPending || cancel.reason.trim().length < 3} onClick={() => cancelIv.mutate()}>
                      <XCircle className="size-4" aria-hidden /> {t('partnerFirms.interview.cancel')}
                    </button>
                  </div>
                ) : (
                  <button type="button" className="mt-1 text-xs font-semibold text-danger hover:underline" onClick={() => setCancel({ id: i.id, reason: '' })}>
                    {t('partnerFirms.interview.cancel')}
                  </button>
                ))}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {d.sharingAllowed ? (
          <>
            <select className="input h-10 min-w-56" aria-label={t('partnerFirms.admin.firm')} value={firm} onChange={(e) => setFirm(e.target.value)}>
              <option value="">{t('partnerFirms.admin.choose')}</option>
              {d.firms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <button type="button" className="btn-primary btn-sm" disabled={!firm || propose.isPending} onClick={() => propose.mutate()}>
              <Send className="size-4" aria-hidden /> {t('partnerFirms.admin.propose')}
            </button>
          </>
        ) : (
          <p className="text-xs text-muted">{t('partnerFirms.admin.noSharing')}</p>
        )}
      </div>
    </section>
  );
};

/** "Müsahibələr" page: interviews of German partner firms (server /api/admin/partner-candidates/interviews). */
export const PartnerFirmInterviewsList = () => {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState<InterviewStatus | ''>('');
  const q = useQuery({
    queryKey: ['admin', 'partner-interviews', status],
    queryFn: async () => (await api.get<{ items: StaffInterview[] }>('/admin/partner-candidates/interviews', { params: status ? { status } : {} })).data.items,
  });
  return (
    <section className="card p-5 sm:p-6" aria-labelledby="partner-firm-interviews-h">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="partner-firm-interviews-h" className="font-display text-lg font-semibold text-ink">
            {t('partnerFirms.admin.interviews')}
          </h2>
          <p className="text-xs text-muted">{t('partnerFirms.admin.interviewsIntro')}</p>
        </div>
        <select className="input h-9" aria-label={t('partnerFirms.interview.title')} value={status} onChange={(e) => setStatus(e.target.value as InterviewStatus | '')}>
          <option value="">{t('partnerFirms.admin.all')}</option>
          {(['OPEN', 'BOOKED', 'CANCELLED'] as const).map((s) => (
            <option key={s} value={s}>
              {t(`partnerFirms.interview.status.${s}`)}
            </option>
          ))}
        </select>
      </div>
      {!q.data?.length ? (
        <p className="mt-3 text-sm text-muted">{t('partnerFirms.interview.none')}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line text-sm">
          {q.data.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="min-w-0">
                <span className="font-semibold text-ink">
                  {i.partnerName} · {i.case?.client}
                </span>
                <span className="block text-xs text-muted">
                  {t(`partnerFirms.interview.status.${i.status}`)} · {i.status === 'BOOKED' && i.startsAt ? `${fmtBerlin(i.startsAt, i18n.language)} (${t('partnerFirms.interview.berlin')})` : i.slots.map((s) => fmtBerlin(s, i18n.language)).join(' · ')}
                </span>
              </span>
              {i.caseId && (
                <Link to={`/admin/cases/${i.caseId}#partner-firms`} className="text-xs font-semibold text-link hover:underline">
                  {t('partnerFirms.admin.case')} {i.case?.number}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
