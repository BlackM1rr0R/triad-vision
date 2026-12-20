import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Eye, Newspaper, Plus, RefreshCw, Save, Send, Trash2, Undo2, X } from 'lucide-react';
import { api } from '@/lib/api';
import { usePageTitle } from '@/lib/usePageTitle';
import { registerCopy } from '@/i18n';
import { pagesAdminCommunity } from '@/i18n/pagesAdminCommunity';
import { EmptyState, ErrorBlock, LoadingBlock, PageHead, Panel, StatTile } from '@/components/admin/ui';
import { fmtDateTime, toastError } from '@/components/admin/labels';
import { buttonClass } from '@/components/ui/Button';

registerCopy(pagesAdminCommunity);

const LANGS = ['az', 'de', 'en', 'ru'] as const;
type Lang = (typeof LANGS)[number];
type L10n = Record<Lang, string>;

interface Issue {
  id: string;
  month: string;
  status: 'DRAFT' | 'APPROVED' | 'SENDING' | 'SENT' | 'CANCELLED';
  subject: L10n;
  intro: L10n;
  items: { vacancies: unknown[]; posts: unknown[] };
  autoDrafted: boolean;
  scheduledAt: string | null;
  sentAt: string | null;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  createdAt: string;
}
interface Overview {
  audience: { subscribed: number; pending: number; unsubscribed: number };
  issues: Issue[];
}

const IssueEditor = ({ issue }: { issue: Issue }) => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [lng, setLng] = useState<Lang>('az');
  const [subject, setSubject] = useState<L10n>(issue.subject);
  const [intro, setIntro] = useState<L10n>(issue.intro);
  const [when, setWhen] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    setSubject(issue.subject);
    setIntro(issue.intro);
  }, [issue.id, issue.subject, issue.intro]);
  const draft = issue.status === 'DRAFT';
  const refresh = () => void qc.invalidateQueries({ queryKey: ['admin-newsletter'] });
  const call = (fn: () => Promise<unknown>, ok?: string) =>
    fn()
      .then(() => {
        if (ok) toast.success(ok);
        refresh();
      })
      .catch((e) => toastError(e));
  const save = useMutation({ mutationFn: async () => api.put(`/admin/newsletter/issues/${issue.id}`, { subject, intro }), onSuccess: () => {
      toast.success(t('anews.saved'));
      refresh();
    },
    onError: (e) => toastError(e) });
  const showPreview = async () => {
    try {
      if (draft) await api.put(`/admin/newsletter/issues/${issue.id}`, { subject, intro });
      const r = await api.get<{ html: string }>(`/admin/newsletter/issues/${issue.id}/preview`, { params: { lng } });
      setPreview(r.data.html);
    } catch (e) {
      toastError(e);
    }
  };
  const approve = () => {
    if (!window.confirm(t('anews.approveConfirm'))) return;
    void call(async () => {
      await api.put(`/admin/newsletter/issues/${issue.id}`, { subject, intro });
      await api.post(`/admin/newsletter/issues/${issue.id}/approve`, { scheduledAt: when ? new Date(when).toISOString() : null });
    });
  };
  const pct = issue.recipientCount ? Math.round((issue.sentCount / issue.recipientCount) * 100) : 0;

  return (
    <Panel
      title={
        <span className="flex flex-wrap items-center gap-2">
          {issue.month} · {t(`anews.status.${issue.status}`)}
          {issue.autoDrafted && <span className="text-xs font-normal text-muted">({t('anews.auto')})</span>}
        </span>
      }
      icon={Newspaper}
    >
      <div className="space-y-3">
        <p className="text-xs text-muted">{t('anews.items', { v: issue.items.vacancies.length, p: issue.items.posts.length })}</p>
        {(issue.status === 'SENDING' || issue.status === 'SENT') && (
          <div>
            <div className="h-2 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-1 text-xs text-muted tabular-nums">
              {t('anews.progress', { sent: issue.sentCount, total: issue.recipientCount, failed: issue.failedCount })}
              {issue.sentAt ? ` · ${fmtDateTime(issue.sentAt)}` : ''}
            </p>
          </div>
        )}
        <div className="flex gap-1" role="tablist" aria-label="lang">
          {LANGS.map((l) => (
            <button key={l} type="button" role="tab" aria-selected={lng === l} className={buttonClass({ variant: lng === l ? 'secondary' : 'ghost', size: 'sm' })} onClick={() => setLng(l)}>
              {t(`anews.langs.${l}`)}
            </button>
          ))}
        </div>
        <div>
          <label className="label" htmlFor={`ns-${issue.id}`}>
            {t('anews.subject', { lng: lng.toUpperCase() })}
          </label>
          <input id={`ns-${issue.id}`} className="input" value={subject[lng]} disabled={!draft} maxLength={200} onChange={(e) => setSubject({ ...subject, [lng]: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor={`ni-${issue.id}`}>
            {t('anews.intro', { lng: lng.toUpperCase() })}
          </label>
          <textarea id={`ni-${issue.id}`} className="input min-h-28" value={intro[lng]} disabled={!draft} maxLength={4000} onChange={(e) => setIntro({ ...intro, [lng]: e.target.value })} />
        </div>
        <div className="flex flex-wrap gap-2">
          {draft && (
            <>
              <button type="button" className={buttonClass({ variant: 'outline', size: 'sm' })} onClick={() => save.mutate()} disabled={save.isPending}>
                <Save className="size-4" aria-hidden /> {t('anews.save')}
              </button>
              <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} onClick={() => void call(() => api.post(`/admin/newsletter/issues/${issue.id}/refresh`))}>
                <RefreshCw className="size-4" aria-hidden /> {t('anews.refresh')}
              </button>
            </>
          )}
          <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} onClick={() => void showPreview()}>
            <Eye className="size-4" aria-hidden /> {t('anews.preview')}
          </button>
          <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} onClick={() => void call(() => api.post(`/admin/newsletter/issues/${issue.id}/test`, { lng }), t('anews.testSent'))}>
            <Send className="size-4" aria-hidden /> {t('anews.test')}
          </button>
          {issue.status === 'APPROVED' && (
            <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} onClick={() => void call(() => api.post(`/admin/newsletter/issues/${issue.id}/unapprove`))}>
              <Undo2 className="size-4" aria-hidden /> {t('anews.unapprove')}
            </button>
          )}
          {(issue.status === 'DRAFT' || issue.status === 'APPROVED' || issue.status === 'SENDING') && (
            <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} onClick={() => void call(() => api.post(`/admin/newsletter/issues/${issue.id}/cancel`))}>
              <X className="size-4" aria-hidden /> {t('anews.cancel')}
            </button>
          )}
          {(issue.status === 'DRAFT' || (issue.status === 'CANCELLED' && !issue.sentCount)) && (
            <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} onClick={() => void call(() => api.delete(`/admin/newsletter/issues/${issue.id}`))}>
              <Trash2 className="size-4" aria-hidden /> {t('anews.remove')}
            </button>
          )}
        </div>
        {draft && (
          <div className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
            <div>
              <label className="label" htmlFor={`nw-${issue.id}`}>
                {t('anews.schedule')}
              </label>
              <input id={`nw-${issue.id}`} type="datetime-local" className="input h-10" value={when} onChange={(e) => setWhen(e.target.value)} />
            </div>
            <button type="button" className={buttonClass({ size: 'sm' })} onClick={approve}>
              <Send className="size-4" aria-hidden /> {t('anews.approve')}
            </button>
          </div>
        )}
        {preview && (
          <div className="rounded-xl border border-line">
            <div className="flex justify-end p-1">
              <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} onClick={() => setPreview(null)} aria-label="×">
                <X className="size-4" aria-hidden />
              </button>
            </div>
            {/* The server renders the e-mail; shown sandboxed (no scripts, no same-origin). */}
            <iframe title={t('anews.preview')} sandbox="" srcDoc={preview} className="h-[640px] w-full rounded-b-xl bg-white" />
          </div>
        )}
      </div>
    </Panel>
  );
};

/** /admin/newsletter — monthly newsletter (server routes/admin/newsletter.ts, ADMIN+). */
export default function AdminNewsletter() {
  const { t } = useTranslation();
  usePageTitle(t('anews.title'));
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-newsletter'], queryFn: async () => (await api.get<Overview>('/admin/newsletter')).data, refetchInterval: (query) => (query.state.data?.issues.some((i) => i.status === 'SENDING') ? 10_000 : false) });
  const create = useMutation({
    mutationFn: async () => api.post('/admin/newsletter/issues', {}),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-newsletter'] }),
    onError: (e) => toastError(e),
  });
  return (
    <div className="space-y-6">
      <PageHead
        title={t('anews.title')}
        subtitle={t('anews.subtitle')}
        actions={
          <button type="button" className={buttonClass({ size: 'sm' })} onClick={() => create.mutate()} disabled={create.isPending}>
            <Plus className="size-4" aria-hidden /> {t('anews.newDraft')}
          </button>
        }
      />
      {q.isLoading ? (
        <LoadingBlock />
      ) : q.error || !q.data ? (
        <ErrorBlock error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <StatTile label={t('anews.audience.subscribed')} value={q.data.audience.subscribed} tone="good" />
            <StatTile label={t('anews.audience.pending')} value={q.data.audience.pending} />
            <StatTile label={t('anews.audience.unsubscribed')} value={q.data.audience.unsubscribed} />
          </div>
          <p className="text-xs text-muted">{t('anews.note')}</p>
          {q.data.issues.length ? q.data.issues.map((i) => <IssueEditor key={i.id} issue={i} />) : <EmptyState icon={Newspaper} title={t('anews.empty')} />}
        </>
      )}
    </div>
  );
}
