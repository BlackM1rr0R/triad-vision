import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import clsx from 'clsx';
import { ArrowLeft, CheckCircle2, Flag, Heart, Lock, Megaphone, MessageSquarePlus, Pin, Search, ShieldCheck, Trash2, UsersRound } from 'lucide-react';
import { api, errorCode } from '@/lib/api';
import { useL10n } from '@/lib/l10n';
import { usePageTitle } from '@/lib/usePageTitle';
import { registerCopy } from '@/i18n';
import { pagesCommunity } from '@/i18n/pagesCommunity';
import { buttonClass } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { Switch } from '@/components/ui/Switch';
import { Spinner } from '@/components/ui/Spinner';

registerCopy(pagesCommunity);

export const FORUM_CATEGORIES = ['GENERAL', 'VISA', 'LIFE', 'CITY', 'JOBS'] as const;
export type ForumCategory = (typeof FORUM_CATEGORIES)[number];

export interface ForumAuthor {
  name: string | null;
  staff: boolean;
  me: boolean;
}

export interface ForumThreadItem {
  id: string;
  category: ForumCategory;
  city: string | null;
  title: string;
  excerpt: string;
  author: ForumAuthor;
  pinned: boolean;
  announcement: boolean;
  locked: boolean;
  answered: boolean;
  replyCount: number;
  lastPostAt: string;
  createdAt: string;
  hidden?: boolean;
  authorId?: string;
}

export interface ForumPostItem {
  id: string;
  isFirst: boolean;
  author: ForumAuthor;
  body: string | null;
  hidden: boolean;
  hiddenReason?: string | null;
  authorId?: string;
  likeCount: number;
  likedByMe: boolean;
  best: boolean;
  createdAt: string;
}

export interface ForumThreadPage {
  thread: ForumThreadItem & { bestPostId: string | null; canMarkBest: boolean };
  posts: ForumPostItem[];
  totalPosts: number;
  page: number;
  pageSize: number;
}

interface Meta {
  categories: ForumCategory[];
  cities: { city: string; threads: number }[];
  myCity: string | null;
  notifyReplies: boolean;
  banned: { until: string | null; reason: string | null } | null;
  limits: { titleMax: number; bodyMax: number };
}

/** Error code → text of the forum (falls back to the generic message). */
export const useForumError = () => {
  const { t } = useTranslation();
  return (err: unknown) => {
    const key = `community.errors.${errorCode(err)}`;
    const msg = t(key);
    return msg === key ? t('community.errors.generic') : msg;
  };
};

export const AuthorLabel = ({ author }: { author: ForumAuthor }) => {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-1.5 font-medium text-ink">
      {author.staff && <ShieldCheck className="size-4 text-primary" aria-hidden />}
      {author.name ?? t('community.deleted')}
      {author.staff && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-300">{t('community.staffBadge')}</span>}
      {author.me && <span className="text-xs font-normal text-muted">({t('community.you')})</span>}
    </span>
  );
};

/** Plain text with line breaks (never HTML: bodies are user text). */
export const PostBody = ({ text }: { text: string }) => <div className="text-sm leading-relaxed whitespace-pre-wrap break-words text-ink">{text}</div>;

export const ThreadFlags = ({ th }: { th: Pick<ForumThreadItem, 'pinned' | 'announcement' | 'locked' | 'answered'> }) => {
  const { t } = useTranslation();
  const chip = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold';
  return (
    <>
      {th.announcement && (
        <span className={clsx(chip, 'bg-warning-bg text-warning-fg')}>
          <Megaphone className="size-3" aria-hidden /> {t('community.announcement')}
        </span>
      )}
      {th.pinned && !th.announcement && (
        <span className={clsx(chip, 'bg-sunken text-muted')}>
          <Pin className="size-3" aria-hidden /> {t('community.pinned')}
        </span>
      )}
      {th.answered && (
        <span className={clsx(chip, 'bg-success-bg text-success-fg')}>
          <CheckCircle2 className="size-3" aria-hidden /> {t('community.answered')}
        </span>
      )}
      {th.locked && (
        <span className={clsx(chip, 'bg-sunken text-muted')}>
          <Lock className="size-3" aria-hidden /> {t('community.locked')}
        </span>
      )}
    </>
  );
};

// ─── List ───────────────────────────────────────────────────────────────

const NewThreadForm = ({ meta, category, onDone }: { meta: Meta; category: ForumCategory | null; onDone: (id: string) => void }) => {
  const { t } = useTranslation();
  const errText = useForumError();
  const [cat, setCat] = useState<ForumCategory>(category ?? 'GENERAL');
  const [city, setCity] = useState(meta.myCity ?? '');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const create = useMutation({
    mutationFn: async () => (await api.post<{ id: string }>('/forum/threads', { category: cat, city: cat === 'CITY' ? city : null, title, body })).data,
    onSuccess: (d) => {
      toast.success(t('community.created'));
      onDone(d.id);
    },
    onError: (err) => toast.error(errText(err)),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };
  return (
    <form onSubmit={submit} className="card space-y-3 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="forum-cat">
            {t('community.category')}
          </label>
          <select id="forum-cat" className="input" value={cat} onChange={(e) => setCat(e.target.value as ForumCategory)}>
            {FORUM_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`community.categories.${c}`)}
              </option>
            ))}
          </select>
        </div>
        {cat === 'CITY' && (
          <div>
            <label className="label" htmlFor="forum-city">
              {t('community.city')}
            </label>
            <input id="forum-city" className="input" list="forum-cities" value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} required />
            <datalist id="forum-cities">
              {meta.cities.map((c) => (
                <option key={c.city} value={c.city} />
              ))}
            </datalist>
          </div>
        )}
      </div>
      <div>
        <label className="label" htmlFor="forum-title">
          {t('community.titleLabel')}
        </label>
        <input id="forum-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} minLength={5} maxLength={meta.limits.titleMax} required />
      </div>
      <div>
        <label className="label" htmlFor="forum-body">
          {t('community.bodyLabel')}
        </label>
        <textarea id="forum-body" className="input min-h-32" value={body} onChange={(e) => setBody(e.target.value)} maxLength={meta.limits.bodyMax} required />
        <p className="mt-1 text-xs text-muted">{t('community.privacy')}</p>
      </div>
      <button type="submit" className={buttonClass({ size: 'sm' })} disabled={create.isPending || title.trim().length < 5 || body.trim().length < 2}>
        {create.isPending ? <Spinner className="size-4" /> : <MessageSquarePlus className="size-4" aria-hidden />} {t('community.post')}
      </button>
    </form>
  );
};

const ThreadList = () => {
  const { t } = useTranslation();
  const { dateTime } = useL10n();
  const qc = useQueryClient();
  usePageTitle(t('community.title'));
  const [category, setCategory] = useState<ForumCategory | null>(null);
  const [city, setCity] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [mine, setMine] = useState(false);
  const [page, setPage] = useState(1);
  const [composing, setComposing] = useState(false);
  const meta = useQuery({ queryKey: ['forum-meta'], queryFn: async () => (await api.get<Meta>('/forum/meta')).data });
  const list = useQuery({
    queryKey: ['forum-threads', category, city, search, mine, page],
    queryFn: async () =>
      (await api.get<{ items: ForumThreadItem[]; total: number; pageSize: number }>('/forum/threads', { params: { category: category ?? undefined, city: city ?? undefined, q: search || undefined, mine: mine ? '1' : undefined, page } })).data,
  });
  const notify = useMutation({
    mutationFn: async (on: boolean) => (await api.put<{ notifyReplies: boolean }>('/forum/settings', { notifyReplies: on })).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['forum-meta'] }),
  });
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1;
  const m = meta.data;
  const pick = (c: ForumCategory | null) => {
    setCategory(c);
    setCity(c === 'CITY' ? (m?.myCity ?? null) : null);
    setPage(1);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="type-page-title flex items-center gap-2 text-ink">
            <UsersRound className="size-6 text-primary" aria-hidden /> {t('community.title')}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">{t('community.subtitle')}</p>
          <p className="mt-1 max-w-2xl text-xs text-muted">{t('community.rules')}</p>
        </div>
        {m && !m.banned && (
          <button type="button" className={buttonClass({ size: 'sm' })} onClick={() => setComposing((v) => !v)}>
            <MessageSquarePlus className="size-4" aria-hidden /> {t('community.newThread')}
          </button>
        )}
      </header>

      {m?.banned && (
        <p className="rounded-xl border border-warning-border bg-warning-bg px-4 py-3 text-sm text-warning-fg" role="status">
          {m.banned.until ? t('community.banned', { date: dateTime(m.banned.until) }) : t('community.bannedForever')}
        </p>
      )}

      {composing && m && (
        <NewThreadForm
          meta={m}
          category={category}
          onDone={() => {
            setComposing(false);
            void qc.invalidateQueries({ queryKey: ['forum-threads'] });
            void qc.invalidateQueries({ queryKey: ['forum-meta'] });
          }}
        />
      )}

      <nav className="flex flex-wrap gap-2" aria-label={t('community.category')}>
        {[null, ...FORUM_CATEGORIES].map((c) => (
          <button
            key={c ?? 'all'}
            type="button"
            aria-pressed={category === c}
            onClick={() => pick(c)}
            className={clsx('rounded-full border px-3 py-1.5 text-sm font-medium', category === c ? 'border-primary bg-primary text-primary-contrast' : 'border-line bg-card text-ink hover:bg-sunken')}
          >
            {t(`community.categories.${c ?? 'all'}`)}
          </button>
        ))}
      </nav>

      {category === 'CITY' && m && m.cities.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <button type="button" className={clsx('rounded-full px-3 py-1', city === null ? 'bg-sunken font-semibold' : 'text-muted')} onClick={() => setCity(null)}>
            {t('community.allCities')}
          </button>
          {m.cities.map((c) => (
            <button key={c.city} type="button" className={clsx('rounded-full px-3 py-1', city === c.city ? 'bg-sunken font-semibold' : 'text-muted')} onClick={() => { setCity(c.city); setPage(1); }}>
              {c.city} <span className="tabular-nums">({c.threads})</span>
            </button>
          ))}
          {m.myCity && <span className="text-xs text-muted">{t('community.myCity', { city: m.myCity })}</span>}
        </div>
      )}

      <form
        className="flex flex-wrap items-center gap-2"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(q.trim());
          setPage(1);
        }}
      >
        <input className="input h-10 min-w-0 flex-1" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('community.searchPlaceholder')} aria-label={t('community.search')} maxLength={80} />
        <button type="submit" className={buttonClass({ variant: 'outline', size: 'sm' })}>
          <Search className="size-4" aria-hidden /> {t('community.search')}
        </button>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" className="size-4" checked={mine} onChange={(e) => { setMine(e.target.checked); setPage(1); }} /> {t('community.mine')}
        </label>
      </form>

      {list.isLoading ? (
        <Skeleton className="h-40 rounded-3xl" />
      ) : list.data?.items.length ? (
        <ul className="space-y-2">
          {list.data.items.map((th) => (
            <li key={th.id}>
              <Link to={`/account/community/${th.id}`} className="card block p-4 transition-colors hover:bg-sunken">
                <div className="flex flex-wrap items-center gap-2">
                  <ThreadFlags th={th} />
                  <span className="text-xs text-muted">
                    {t(`community.categories.${th.category}`)}
                    {th.city ? ` · ${th.city}` : ''}
                  </span>
                </div>
                <p className="mt-1 font-semibold text-ink">{th.title}</p>
                <p className="mt-1 line-clamp-2 text-sm text-muted">{th.excerpt}</p>
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <AuthorLabel author={th.author} />
                  <span>{t('community.replies', { count: th.replyCount })}</span>
                  <span>{dateTime(th.lastPostAt)}</span>
                </p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">{search || mine ? t('community.noResults') : t('community.empty')}</p>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            {t('community.prev')}
          </button>
          <span className="tabular-nums text-muted">
            {page} / {pages}
          </span>
          <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
            {t('community.next')}
          </button>
        </div>
      )}

      {m && (
        <div className="card p-4">
          <Switch checked={m.notifyReplies} onChange={(v) => notify.mutate(v)} disabled={notify.isPending} label={t('community.notify')} showLabel />
        </div>
      )}
    </div>
  );
};

// ─── Thread ─────────────────────────────────────────────────────────────

const ReportForm = ({ postId, onDone }: { postId: string; onDone: () => void }) => {
  const { t } = useTranslation();
  const errText = useForumError();
  const [reason, setReason] = useState('SPAM');
  const [note, setNote] = useState('');
  const send = useMutation({
    mutationFn: async () => api.post(`/forum/posts/${postId}/report`, { reason, note: note.trim() || null }),
    onSuccess: () => {
      toast.success(t('community.reportSent'));
      onDone();
    },
    onError: (err) => toast.error(errText(err)),
  });
  return (
    <form
      className="mt-3 space-y-2 rounded-xl border border-line p-3"
      onSubmit={(e) => {
        e.preventDefault();
        send.mutate();
      }}
    >
      <p className="text-sm font-semibold text-ink">{t('community.reportTitle')}</p>
      <select className="input h-10" value={reason} onChange={(e) => setReason(e.target.value)} aria-label={t('community.reportTitle')}>
        {(['SPAM', 'ABUSE', 'PRIVACY', 'WRONG', 'OTHER'] as const).map((r) => (
          <option key={r} value={r}>
            {t(`community.reasons.${r}`)}
          </option>
        ))}
      </select>
      <input className="input h-10" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('community.reportNote')} aria-label={t('community.reportNote')} maxLength={500} />
      <div className="flex gap-2">
        <button type="submit" className={buttonClass({ size: 'sm' })} disabled={send.isPending}>
          {t('community.reportSend')}
        </button>
        <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} onClick={onDone}>
          {t('community.cancel')}
        </button>
      </div>
    </form>
  );
};

const ThreadView = ({ id }: { id: string }) => {
  const { t } = useTranslation();
  const { dateTime } = useL10n();
  const qc = useQueryClient();
  const errText = useForumError();
  const [page, setPage] = useState(1);
  const [reply, setReply] = useState('');
  const [reporting, setReporting] = useState<string | null>(null);
  const key = ['forum-thread', id, page];
  const q = useQuery({ queryKey: key, queryFn: async () => (await api.get<ForumThreadPage>(`/forum/threads/${id}`, { params: { page } })).data });
  usePageTitle(q.data?.thread.title ?? t('community.title'));
  const refresh = () => void qc.invalidateQueries({ queryKey: ['forum-thread', id] });
  const send = useMutation({
    mutationFn: async () => api.post(`/forum/threads/${id}/posts`, { body: reply }),
    onSuccess: () => {
      setReply('');
      toast.success(t('community.sent'));
      refresh();
      void qc.invalidateQueries({ queryKey: ['forum-threads'] });
    },
    onError: (err) => toast.error(errText(err)),
  });
  const like = useMutation({ mutationFn: async (postId: string) => api.post(`/forum/posts/${postId}/like`), onSuccess: refresh, onError: (err) => toast.error(errText(err)) });
  const best = useMutation({ mutationFn: async (postId: string | null) => api.post(`/forum/threads/${id}/best`, { postId }), onSuccess: refresh, onError: (err) => toast.error(errText(err)) });
  const remove = useMutation({
    mutationFn: async (postId: string) => api.delete(`/forum/posts/${postId}`),
    onSuccess: () => {
      toast.success(t('community.removed'));
      refresh();
    },
    onError: (err) => toast.error(errText(err)),
  });

  if (q.isLoading) return <Skeleton className="mx-auto h-64 max-w-3xl rounded-3xl" />;
  if (!q.data) {
    return (
      <div className="mx-auto max-w-3xl space-y-3">
        <p className="text-sm text-muted">{errText(q.error)}</p>
        <Link to="/account/community" className="text-sm font-semibold text-link">
          {t('community.back')}
        </Link>
      </div>
    );
  }
  const { thread, posts, totalPosts, pageSize } = q.data;
  const pages = Math.max(1, Math.ceil(totalPosts / pageSize));

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to="/account/community" className="inline-flex items-center gap-1 text-sm font-semibold text-link">
        <ArrowLeft className="size-4" aria-hidden /> {t('community.back')}
      </Link>
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <ThreadFlags th={thread} />
          <span className="text-xs text-muted">
            {t(`community.categories.${thread.category}`)}
            {thread.city ? ` · ${thread.city}` : ''}
          </span>
        </div>
        <h1 className="type-page-title mt-1 text-ink">{thread.title}</h1>
      </header>

      <ol className="space-y-3">
        {posts.map((p) => (
          <li key={p.id} className={clsx('card p-4', p.best && 'ring-2 ring-success/50')}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <AuthorLabel author={p.author} />
              <span>{dateTime(p.createdAt)}</span>
            </div>
            {p.best && (
              <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-success-fg">
                <CheckCircle2 className="size-3.5" aria-hidden /> {t('community.best')}
              </p>
            )}
            <div className="mt-2">{p.hidden || p.body === null ? <p className="text-sm text-muted italic">{t('community.hiddenPost')}</p> : <PostBody text={p.body} />}</div>
            {!p.hidden && (
              <div className="mt-3 flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  className={buttonClass({ variant: 'ghost', size: 'sm' })}
                  onClick={() => like.mutate(p.id)}
                  disabled={p.author.me || like.isPending}
                  aria-pressed={p.likedByMe}
                  aria-label={`${t('community.like')} (${p.likeCount})`}
                >
                  <Heart className={clsx('size-4', p.likedByMe && 'fill-current text-danger')} aria-hidden /> <span className="tabular-nums">{p.likeCount}</span>
                </button>
                {thread.canMarkBest && !p.isFirst && (
                  <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} onClick={() => best.mutate(p.best ? null : p.id)} disabled={best.isPending}>
                    <CheckCircle2 className="size-4" aria-hidden /> {p.best ? t('community.unmarkBest') : t('community.markBest')}
                  </button>
                )}
                {!p.author.me && !p.author.staff && (
                  <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} onClick={() => setReporting(reporting === p.id ? null : p.id)}>
                    <Flag className="size-4" aria-hidden /> {t('community.report')}
                  </button>
                )}
                {p.author.me && (
                  <button
                    type="button"
                    className={buttonClass({ variant: 'ghost', size: 'sm' })}
                    onClick={() => {
                      if (window.confirm(t('community.removeConfirm'))) remove.mutate(p.id);
                    }}
                    disabled={remove.isPending}
                  >
                    <Trash2 className="size-4" aria-hidden /> {t('community.remove')}
                  </button>
                )}
              </div>
            )}
            {reporting === p.id && <ReportForm postId={p.id} onDone={() => setReporting(null)} />}
          </li>
        ))}
      </ol>

      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} disabled={page <= 1} onClick={() => setPage((x) => x - 1)}>
            {t('community.prev')}
          </button>
          <span className="tabular-nums text-muted">
            {page} / {pages}
          </span>
          <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} disabled={page >= pages} onClick={() => setPage((x) => x + 1)}>
            {t('community.next')}
          </button>
        </div>
      )}

      {thread.locked ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Lock className="size-4" aria-hidden /> {t('community.lockedNote')}
        </p>
      ) : (
        <form
          className="card space-y-2 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            send.mutate();
          }}
        >
          <label className="label" htmlFor="forum-reply">
            {t('community.reply')}
          </label>
          <textarea id="forum-reply" className="input min-h-28" value={reply} onChange={(e) => setReply(e.target.value)} placeholder={t('community.replyPlaceholder')} maxLength={5000} required />
          <p className="text-xs text-muted">{t('community.privacy')}</p>
          <button type="submit" className={buttonClass({ size: 'sm' })} disabled={send.isPending || reply.trim().length < 2}>
            {send.isPending ? <Spinner className="size-4" /> : <MessageSquarePlus className="size-4" aria-hidden />} {t('community.post')}
          </button>
        </form>
      )}
    </div>
  );
};

/**
 * /account/community and /account/community/:id — the closed client forum "İcma" (server routes/forum.ts). Authors are
 * shown as first name + initial; staff posts carry the "Triad Vision" badge.
 */
export default function AccountCommunity() {
  const { id } = useParams();
  return id ? <ThreadView key={id} id={id} /> : <ThreadList />;
}
