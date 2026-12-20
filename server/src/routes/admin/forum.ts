import { Router, type Request } from 'express';
import { z } from 'zod';
import { hasMinRole, requireMinRole } from '../../middleware/auth.js';
import { audit } from '../../lib/audit.js';
import { forbidden, parse } from '../../lib/http.js';
import { BODY_MAX, CATEGORIES, TITLE_MAX } from '../../lib/forum/policy.js';
import {
  THREAD_ACTIONS,
  banMember,
  cityGroups,
  createThread,
  getThread,
  listBans,
  listReports,
  listThreads,
  markBest,
  moderatePost,
  moderateThread,
  moderationStats,
  reply,
  resolveReport,
  unbanMember,
  type Viewer,
} from '../../lib/forum/service.js';

/**
 * "İcma moderasiyası" — staff side of the client forum (lib/forum), mounted at /api/admin/forum (area: communications).
 * Staff read every thread (hidden ones too), post as "Triad Vision" (badge), and moderate. Deleting threads and bans
 * are ADMIN+; every moderation action is audited.
 *
 *   GET    /stats                          open reports, threads, posts, active bans
 *   GET    /threads?category&city&q&page&hidden=1
 *   POST   /threads                        { category, city?, title, body, pinned?, announcement? }   as Triad Vision
 *   GET    /threads/:id?page
 *   POST   /threads/:id/posts              { body }                  reply as Triad Vision
 *   POST   /threads/:id/best               { postId | null }
 *   POST   /threads/:id/moderate           { action: hide|unhide|lock|unlock|pin|unpin|announce|unannounce|delete }
 *   POST   /posts/:id/moderate             { action: hide|unhide|delete, reason? }
 *   GET    /reports?status=OPEN|RESOLVED|DISMISSED&page
 *   POST   /reports/:id                    { status: RESOLVED|DISMISSED }
 *   GET    /bans
 *   POST   /bans                           { userId, days?, reason? }   (ADMIN+)
 *   DELETE /bans/:userId                   (ADMIN+)
 */
export const adminForumRouter = Router();

const staff = (req: Request): Viewer => ({ id: req.user!.id, staff: true });
const id = z.string().min(1).max(64);

adminForumRouter.get('/stats', async (_req, res) => {
  res.json(await moderationStats());
});

adminForumRouter.get('/threads', async (req, res) => {
  const q = parse(
    z.object({
      category: z.enum(CATEGORIES).optional().catch(undefined),
      city: z.string().max(80).optional(),
      q: z.string().max(200).optional(),
      page: z.coerce.number().int().min(1).max(500).optional().catch(1),
      hidden: z.enum(['1', 'true']).optional(),
    }),
    req.query,
  );
  const [list, cities] = await Promise.all([listThreads(staff(req), { ...q, includeHidden: !!q.hidden }), cityGroups(null)]);
  res.json({ ...list, cities, categories: CATEGORIES });
});

adminForumRouter.post('/threads', async (req, res) => {
  const body = parse(
    z.object({
      category: z.enum(CATEGORIES),
      city: z.string().max(80).nullable().optional(),
      title: z.string().min(1).max(TITLE_MAX),
      body: z.string().min(1).max(BODY_MAX),
      pinned: z.boolean().optional(),
      announcement: z.boolean().optional(),
    }),
    req.body ?? {},
  );
  const t = await createThread(staff(req), body, { pinned: body.pinned || body.announcement, announcement: body.announcement });
  await audit(req, 'FORUM_THREAD_CREATED', `forumThread:${t.id}`, { announcement: !!body.announcement, pinned: !!body.pinned });
  res.status(201).json({ id: t.id });
});

adminForumRouter.get('/threads/:id', async (req, res) => {
  const page = parse(z.coerce.number().int().min(1).max(200).optional().catch(1), req.query.page);
  res.json(await getThread(parse(id, req.params.id), staff(req), page ?? 1));
});

adminForumRouter.post('/threads/:id/posts', async (req, res) => {
  const body = parse(z.object({ body: z.string().min(1).max(BODY_MAX) }), req.body ?? {});
  const p = await reply(staff(req), parse(id, req.params.id), body.body);
  res.status(201).json({ id: p.id });
});

adminForumRouter.post('/threads/:id/best', async (req, res) => {
  const body = parse(z.object({ postId: id.nullable() }), req.body ?? {});
  await markBest(staff(req), parse(id, req.params.id), body.postId);
  res.json({ ok: true });
});

adminForumRouter.post('/threads/:id/moderate', async (req, res) => {
  const body = parse(z.object({ action: z.enum(THREAD_ACTIONS) }), req.body ?? {});
  if (body.action === 'delete' && !hasMinRole(req.user!.role, 'ADMIN')) throw forbidden('ADMIN_ONLY');
  const t = await moderateThread(req.user!.id, parse(id, req.params.id), body.action);
  await audit(req, `FORUM_THREAD_${body.action.toUpperCase()}`, `forumThread:${t.id}`, { title: t.title });
  res.json({ ok: true });
});

adminForumRouter.post('/posts/:id/moderate', async (req, res) => {
  const body = parse(z.object({ action: z.enum(['hide', 'unhide', 'delete']), reason: z.string().max(200).nullable().optional() }), req.body ?? {});
  const p = await moderatePost(req.user!.id, parse(id, req.params.id), body.action, body.reason);
  await audit(req, `FORUM_POST_${body.action.toUpperCase()}`, `forumPost:${p.id}`, { threadId: p.threadId, reason: body.reason ?? null });
  res.json({ ok: true });
});

adminForumRouter.get('/reports', async (req, res) => {
  const q = parse(z.object({ status: z.enum(['OPEN', 'RESOLVED', 'DISMISSED']).optional().catch('OPEN'), page: z.coerce.number().int().min(1).max(500).optional().catch(1) }), req.query);
  res.json(await listReports(q.status ?? 'OPEN', q.page ?? 1));
});

adminForumRouter.post('/reports/:id', async (req, res) => {
  const body = parse(z.object({ status: z.enum(['RESOLVED', 'DISMISSED']) }), req.body ?? {});
  const r = await resolveReport(req.user!.id, parse(id, req.params.id), body.status);
  await audit(req, 'FORUM_REPORT_RESOLVED', `forumReport:${r.id}`, { status: body.status });
  res.json({ ok: true });
});

adminForumRouter.get('/bans', async (_req, res) => {
  res.json({ items: await listBans() });
});

adminForumRouter.post('/bans', requireMinRole('ADMIN'), async (req, res) => {
  const body = parse(z.object({ userId: id, days: z.number().int().min(1).max(3650).nullable().optional(), reason: z.string().max(300).nullable().optional() }), req.body ?? {});
  const m = await banMember(req.user!.id, body.userId, body);
  await audit(req, 'FORUM_MEMBER_BANNED', `user:${body.userId}`, { until: m.bannedUntil?.toISOString() ?? null, reason: body.reason ?? null });
  res.status(201).json({ ok: true });
});

adminForumRouter.delete('/bans/:userId', requireMinRole('ADMIN'), async (req, res) => {
  const userId = parse(id, req.params.userId);
  await unbanMember(userId);
  await audit(req, 'FORUM_MEMBER_UNBANNED', `user:${userId}`);
  res.json({ ok: true });
});
