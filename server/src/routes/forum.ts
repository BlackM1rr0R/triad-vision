import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { forbidden, limiter, parse } from '../lib/http.js';
import { BODY_MAX, CATEGORIES, LIMITS, REPORT_REASONS, TITLE_MAX, isBanned } from '../lib/forum/policy.js';
import {
  cityGroups,
  createThread,
  getThread,
  listThreads,
  markBest,
  memberOf,
  myCity,
  removeOwnPost,
  reply,
  reportPost,
  setNotifyReplies,
  toggleLike,
  type Viewer,
} from '../lib/forum/service.js';

/**
 * Client community forum "İcma" — mounted at /api/forum, CLIENT accounts only (design: lib/forum/service.ts).
 * Staff use /api/admin/forum (moderation, posting as "Triad Vision").
 *
 *   GET    /meta                         categories, city groups (own destination city first), own settings, ban state
 *   GET    /threads?category&city&q&page&mine
 *   POST   /threads                      { category, city?, title, body }
 *   GET    /threads/:id?page
 *   POST   /threads/:id/posts            { body }
 *   POST   /threads/:id/best             { postId | null }   (thread author)
 *   POST   /posts/:id/like               toggle
 *   POST   /posts/:id/report             { reason, note? }
 *   DELETE /posts/:id                    own post (kept hidden for the moderators)
 *   PUT    /settings                     { notifyReplies }
 */
export const forumRouter = Router();

const requireClient: RequestHandler = (req, _res, next) => {
  if (req.user?.role !== 'CLIENT') return next(forbidden('FORUM_CLIENTS_ONLY'));
  next();
};

/** Per account: generous for reading, the write limits themselves live in lib/forum (database counts). */
const readLimiter = limiter({ windowMs: 60 * 1000, limit: 120, keyGenerator: (req) => `u:${req.user?.id ?? req.ip}`, skip: () => config.isTest });
const writeLimiter = limiter({ windowMs: 60 * 1000, limit: 20, keyGenerator: (req) => `u:${req.user?.id ?? req.ip}`, skip: () => config.isTest });

forumRouter.use(requireAuth, requireClient);

const viewer = (req: Request): Viewer => ({ id: req.user!.id, staff: false });
const id = z.string().min(1).max(64);

forumRouter.get('/meta', readLimiter, async (req, res) => {
  const [member, own] = await Promise.all([memberOf(req.user!.id), myCity(req.user!.id)]);
  res.json({
    categories: CATEGORIES,
    cities: await cityGroups(own),
    myCity: own,
    notifyReplies: member?.notifyReplies ?? true,
    banned: isBanned(member) ? { until: member!.bannedUntil, reason: member!.banReason } : null,
    limits: { titleMax: TITLE_MAX, bodyMax: BODY_MAX, threadsPerDay: LIMITS.threadsPerDay },
  });
});

const listQuery = z.object({
  category: z.enum(CATEGORIES).optional().catch(undefined),
  city: z.string().max(80).optional(),
  q: z.string().max(200).optional(),
  page: z.coerce.number().int().min(1).max(500).optional().catch(1),
  mine: z
    .enum(['1', 'true'])
    .optional()
    .transform((v) => !!v),
});

forumRouter.get('/threads', readLimiter, async (req, res) => {
  const q = parse(listQuery, req.query);
  res.json(await listThreads(viewer(req), q));
});

forumRouter.post('/threads', writeLimiter, async (req, res) => {
  const body = parse(
    z.object({ category: z.enum(CATEGORIES), city: z.string().max(80).nullable().optional(), title: z.string().min(1).max(TITLE_MAX), body: z.string().min(1).max(BODY_MAX) }),
    req.body ?? {},
  );
  const t = await createThread(viewer(req), body);
  res.status(201).json({ id: t.id });
});

forumRouter.get('/threads/:id', readLimiter, async (req, res) => {
  const page = parse(z.coerce.number().int().min(1).max(200).optional().catch(1), req.query.page);
  res.json(await getThread(parse(id, req.params.id), viewer(req), page ?? 1));
});

forumRouter.post('/threads/:id/posts', writeLimiter, async (req, res) => {
  const body = parse(z.object({ body: z.string().min(1).max(BODY_MAX) }), req.body ?? {});
  const p = await reply(viewer(req), parse(id, req.params.id), body.body);
  res.status(201).json({ id: p.id });
});

forumRouter.post('/threads/:id/best', writeLimiter, async (req, res) => {
  const body = parse(z.object({ postId: id.nullable() }), req.body ?? {});
  await markBest(viewer(req), parse(id, req.params.id), body.postId);
  res.json({ ok: true });
});

forumRouter.post('/posts/:id/like', writeLimiter, async (req, res) => {
  res.json(await toggleLike(viewer(req), parse(id, req.params.id)));
});

forumRouter.post('/posts/:id/report', writeLimiter, async (req, res) => {
  const body = parse(z.object({ reason: z.enum(REPORT_REASONS), note: z.string().max(500).nullable().optional() }), req.body ?? {});
  await reportPost(viewer(req), parse(id, req.params.id), body.reason, body.note);
  res.status(201).json({ ok: true });
});

forumRouter.delete('/posts/:id', writeLimiter, async (req, res) => {
  await removeOwnPost(viewer(req), parse(id, req.params.id));
  res.json({ ok: true });
});

forumRouter.put('/settings', writeLimiter, async (req, res) => {
  const body = parse(z.object({ notifyReplies: z.boolean() }), req.body ?? {});
  const m = await setNotifyReplies(req.user!.id, body.notifyReplies);
  res.json({ notifyReplies: m.notifyReplies });
});
