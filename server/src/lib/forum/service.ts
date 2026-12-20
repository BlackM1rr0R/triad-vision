import type { ForumPost, ForumThread, Prisma } from '@prisma/client';
import { prisma } from '../../db.js';
import { HttpError, conflict, forbidden, notFound } from '../http.js';
import { firstGermanCity, germanCityName } from '../destinationCity.js';
import { notifyUser } from '../notifications.js';
import {
  LIMITS,
  PAGE_SIZE,
  POSTS_PAGE_SIZE,
  authorView,
  cleanText,
  isBanned,
  likeTerm,
  textProblem,
  type ForumCategory,
  type ReportReason,
} from './policy.js';
import { forumText } from './texts.js';

/**
 * Client community forum "İcma" (models ForumThread / ForumPost / ForumLike / ForumReport / ForumMember).
 *
 *  - Members: CLIENT accounts only (routes/forum.ts); staff read and moderate in the admin (routes/admin/forum.ts) and may
 *    post as "Triad Vision" (asStaff, badge). Authors are shown as first name + initial only (policy.authorView).
 *  - Categories GENERAL / VISA / LIFE / CITY / JOBS; CITY threads belong to a real German city (lib/destinationCity);
 *    the member's own city group comes from the destination of the latest case (vacancy / employer city).
 *  - Writes: banned members are read-only; rate limits and the link / contact / profanity / spam filter (policy.ts).
 *  - Hidden posts / threads stay for the moderators (members see "hidden by a moderator"); delete is final.
 *  - Reply notifications to the thread author and earlier repliers (opt-out per member, ForumMember.notifyReplies).
 *  - Account erasure: lib/userDeletion → eraseForumData.
 */

const MINUTE = 60 * 1000;

export interface Viewer {
  id: string;
  staff: boolean;
}

// ─── Members ────────────────────────────────────────────────────────────

export const memberOf = (userId: string) => prisma.forumMember.findUnique({ where: { userId } });

/** The German destination city of the member's latest case (vacancy, then employer), or null. */
export const myCity = async (userId: string) => {
  const c = await prisma.case.findFirst({
    where: { clientId: userId },
    orderBy: { createdAt: 'desc' },
    select: { vacancy: { select: { city: true } }, company: { select: { city: true } } },
  });
  return c ? firstGermanCity(c.vacancy?.city?.split(',')[0], c.company?.city?.split(',')[0]) : null;
};

/** Throws when the member may not write now (ban, rate limits). Staff are not limited. */
export const assertCanWrite = async (viewer: Viewer, kind: 'thread' | 'post' | 'report', now = new Date()) => {
  if (viewer.staff) return;
  const member = await memberOf(viewer.id);
  if (isBanned(member, now)) throw new HttpError(403, 'FORUM_BANNED', undefined, { until: member!.bannedUntil?.toISOString() ?? null });
  if (kind === 'report') {
    const n = await prisma.forumReport.count({ where: { reporterId: viewer.id, createdAt: { gt: new Date(now.getTime() - 24 * 60 * MINUTE) } } });
    if (n >= LIMITS.reportsPerDay) throw new HttpError(429, 'FORUM_RATE_LIMIT');
    return;
  }
  const [lastPost, postsHour] = await Promise.all([
    prisma.forumPost.findFirst({ where: { authorId: viewer.id }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }),
    prisma.forumPost.count({ where: { authorId: viewer.id, createdAt: { gt: new Date(now.getTime() - 60 * MINUTE) } } }),
  ]);
  if (lastPost && now.getTime() - lastPost.createdAt.getTime() < LIMITS.minGapSeconds * 1000) throw new HttpError(429, 'FORUM_TOO_FAST');
  if (postsHour >= LIMITS.postsPerHour) throw new HttpError(429, 'FORUM_RATE_LIMIT');
  if (kind === 'thread') {
    const threadsDay = await prisma.forumThread.count({ where: { authorId: viewer.id, asStaff: false, createdAt: { gt: new Date(now.getTime() - 24 * 60 * MINUTE) } } });
    if (threadsDay >= LIMITS.threadsPerDay) throw new HttpError(429, 'FORUM_RATE_LIMIT');
  }
};

const checkBody = async (viewer: Viewer, raw: string, now: Date) => {
  const body = cleanText(raw);
  if (body.length < 2) throw new HttpError(400, 'FORUM_TEXT_TOO_SHORT');
  const problem = textProblem(body, { staff: viewer.staff });
  if (problem) throw new HttpError(400, `FORUM_${problem}`);
  if (!viewer.staff) {
    const dup = await prisma.forumPost.findFirst({
      where: { authorId: viewer.id, body, createdAt: { gt: new Date(now.getTime() - LIMITS.duplicateMinutes * MINUTE) } },
      select: { id: true },
    });
    if (dup) throw conflict('FORUM_DUPLICATE');
  }
  return body;
};

export const setNotifyReplies = (userId: string, on: boolean) =>
  prisma.forumMember.upsert({ where: { userId }, create: { userId, notifyReplies: on }, update: { notifyReplies: on } });

// ─── Views ──────────────────────────────────────────────────────────────

const usersById = async (ids: string[]) => {
  const unique = [...new Set(ids)].filter(Boolean);
  if (!unique.length) return new Map<string, { firstName: string; lastName: string }>();
  const rows = await prisma.user.findMany({ where: { id: { in: unique } }, select: { id: true, firstName: true, lastName: true } });
  return new Map(rows.map((u) => [u.id, { firstName: u.firstName, lastName: u.lastName }]));
};

type ThreadWithFirst = ForumThread & { posts: Pick<ForumPost, 'body'>[] };

const threadView = (t: ThreadWithFirst, users: Map<string, { firstName: string; lastName: string }>, viewer: Viewer) => ({
  id: t.id,
  category: t.category,
  city: t.city,
  title: t.title,
  excerpt: t.posts[0]?.body.slice(0, 180) ?? '',
  author: authorView(t, users, viewer.id),
  pinned: t.pinned,
  announcement: t.announcement,
  locked: t.locked,
  answered: !!t.bestPostId,
  replyCount: t.replyCount,
  lastPostAt: t.lastPostAt,
  createdAt: t.createdAt,
  ...(viewer.staff ? { hidden: !!t.hiddenAt, authorId: t.authorId } : {}),
});

export interface ThreadQuery {
  category?: ForumCategory;
  city?: string | null;
  q?: string;
  page?: number;
  /** staff: include hidden threads */
  includeHidden?: boolean;
  mine?: boolean;
}

export const listThreads = async (viewer: Viewer, query: ThreadQuery) => {
  const page = Math.max(1, Math.min(500, query.page ?? 1));
  const q = query.q ? likeTerm(query.q) : '';
  const where: Prisma.ForumThreadWhereInput = {
    ...(query.includeHidden && viewer.staff ? {} : { hiddenAt: null }),
    ...(query.category ? { category: query.category } : {}),
    ...(query.category === 'CITY' && query.city ? { city: query.city } : {}),
    ...(query.mine ? { authorId: viewer.id, asStaff: false } : {}),
    ...(q.length >= 2 ? { OR: [{ title: { contains: q } }, { posts: { some: { body: { contains: q }, hiddenAt: null } } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.forumThread.findMany({
      where,
      orderBy: [{ pinned: 'desc' }, { lastPostAt: 'desc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { posts: { where: { isFirst: true }, select: { body: true }, take: 1 } },
    }),
    prisma.forumThread.count({ where }),
  ]);
  const users = await usersById(rows.map((r) => r.authorId));
  return { items: rows.map((t) => threadView(t, users, viewer)), total, page, pageSize: PAGE_SIZE };
};

/** City groups: every city with a visible thread, plus the member's own destination city. */
export const cityGroups = async (ownCity: string | null) => {
  const rows = await prisma.forumThread.groupBy({ by: ['city'], where: { category: 'CITY', hiddenAt: null, city: { not: null } }, _count: { _all: true } });
  const list = rows.filter((r) => r.city).map((r) => ({ city: r.city!, threads: r._count._all }));
  if (ownCity && !list.some((r) => r.city === ownCity)) list.push({ city: ownCity, threads: 0 });
  return list.sort((a, b) => (a.city === ownCity ? -1 : b.city === ownCity ? 1 : b.threads - a.threads || a.city.localeCompare(b.city, 'de')));
};

const loadThread = async (id: string, viewer: Viewer) => {
  const t = await prisma.forumThread.findUnique({ where: { id } });
  if (!t || (t.hiddenAt && !viewer.staff)) throw notFound('FORUM_THREAD_NOT_FOUND');
  return t;
};

export const getThread = async (id: string, viewer: Viewer, page = 1) => {
  const t = await loadThread(id, viewer);
  const p = Math.max(1, Math.min(200, page));
  const [posts, totalPosts] = await Promise.all([
    prisma.forumPost.findMany({
      where: { threadId: t.id },
      orderBy: { createdAt: 'asc' },
      skip: (p - 1) * POSTS_PAGE_SIZE,
      take: POSTS_PAGE_SIZE,
      include: { likes: { where: { userId: viewer.id }, select: { id: true } } },
    }),
    prisma.forumPost.count({ where: { threadId: t.id } }),
  ]);
  const users = await usersById([t.authorId, ...posts.map((x) => x.authorId)]);
  const first = await prisma.forumPost.findFirst({ where: { threadId: t.id, isFirst: true }, select: { body: true } });
  return {
    thread: { ...threadView({ ...t, posts: first ? [first] : [] }, users, viewer), bestPostId: t.bestPostId, canMarkBest: viewer.staff || (t.authorId === viewer.id && !t.asStaff) },
    posts: posts.map((x) => {
      const hidden = !!x.hiddenAt;
      return {
        id: x.id,
        isFirst: x.isFirst,
        author: authorView(x, users, viewer.id),
        // Members never see the text of a hidden post (staff do, to review it).
        body: hidden && !viewer.staff ? null : x.body,
        hidden,
        ...(viewer.staff ? { hiddenReason: x.hiddenReason, authorId: x.authorId } : {}),
        likeCount: x.likeCount,
        likedByMe: x.likes.length > 0,
        best: t.bestPostId === x.id,
        createdAt: x.createdAt,
      };
    }),
    totalPosts,
    page: p,
    pageSize: POSTS_PAGE_SIZE,
  };
};

// ─── Writing ────────────────────────────────────────────────────────────

export interface NewThread {
  category: ForumCategory;
  city?: string | null;
  title: string;
  body: string;
}

export const createThread = async (viewer: Viewer, input: NewThread, opts: { pinned?: boolean; announcement?: boolean } = {}, now = new Date()) => {
  await assertCanWrite(viewer, 'thread', now);
  const title = cleanText(input.title).replace(/\n+/g, ' ');
  if (title.length < 5) throw new HttpError(400, 'FORUM_TITLE_TOO_SHORT');
  const titleProblem = textProblem(title, { staff: viewer.staff });
  if (titleProblem) throw new HttpError(400, `FORUM_${titleProblem}`);
  const body = await checkBody(viewer, input.body, now);
  let city: string | null = null;
  if (input.category === 'CITY') {
    city = germanCityName(input.city ?? '') ?? (viewer.staff ? null : await myCity(viewer.id));
    if (!city) throw new HttpError(400, 'FORUM_CITY_REQUIRED');
  }
  const thread = await prisma.forumThread.create({
    data: {
      category: input.category,
      city,
      title,
      authorId: viewer.id,
      asStaff: viewer.staff,
      pinned: viewer.staff && !!opts.pinned,
      announcement: viewer.staff && !!opts.announcement,
      lastPostAt: now,
      posts: { create: { authorId: viewer.id, asStaff: viewer.staff, isFirst: true, body, createdAt: now } },
    },
  });
  return thread;
};

const notifyReply = async (thread: ForumThread, replierId: string) => {
  const earlier = await prisma.forumPost.findMany({
    where: { threadId: thread.id, asStaff: false, hiddenAt: null, authorId: { not: replierId } },
    distinct: ['authorId'],
    select: { authorId: true },
    take: 50,
  });
  const ids = [...new Set([...(thread.asStaff || thread.authorId === replierId ? [] : [thread.authorId]), ...earlier.map((e) => e.authorId)])].filter((id) => id !== replierId);
  if (!ids.length) return;
  const [optedOut, users] = await Promise.all([
    prisma.forumMember.findMany({ where: { userId: { in: ids }, notifyReplies: false }, select: { userId: true } }),
    prisma.user.findMany({ where: { id: { in: ids }, role: 'CLIENT', isActive: true }, select: { id: true, locale: true } }),
  ]);
  const off = new Set(optedOut.map((m) => m.userId));
  for (const u of users) {
    if (off.has(u.id)) continue;
    const tx = forumText(u.locale);
    await notifyUser(u.id, { type: 'FORUM_REPLY', title: tx.replyTitle, body: tx.replyBody(thread.title), link: `/account/community/${thread.id}`, ctaLabel: tx.cta, push: true });
  }
};

export const reply = async (viewer: Viewer, threadId: string, raw: string, now = new Date()) => {
  const thread = await loadThread(threadId, viewer);
  if (thread.locked && !viewer.staff) throw conflict('FORUM_THREAD_LOCKED');
  await assertCanWrite(viewer, 'post', now);
  const body = await checkBody(viewer, raw, now);
  const post = await prisma.$transaction(async (tx) => {
    const p = await tx.forumPost.create({ data: { threadId: thread.id, authorId: viewer.id, asStaff: viewer.staff, body, createdAt: now } });
    await tx.forumThread.update({ where: { id: thread.id }, data: { replyCount: { increment: 1 }, lastPostAt: now } });
    return p;
  });
  void notifyReply(thread, viewer.id).catch((err) => console.error('[forum] reply notification failed', err));
  return post;
};

/** A member removes their own post (kept hidden for the moderators; the opening post hides the whole thread). */
export const removeOwnPost = async (viewer: Viewer, postId: string, now = new Date()) => {
  const post = await prisma.forumPost.findUnique({ where: { id: postId }, include: { thread: true } });
  if (!post || post.authorId !== viewer.id || post.asStaff || post.hiddenAt) throw notFound('FORUM_POST_NOT_FOUND');
  if (post.thread.hiddenAt) throw notFound('FORUM_POST_NOT_FOUND');
  if (post.isFirst) {
    await prisma.forumThread.update({ where: { id: post.threadId }, data: { hiddenAt: now, hiddenById: viewer.id } });
  } else {
    await hidePostRow(post.id, post.threadId, viewer.id, 'AUTHOR', now);
  }
};

const hidePostRow = async (postId: string, threadId: string, byId: string, reason: string | null, now: Date) =>
  prisma.$transaction(async (tx) => {
    const { count } = await tx.forumPost.updateMany({ where: { id: postId, hiddenAt: null }, data: { hiddenAt: now, hiddenById: byId, hiddenReason: reason?.slice(0, 200) ?? null } });
    if (count) {
      await tx.forumThread.updateMany({ where: { id: threadId, replyCount: { gt: 0 } }, data: { replyCount: { decrement: 1 } } });
      await tx.forumThread.updateMany({ where: { id: threadId, bestPostId: postId }, data: { bestPostId: null } });
    }
  });

export const toggleLike = async (viewer: Viewer, postId: string) => {
  const post = await prisma.forumPost.findUnique({ where: { id: postId }, include: { thread: { select: { hiddenAt: true } } } });
  if (!post || post.hiddenAt || post.thread.hiddenAt) throw notFound('FORUM_POST_NOT_FOUND');
  if (post.authorId === viewer.id) throw conflict('FORUM_OWN_POST');
  const existing = await prisma.forumLike.findUnique({ where: { postId_userId: { postId, userId: viewer.id } } });
  if (existing) {
    await prisma.$transaction([prisma.forumLike.delete({ where: { id: existing.id } }), prisma.forumPost.update({ where: { id: postId }, data: { likeCount: { decrement: 1 } } })]);
    return { liked: false, likeCount: Math.max(0, post.likeCount - 1) };
  }
  try {
    await prisma.$transaction([prisma.forumLike.create({ data: { postId, userId: viewer.id } }), prisma.forumPost.update({ where: { id: postId }, data: { likeCount: { increment: 1 } } })]);
  } catch {
    // parallel double click: the unique index kept one like
  }
  return { liked: true, likeCount: post.likeCount + 1 };
};

/** The thread author (or staff) marks the best answer; null clears it. */
export const markBest = async (viewer: Viewer, threadId: string, postId: string | null) => {
  const thread = await loadThread(threadId, viewer);
  if (!viewer.staff && (thread.authorId !== viewer.id || thread.asStaff)) throw forbidden('FORUM_NOT_THREAD_AUTHOR');
  if (postId) {
    const post = await prisma.forumPost.findUnique({ where: { id: postId } });
    if (!post || post.threadId !== thread.id || post.isFirst || post.hiddenAt) throw notFound('FORUM_POST_NOT_FOUND');
    await prisma.forumThread.update({ where: { id: thread.id }, data: { bestPostId: post.id } });
    if (!post.asStaff && post.authorId !== viewer.id && thread.bestPostId !== post.id) {
      const u = await prisma.user.findUnique({ where: { id: post.authorId }, select: { locale: true, role: true } });
      if (u?.role === 'CLIENT') {
        const tx = forumText(u.locale);
        void notifyUser(post.authorId, { type: 'FORUM_BEST_ANSWER', title: tx.bestTitle, body: tx.bestBody(thread.title), link: `/account/community/${thread.id}`, ctaLabel: tx.cta, email: false }).catch(() => undefined);
      }
    }
  } else {
    await prisma.forumThread.update({ where: { id: thread.id }, data: { bestPostId: null } });
  }
};

export const reportPost = async (viewer: Viewer, postId: string, reason: ReportReason, note?: string | null, now = new Date()) => {
  await assertCanWrite(viewer, 'report', now);
  const post = await prisma.forumPost.findUnique({ where: { id: postId }, include: { thread: { select: { hiddenAt: true } } } });
  if (!post || post.thread.hiddenAt) throw notFound('FORUM_POST_NOT_FOUND');
  if (post.authorId === viewer.id) throw conflict('FORUM_OWN_POST');
  const clean = note ? cleanText(note).slice(0, 500) : null;
  await prisma.forumReport.upsert({
    where: { postId_reporterId: { postId, reporterId: viewer.id } },
    create: { postId, reporterId: viewer.id, reason, note: clean },
    update: { reason, note: clean, status: 'OPEN', resolvedAt: null, resolvedById: null },
  });
};

// ─── Moderation (staff) ─────────────────────────────────────────────────

export const moderatePost = async (staffId: string, postId: string, action: 'hide' | 'unhide' | 'delete', reason?: string | null, now = new Date()) => {
  const post = await prisma.forumPost.findUnique({ where: { id: postId } });
  if (!post) throw notFound('FORUM_POST_NOT_FOUND');
  if (post.isFirst && action !== 'unhide') throw conflict('FORUM_USE_THREAD_ACTION');
  if (action === 'hide') await hidePostRow(post.id, post.threadId, staffId, reason ?? null, now);
  if (action === 'unhide' && post.hiddenAt) {
    await prisma.$transaction([
      prisma.forumPost.update({ where: { id: post.id }, data: { hiddenAt: null, hiddenById: null, hiddenReason: null } }),
      ...(post.isFirst ? [] : [prisma.forumThread.update({ where: { id: post.threadId }, data: { replyCount: { increment: 1 } } })]),
    ]);
  }
  if (action === 'delete') {
    await prisma.$transaction(async (tx) => {
      await tx.forumPost.delete({ where: { id: post.id } });
      if (!post.hiddenAt) await tx.forumThread.updateMany({ where: { id: post.threadId, replyCount: { gt: 0 } }, data: { replyCount: { decrement: 1 } } });
      await tx.forumThread.updateMany({ where: { id: post.threadId, bestPostId: post.id }, data: { bestPostId: null } });
    });
  }
  // Open reports of the post are settled by the moderator's action.
  if (action !== 'unhide' && action !== 'delete') await prisma.forumReport.updateMany({ where: { postId: post.id, status: 'OPEN' }, data: { status: 'RESOLVED', resolvedById: staffId, resolvedAt: now } });
  return post;
};

export const THREAD_ACTIONS = ['hide', 'unhide', 'lock', 'unlock', 'pin', 'unpin', 'announce', 'unannounce', 'delete'] as const;
export type ThreadAction = (typeof THREAD_ACTIONS)[number];

export const moderateThread = async (staffId: string, threadId: string, action: ThreadAction, now = new Date()) => {
  const t = await prisma.forumThread.findUnique({ where: { id: threadId } });
  if (!t) throw notFound('FORUM_THREAD_NOT_FOUND');
  if (action === 'delete') {
    await prisma.forumThread.delete({ where: { id: t.id } });
    return t;
  }
  const data: Prisma.ForumThreadUpdateInput = {
    hide: { hiddenAt: now, hiddenById: staffId },
    unhide: { hiddenAt: null, hiddenById: null },
    lock: { locked: true },
    unlock: { locked: false },
    pin: { pinned: true },
    unpin: { pinned: false },
    announce: { announcement: true, pinned: true },
    unannounce: { announcement: false },
  }[action];
  await prisma.forumThread.update({ where: { id: t.id }, data });
  if (action === 'hide') {
    const firstPosts = await prisma.forumPost.findMany({ where: { threadId: t.id }, select: { id: true } });
    await prisma.forumReport.updateMany({ where: { postId: { in: firstPosts.map((p) => p.id) }, status: 'OPEN' }, data: { status: 'RESOLVED', resolvedById: staffId, resolvedAt: now } });
  }
  return t;
};

export const banMember = async (staffId: string, userId: string, input: { days?: number | null; reason?: string | null }, now = new Date()) => {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!u || u.role !== 'CLIENT') throw notFound('FORUM_MEMBER_NOT_FOUND');
  const until = input.days ? new Date(now.getTime() + input.days * 24 * 60 * MINUTE) : null;
  const data = { bannedAt: now, bannedUntil: until, banReason: input.reason?.slice(0, 300) ?? null, bannedById: staffId };
  return prisma.forumMember.upsert({ where: { userId }, create: { userId, ...data }, update: data });
};

export const unbanMember = (userId: string) =>
  prisma.forumMember.updateMany({ where: { userId }, data: { bannedAt: null, bannedUntil: null, banReason: null, bannedById: null } });

export const listBans = async (now = new Date()) => {
  const rows = await prisma.forumMember.findMany({ where: { bannedAt: { not: null }, OR: [{ bannedUntil: null }, { bannedUntil: { gt: now } }] }, orderBy: { bannedAt: 'desc' }, take: 200 });
  const users = await usersById(rows.map((r) => r.userId));
  return rows.map((r) => ({ userId: r.userId, name: authorView({ authorId: r.userId, asStaff: false }, users, null).name, bannedAt: r.bannedAt, bannedUntil: r.bannedUntil, reason: r.banReason }));
};

export const listReports = async (status: 'OPEN' | 'RESOLVED' | 'DISMISSED' = 'OPEN', page = 1) => {
  const where = { status };
  const [rows, total] = await Promise.all([
    prisma.forumReport.findMany({
      where,
      orderBy: { createdAt: status === 'OPEN' ? 'asc' : 'desc' },
      skip: (Math.max(1, page) - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { post: { include: { thread: { select: { id: true, title: true, hiddenAt: true, locked: true } } } } },
    }),
    prisma.forumReport.count({ where }),
  ]);
  const users = await usersById(rows.flatMap((r) => [r.reporterId, r.post.authorId]));
  return {
    items: rows.map((r) => ({
      id: r.id,
      reason: r.reason,
      note: r.note,
      status: r.status,
      createdAt: r.createdAt,
      reporter: authorView({ authorId: r.reporterId, asStaff: false }, users, null).name,
      post: {
        id: r.post.id,
        body: r.post.body,
        isFirst: r.post.isFirst,
        hidden: !!r.post.hiddenAt,
        authorId: r.post.authorId,
        author: authorView(r.post, users, null),
        createdAt: r.post.createdAt,
      },
      thread: { id: r.post.thread.id, title: r.post.thread.title, hidden: !!r.post.thread.hiddenAt, locked: r.post.thread.locked },
    })),
    total,
  };
};

export const resolveReport = async (staffId: string, reportId: string, status: 'RESOLVED' | 'DISMISSED', now = new Date()) => {
  const r = await prisma.forumReport.findUnique({ where: { id: reportId } });
  if (!r) throw notFound('FORUM_REPORT_NOT_FOUND');
  return prisma.forumReport.update({ where: { id: r.id }, data: { status, resolvedById: staffId, resolvedAt: now } });
};

export const moderationStats = async () => {
  const [openReports, threads, posts, bans] = await Promise.all([
    prisma.forumReport.count({ where: { status: 'OPEN' } }),
    prisma.forumThread.count({ where: { hiddenAt: null } }),
    prisma.forumPost.count({ where: { hiddenAt: null } }),
    prisma.forumMember.count({ where: { bannedAt: { not: null }, OR: [{ bannedUntil: null }, { bannedUntil: { gt: new Date() } }] } }),
  ]);
  return { openReports, threads, posts, bans };
};

// ─── Account erasure ────────────────────────────────────────────────────

/** Deletes the member's threads (with their replies), posts, likes, reports and settings; counters of other threads follow. */
export const eraseForumData = async (userId: string, tx: Prisma.TransactionClient) => {
  await tx.forumThread.deleteMany({ where: { authorId: userId, asStaff: false } });
  const posts = await tx.forumPost.findMany({ where: { authorId: userId, asStaff: false }, select: { id: true, threadId: true, hiddenAt: true } });
  if (posts.length) {
    await tx.forumPost.deleteMany({ where: { id: { in: posts.map((p) => p.id) } } });
    for (const threadId of new Set(posts.map((p) => p.threadId))) {
      const replyCount = await tx.forumPost.count({ where: { threadId, isFirst: false, hiddenAt: null } });
      await tx.forumThread.updateMany({ where: { id: threadId }, data: { replyCount } });
      await tx.forumThread.updateMany({ where: { id: threadId, bestPostId: { in: posts.map((p) => p.id) } }, data: { bestPostId: null } });
    }
  }
  const likes = await tx.forumLike.findMany({ where: { userId }, select: { id: true, postId: true } });
  if (likes.length) {
    await tx.forumLike.deleteMany({ where: { userId } });
    for (const l of likes) await tx.forumPost.updateMany({ where: { id: l.postId, likeCount: { gt: 0 } }, data: { likeCount: { decrement: 1 } } });
  }
  await tx.forumReport.deleteMany({ where: { reporterId: userId } });
  await tx.forumMember.deleteMany({ where: { userId } });
};

/** DSGVO Art. 15 export: the member's own threads, posts (with hidden state), likes count, reports and settings. */
export const exportForumData = async (userId: string) => {
  const [posts, reports, member, likes] = await Promise.all([
    prisma.forumPost.findMany({ where: { authorId: userId, asStaff: false }, orderBy: { createdAt: 'asc' }, include: { thread: { select: { id: true, title: true, category: true, city: true } } } }),
    prisma.forumReport.findMany({ where: { reporterId: userId }, select: { postId: true, reason: true, note: true, status: true, createdAt: true } }),
    memberOf(userId),
    prisma.forumLike.count({ where: { userId } }),
  ]);
  return {
    posts: posts.map((p) => ({ thread: p.thread, openingPost: p.isFirst, body: p.body, createdAt: p.createdAt, hiddenByModerator: !!p.hiddenAt && p.hiddenById !== userId, likes: p.likeCount })),
    likesGiven: likes,
    reports,
    settings: member ? { notifyReplies: member.notifyReplies, bannedUntil: member.bannedAt ? (member.bannedUntil ?? 'permanent') : null } : null,
  };
};
