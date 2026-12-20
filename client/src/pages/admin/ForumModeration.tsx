import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ArrowLeft, Ban, EyeOff, Flag, Lock, Megaphone, MessageSquare, Pin, ShieldCheck, Trash2, UsersRound } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { usePageTitle } from '@/lib/usePageTitle';
import { registerCopy } from '@/i18n';
import { pagesAdminCommunity } from '@/i18n/pagesAdminCommunity';
import { pagesCommunity } from '@/i18n/pagesCommunity';
import { EmptyState, ErrorBlock, LoadingBlock, PageHead, Panel, StatTile } from '@/components/admin/ui';
import { fmtDateTime, toastError } from '@/components/admin/labels';
import { Tabs } from '@/components/ui/Tabs';
import { buttonClass } from '@/components/ui/Button';
import { AuthorLabel, FORUM_CATEGORIES, PostBody, ThreadFlags, type ForumCategory, type ForumThreadItem, type ForumThreadPage } from '@/pages/account/Community';

registerCopy(pagesAdminCommunity);
registerCopy(pagesCommunity);

interface Stats {
  openReports: number;
  threads: number;
  posts: number;
  bans: number;
}
interface Report {
  id: string;
  reason: string;
  note: string | null;
  createdAt: string;
  reporter: string | null;
  post: { id: string; body: string; isFirst: boolean; hidden: boolean; authorId: string; author: { name: string | null; staff: boolean; me: boolean }; createdAt: string };
  thread: { id: string; title: string; hidden: boolean; locked: boolean };
}
interface BanRow {
  userId: string;
  name: string | null;
  bannedAt: string;
  bannedUntil: string | null;
  reason: string | null;
}

type Tab = 'reports' | 'threads' | 'bans' | 'announce';

const useActions = () => {
  const qc = useQueryClient();
  const { t } = useTranslation();
  const done = () => {
    toast.success(t('aforum.done'));
    void qc.invalidateQueries({ queryKey: ['admin-forum'] });
  };
  const thread = useMutation({ mutationFn: async (v: { id: string; action: string }) => api.post(`/admin/forum/threads/${v.id}/moderate`, { action: v.action }), onSuccess: done, onError: (e) => toastError(e) });
  const post = useMutation({ mutationFn: async (v: { id: string; action: string; reason?: string }) => api.post(`/admin/forum/posts/${v.id}/moderate`, v), onSuccess: done, onError: (e) => toastError(e) });
  const report = useMutation({ mutationFn: async (v: { id: string; status: 'RESOLVED' | 'DISMISSED' }) => api.post(`/admin/forum/reports/${v.id}`, { status: v.status }), onSuccess: done, onError: (e) => toastError(e) });
  const ban = useMutation({
    mutationFn: async (v: { userId: string; days: number | null; reason: string | null }) => api.post('/admin/forum/bans', v),
    onSuccess: done,
    onError: (e) => toastError(e),
  });
  const unban = useMutation({ mutationFn: async (userId: string) => api.delete(`/admin/forum/bans/${userId}`), onSuccess: done, onError: (e) => toastError(e) });
  return { thread, post, report, ban, unban };
};

const BanButton = ({ userId }: { userId: string }) => {
  const { t } = useTranslation();
  const { ban } = useActions();
  const ask = () => {
    const days = window.prompt(t('aforum.banDays'), '7');
    if (days === null) return;
    const reason = window.prompt(t('aforum.banReason'), '') ?? '';
    const n = Number(days);
    ban.mutate({ userId, days: days.trim() && Number.isFinite(n) && n > 0 ? Math.floor(n) : null, reason: reason.trim() || null });
  };
  return (
    <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} onClick={ask} disabled={ban.isPending}>
      <Ban className="size-4" aria-hidden /> {t('aforum.actions.ban')}
    </button>
  );
};

const Reports = () => {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: ['admin-forum', 'reports'], queryFn: async () => (await api.get<{ items: Report[] }>('/admin/forum/reports')).data.items });
  const a = useActions();
  const { user } = useAuth();
  const admin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  if (q.isLoading) return <LoadingBlock />;
  if (q.error) return <ErrorBlock error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.length) return <EmptyState icon={Flag} title={t('aforum.noReports')} />;
  return (
    <ul className="space-y-3">
      {q.data.map((r) => (
        <li key={r.id} className="card space-y-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>
              <b className="text-ink">{t(`community.reasons.${r.reason}`)}</b> · {t('aforum.reportedBy', { name: r.reporter ?? '—' })} · {fmtDateTime(r.createdAt)}
            </span>
            <Link to={`/admin/forum/${r.thread.id}`} className="font-semibold text-link">
              {r.thread.title}
            </Link>
          </div>
          {r.note && <p className="text-sm text-muted">“{r.note}”</p>}
          <div className="rounded-xl bg-sunken p-3">
            <AuthorLabel author={r.post.author} />
            <PostBody text={r.post.body} />
          </div>
          <div className="flex flex-wrap gap-1">
            {r.post.isFirst ? (
              <button type="button" className={buttonClass({ variant: 'outline', size: 'sm' })} onClick={() => a.thread.mutate({ id: r.thread.id, action: 'hide' })}>
                <EyeOff className="size-4" aria-hidden /> {t('aforum.actions.hide')}
              </button>
            ) : (
              <button type="button" className={buttonClass({ variant: 'outline', size: 'sm' })} onClick={() => a.post.mutate({ id: r.post.id, action: 'hide', reason: r.reason })}>
                <EyeOff className="size-4" aria-hidden /> {t('aforum.actions.hide')}
              </button>
            )}
            <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} onClick={() => a.report.mutate({ id: r.id, status: 'DISMISSED' })}>
              {t('aforum.actions.dismiss')}
            </button>
            <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} onClick={() => a.report.mutate({ id: r.id, status: 'RESOLVED' })}>
              {t('aforum.actions.resolve')}
            </button>
            {admin && <BanButton userId={r.post.authorId} />}
          </div>
        </li>
      ))}
    </ul>
  );
};

const Threads = () => {
  const { t } = useTranslation();
  const [hidden, setHidden] = useState(false);
  const [category, setCategory] = useState<ForumCategory | ''>('');
  const q = useQuery({
    queryKey: ['admin-forum', 'threads', hidden, category],
    queryFn: async () => (await api.get<{ items: ForumThreadItem[] }>('/admin/forum/threads', { params: { hidden: hidden ? '1' : undefined, category: category || undefined } })).data.items,
  });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <select className="input h-9 w-auto" value={category} onChange={(e) => setCategory(e.target.value as ForumCategory | '')} aria-label={t('aforum.announceCategory')}>
          <option value="">{t('community.categories.all')}</option>
          {FORUM_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(`community.categories.${c}`)}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="size-4" checked={hidden} onChange={(e) => setHidden(e.target.checked)} /> {t('aforum.showHidden')}
        </label>
      </div>
      {q.isLoading ? (
        <LoadingBlock />
      ) : !q.data?.length ? (
        <EmptyState icon={MessageSquare} title={t('aforum.noThreads')} />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {q.data.map((th) => (
            <li key={th.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <ThreadFlags th={th} />
                  {th.hidden && <span className="rounded-full bg-danger-bg px-2 py-0.5 text-[11px] font-semibold text-danger-fg">{t('aforum.hidden')}</span>}
                  <span className="text-xs text-muted">
                    {t(`community.categories.${th.category}`)}
                    {th.city ? ` · ${th.city}` : ''} · {fmtDateTime(th.lastPostAt)}
                  </span>
                </div>
                <Link to={`/admin/forum/${th.id}`} className="font-semibold text-ink hover:underline">
                  {th.title}
                </Link>
                <p className="text-xs text-muted">
                  <AuthorLabel author={th.author} /> · {t('community.replies', { count: th.replyCount })}
                </p>
              </div>
              <Link to={`/admin/forum/${th.id}`} className={buttonClass({ variant: 'outline', size: 'sm' })}>
                {t('aforum.open')}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const Bans = () => {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: ['admin-forum', 'bans'], queryFn: async () => (await api.get<{ items: BanRow[] }>('/admin/forum/bans')).data.items });
  const { unban } = useActions();
  const { user } = useAuth();
  const admin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  if (q.isLoading) return <LoadingBlock />;
  if (!q.data?.length) return <EmptyState icon={Ban} title={t('aforum.noBans')} />;
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {q.data.map((b) => (
        <li key={b.userId} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
          <span>
            <b className="text-ink">{b.name ?? '—'}</b> · {b.bannedUntil ? t('aforum.bannedUntil', { date: fmtDateTime(b.bannedUntil) }) : t('aforum.bannedForever')}
            {b.reason ? ` · ${b.reason}` : ''}
          </span>
          {admin && (
            <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} onClick={() => unban.mutate(b.userId)} disabled={unban.isPending}>
              {t('aforum.actions.unban')}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
};

const Announce = ({ onDone }: { onDone: () => void }) => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [category, setCategory] = useState<ForumCategory>('GENERAL');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [city, setCity] = useState('');
  const [announcement, setAnnouncement] = useState(true);
  const create = useMutation({
    mutationFn: async () => api.post('/admin/forum/threads', { category, city: category === 'CITY' ? city : null, title, body, announcement, pinned: true }),
    onSuccess: () => {
      toast.success(t('aforum.done'));
      void qc.invalidateQueries({ queryKey: ['admin-forum'] });
      onDone();
    },
    onError: (e) => toastError(e),
  });
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="af-cat">
            {t('aforum.announceCategory')}
          </label>
          <select id="af-cat" className="input" value={category} onChange={(e) => setCategory(e.target.value as ForumCategory)}>
            {FORUM_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`community.categories.${c}`)}
              </option>
            ))}
          </select>
        </div>
        {category === 'CITY' && (
          <div>
            <label className="label" htmlFor="af-city">
              {t('community.city')}
            </label>
            <input id="af-city" className="input" value={city} onChange={(e) => setCity(e.target.value)} required maxLength={80} />
          </div>
        )}
      </div>
      <div>
        <label className="label" htmlFor="af-title">
          {t('aforum.announceTitle')}
        </label>
        <input id="af-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={5} maxLength={160} />
      </div>
      <div>
        <label className="label" htmlFor="af-body">
          {t('aforum.announceBody')}
        </label>
        <textarea id="af-body" className="input min-h-32" value={body} onChange={(e) => setBody(e.target.value)} required maxLength={5000} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4" checked={announcement} onChange={(e) => setAnnouncement(e.target.checked)} /> {t('aforum.asAnnouncement')}
      </label>
      <button type="submit" className={buttonClass({ size: 'sm' })} disabled={create.isPending}>
        <Megaphone className="size-4" aria-hidden /> {t('aforum.actions.send')}
      </button>
    </form>
  );
};

const ThreadDetail = ({ id }: { id: string }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const admin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const qc = useQueryClient();
  const a = useActions();
  const [reply, setReply] = useState('');
  const q = useQuery({ queryKey: ['admin-forum', 'thread', id], queryFn: async () => (await api.get<ForumThreadPage>(`/admin/forum/threads/${id}`)).data });
  const send = useMutation({
    mutationFn: async () => api.post(`/admin/forum/threads/${id}/posts`, { body: reply }),
    onSuccess: () => {
      setReply('');
      void qc.invalidateQueries({ queryKey: ['admin-forum'] });
    },
    onError: (e) => toastError(e),
  });
  if (q.isLoading) return <LoadingBlock />;
  if (q.error || !q.data) return <ErrorBlock error={q.error} onRetry={() => q.refetch()} />;
  const { thread, posts } = q.data;
  const act = (action: string) => a.thread.mutate({ id, action });
  const btn = buttonClass({ variant: 'outline', size: 'sm' });
  return (
    <div className="space-y-4">
      <Link to="/admin/forum" className="inline-flex items-center gap-1 text-sm font-semibold text-link">
        <ArrowLeft className="size-4" aria-hidden /> {t('aforum.back')}
      </Link>
      <Panel
        title={
          <span className="flex flex-wrap items-center gap-2">
            {thread.title} <ThreadFlags th={thread} />
            {thread.hidden && <span className="rounded-full bg-danger-bg px-2 py-0.5 text-[11px] font-semibold text-danger-fg">{t('aforum.hidden')}</span>}
          </span>
        }
        icon={UsersRound}
      >
        <div className="flex flex-wrap gap-1">
          <button type="button" className={btn} onClick={() => act(thread.hidden ? 'unhide' : 'hide')}>
            <EyeOff className="size-4" aria-hidden /> {t(thread.hidden ? 'aforum.actions.unhide' : 'aforum.actions.hide')}
          </button>
          <button type="button" className={btn} onClick={() => act(thread.locked ? 'unlock' : 'lock')}>
            <Lock className="size-4" aria-hidden /> {t(thread.locked ? 'aforum.actions.unlock' : 'aforum.actions.lock')}
          </button>
          <button type="button" className={btn} onClick={() => act(thread.pinned ? 'unpin' : 'pin')}>
            <Pin className="size-4" aria-hidden /> {t(thread.pinned ? 'aforum.actions.unpin' : 'aforum.actions.pin')}
          </button>
          <button type="button" className={btn} onClick={() => act(thread.announcement ? 'unannounce' : 'announce')}>
            <Megaphone className="size-4" aria-hidden /> {t(thread.announcement ? 'aforum.actions.unannounce' : 'aforum.actions.announce')}
          </button>
          {admin && (
            <button
              type="button"
              className={buttonClass({ variant: 'danger', size: 'sm' })}
              onClick={() => {
                if (window.confirm(t('aforum.deleteConfirm'))) a.thread.mutate({ id, action: 'delete' });
              }}
            >
              <Trash2 className="size-4" aria-hidden /> {t('aforum.actions.delete')}
            </button>
          )}
          {admin && thread.authorId && !thread.author.staff && <BanButton userId={thread.authorId} />}
        </div>
        {!admin && <p className="mt-2 text-xs text-muted">{t('aforum.adminOnly')}</p>}
      </Panel>
      <ol className="space-y-3">
        {posts.map((p) => (
          <li key={p.id} className="card space-y-2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <AuthorLabel author={p.author} />
              <span>
                {fmtDateTime(p.createdAt)} · ♥ {p.likeCount}
              </span>
            </div>
            {p.hidden && (
              <p className="text-xs font-semibold text-danger-fg">
                {t('aforum.hidden')}
                {p.hiddenReason ? ` · ${p.hiddenReason}` : ''}
              </p>
            )}
            {p.body !== null && <PostBody text={p.body} />}
            {!p.isFirst && (
              <div className="flex flex-wrap gap-1">
                <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} onClick={() => a.post.mutate({ id: p.id, action: p.hidden ? 'unhide' : 'hide' })}>
                  <EyeOff className="size-4" aria-hidden /> {t(p.hidden ? 'aforum.actions.unhide' : 'aforum.actions.hide')}
                </button>
                <button
                  type="button"
                  className={buttonClass({ variant: 'ghost', size: 'sm' })}
                  onClick={() => {
                    if (window.confirm(t('aforum.deleteConfirm'))) a.post.mutate({ id: p.id, action: 'delete' });
                  }}
                >
                  <Trash2 className="size-4" aria-hidden /> {t('aforum.actions.delete')}
                </button>
                {admin && p.authorId && !p.author.staff && <BanButton userId={p.authorId} />}
              </div>
            )}
          </li>
        ))}
      </ol>
      <form
        className="card space-y-2 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate();
        }}
      >
        <label className="label flex items-center gap-1.5" htmlFor="af-reply">
          <ShieldCheck className="size-4 text-primary" aria-hidden /> {t('aforum.actions.reply')}
        </label>
        <textarea id="af-reply" className="input min-h-28" value={reply} onChange={(e) => setReply(e.target.value)} required maxLength={5000} />
        <button type="submit" className={buttonClass({ size: 'sm' })} disabled={send.isPending || reply.trim().length < 2}>
          {t('aforum.actions.send')}
        </button>
      </form>
    </div>
  );
};

/** /admin/forum and /admin/forum/:id — "İcma moderasiyası" (server routes/admin/forum.ts). */
export default function AdminForumModeration() {
  const { t } = useTranslation();
  usePageTitle(t('aforum.title'));
  const id = useParams()['*'] || undefined; // /admin/forum/<threadId>
  const [tab, setTab] = useState<Tab>('reports');
  const stats = useQuery({ queryKey: ['admin-forum', 'stats'], queryFn: async () => (await api.get<Stats>('/admin/forum/stats')).data });
  return (
    <div className="space-y-6">
      <PageHead title={t('aforum.title')} subtitle={t('aforum.subtitle')} />
      {id ? (
        <ThreadDetail key={id} id={id} />
      ) : (
        <>
          {stats.data && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatTile label={t('aforum.stats.openReports')} value={stats.data.openReports} tone={stats.data.openReports ? 'warn' : undefined} icon={Flag} />
              <StatTile label={t('aforum.stats.threads')} value={stats.data.threads} icon={MessageSquare} />
              <StatTile label={t('aforum.stats.posts')} value={stats.data.posts} icon={UsersRound} />
              <StatTile label={t('aforum.stats.bans')} value={stats.data.bans} icon={Ban} />
            </div>
          )}
          <Tabs
            items={(['reports', 'threads', 'bans', 'announce'] as const).map((k) => ({ key: k, label: t(`aforum.tabs.${k}`), count: k === 'reports' ? stats.data?.openReports : undefined }))}
            value={tab}
            onChange={setTab}
            label={t('aforum.title')}
            idPrefix="aforum"
          />
          {tab === 'reports' && <Reports />}
          {tab === 'threads' && <Threads />}
          {tab === 'bans' && <Bans />}
          {tab === 'announce' && <Announce onDone={() => setTab('threads')} />}
        </>
      )}
    </div>
  );
}
