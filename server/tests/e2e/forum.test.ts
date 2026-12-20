import { describe, expect, it } from 'vitest';
import { anon, asAdmin, asClient, asStaff, sessionAgent } from '../helpers/api';
import { createUser } from '../helpers/factories';
import { prisma } from '../helpers/db';

/**
 * Client community forum "İcma" (routes/forum.ts, routes/admin/forum.ts, lib/forum): CLIENT-only access, author privacy
 * (first name + initial, never e-mail / phone / passport / full name), threads, replies, likes, best answer, search, reports,
 * the filters and staff moderation (hide / lock / pin / announce as "Triad Vision", ban, reports queue).
 */

const newThread = { category: 'GENERAL', title: 'Viza üçün nə qədər gözlədiniz?', body: 'Salam, mən mart ayında müraciət etdim. Siz nə qədər gözlədiniz?' };

describe('forum access', () => {
  it('is for signed-in clients only', async () => {
    await anon().get('/api/forum/threads').expect(401);
    const employer = await createUser({ role: 'COMPANY' });
    await sessionAgent(employer.token).get('/api/forum/threads').expect(403);
    const partner = await createUser({ role: 'AGENT' });
    await sessionAgent(partner.token).get('/api/forum/meta').expect(403);
    const staff = await asStaff();
    await staff.agent.get('/api/forum/threads').expect(403); // staff use /api/admin/forum
    const client = await asClient();
    const meta = await client.agent.get('/api/forum/meta').expect(200);
    expect(meta.body).toMatchObject({ categories: ['GENERAL', 'VISA', 'LIFE', 'CITY', 'JOBS'], notifyReplies: true, banned: null });
    // the admin side is staff-only
    await client.agent.get('/api/admin/forum/threads').expect(403);
  });
});

describe('forum threads and privacy', () => {
  it('shows authors as first name + initial and never leaks contact or passport data', async () => {
    const author = await asClient({ firstName: 'Aysel', lastName: 'Quliyeva', phone: '+994501112233' });
    await prisma.user.update({ where: { id: author.user.id }, data: { passportNumber: 'C7654321' } });
    const reader = await asClient({ firstName: 'Rauf', lastName: 'Həsənov' });

    const created = await author.agent.post('/api/forum/threads').send(newThread).expect(201);
    const list = await reader.agent.get('/api/forum/threads').expect(200);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0]).toMatchObject({ title: newThread.title, author: { name: 'Aysel Q.', staff: false, me: false }, replyCount: 0 });
    const page = await reader.agent.get(`/api/forum/threads/${created.body.id}`).expect(200);
    const raw = JSON.stringify([list.body, page.body]);
    for (const secret of ['Quliyeva', author.user.email, '994501112233', 'C7654321', author.user.id]) expect(raw).not.toContain(secret);
    expect(page.body.posts[0]).toMatchObject({ isFirst: true, author: { name: 'Aysel Q.' } });
    expect(page.body.posts[0]).not.toHaveProperty('authorId');

    // reply → counts, search, like (not own), best answer by the thread author only
    const r = await reader.agent.post(`/api/forum/threads/${created.body.id}/posts`).send({ body: 'Mən 6 həftə gözlədim, səbirli olun.' }).expect(201);
    expect((await reader.agent.get('/api/forum/threads?q=həftə').expect(200)).body.items).toHaveLength(1);
    expect((await reader.agent.get('/api/forum/threads?q=yoxdur-belə-söz').expect(200)).body.items).toHaveLength(0);
    await reader.agent.post(`/api/forum/posts/${r.body.id}/like`).expect(409); // own post
    expect((await author.agent.post(`/api/forum/posts/${r.body.id}/like`).expect(200)).body).toEqual({ liked: true, likeCount: 1 });
    await reader.agent.post(`/api/forum/threads/${created.body.id}/best`).send({ postId: r.body.id }).expect(403);
    await author.agent.post(`/api/forum/threads/${created.body.id}/best`).send({ postId: r.body.id }).expect(200);
    const after = await reader.agent.get(`/api/forum/threads/${created.body.id}`).expect(200);
    expect(after.body.thread).toMatchObject({ replyCount: 1, answered: true, bestPostId: r.body.id });
    expect(after.body.posts[1]).toMatchObject({ best: true, likeCount: 1, author: { name: 'Rauf H.', me: true } });

    // the thread author got a reply notification (opt-out works)
    // (sent in the background after the reply was saved)
    for (let i = 0; i < 50 && !(await prisma.notification.count({ where: { userId: author.user.id, type: 'FORUM_REPLY' } })); i++) await new Promise((r) => setTimeout(r, 20));
    expect(await prisma.notification.count({ where: { userId: author.user.id, type: 'FORUM_REPLY' } })).toBe(1);
    await author.agent.put('/api/forum/settings').send({ notifyReplies: false }).expect(200);
  });

  it('filters links, contact details and profanity; city groups need a German city', async () => {
    const c = await asClient();
    const bad = await c.agent.post('/api/forum/threads').send({ ...newThread, body: 'Tez viza: https://cheap-visa.xyz' }).expect(400);
    expect(bad.body.error).toBe('FORUM_LINK_NOT_ALLOWED');
    expect((await c.agent.post('/api/forum/threads').send({ ...newThread, body: 'Zəng edin +994 50 123 45 67' }).expect(400)).body.error).toBe('FORUM_CONTACT_DETAILS');
    expect((await c.agent.post('/api/forum/threads').send({ ...newThread, body: 'siktir' }).expect(400)).body.error).toBe('FORUM_PROFANITY');
    expect((await c.agent.post('/api/forum/threads').send({ ...newThread, category: 'CITY', city: 'Bakı' }).expect(400)).body.error).toBe('FORUM_CITY_REQUIRED');
    const city = await c.agent.post('/api/forum/threads').send({ ...newThread, category: 'CITY', city: 'munich' }).expect(201);
    expect((await prisma.forumThread.findUniqueOrThrow({ where: { id: city.body.id } })).city).toBe('München');
    const meta = await c.agent.get('/api/forum/meta').expect(200);
    expect(meta.body.cities).toEqual([{ city: 'München', threads: 1 }]);
    // too fast: a second post right away
    expect((await c.agent.post(`/api/forum/threads/${city.body.id}/posts`).send({ body: 'Daha bir sual' }).expect(429)).body.error).toBe('FORUM_TOO_FAST');
  });
});

describe('forum moderation', () => {
  it('staff hide, lock, announce as Triad Vision, resolve reports and ban (ADMIN+)', async () => {
    const author = await asClient({ firstName: 'Nihad', lastName: 'Əliyev' });
    const reporter = await asClient();
    const staff = await asStaff();
    const admin = await asAdmin();
    const t = await author.agent.post('/api/forum/threads').send(newThread).expect(201);
    const first = await prisma.forumPost.findFirstOrThrow({ where: { threadId: t.body.id, isFirst: true } });

    await reporter.agent.post(`/api/forum/posts/${first.id}/report`).send({ reason: 'SPAM', note: 'reklam' }).expect(201);
    const reports = await staff.agent.get('/api/admin/forum/reports').expect(200);
    expect(reports.body.items).toHaveLength(1);
    expect(reports.body.items[0]).toMatchObject({ reason: 'SPAM', post: { id: first.id, authorId: author.user.id } });

    // staff reply as "Triad Vision" (badge)
    await staff.agent.post(`/api/admin/forum/threads/${t.body.id}/posts`).send({ body: 'Rəsmi məlumat: https://baku.diplo.de' }).expect(201);
    const seen = await reporter.agent.get(`/api/forum/threads/${t.body.id}`).expect(200);
    expect(seen.body.posts[1].author).toEqual({ name: 'Triad Vision', staff: true, me: false });

    // lock: members cannot reply; hide: members do not see the thread, staff do
    await staff.agent.post(`/api/admin/forum/threads/${t.body.id}/moderate`).send({ action: 'lock' }).expect(200);
    expect((await reporter.agent.post(`/api/forum/threads/${t.body.id}/posts`).send({ body: 'Mən də eyni sualı verirəm' }).expect(409)).body.error).toBe('FORUM_THREAD_LOCKED');
    await staff.agent.post(`/api/admin/forum/threads/${t.body.id}/moderate`).send({ action: 'hide' }).expect(200);
    await reporter.agent.get(`/api/forum/threads/${t.body.id}`).expect(404);
    expect((await reporter.agent.get('/api/forum/threads').expect(200)).body.items).toHaveLength(0);
    expect((await staff.agent.get('/api/admin/forum/threads?hidden=1').expect(200)).body.items[0]).toMatchObject({ id: t.body.id, hidden: true });
    expect((await staff.agent.get('/api/admin/forum/reports').expect(200)).body.items).toHaveLength(0); // settled by the hide

    // deleting a thread and bans are ADMIN+
    await staff.agent.post(`/api/admin/forum/threads/${t.body.id}/moderate`).send({ action: 'delete' }).expect(403);
    await staff.agent.post('/api/admin/forum/bans').send({ userId: author.user.id, days: 7 }).expect(403);
    await admin.agent.post('/api/admin/forum/bans').send({ userId: author.user.id, days: 7, reason: 'spam' }).expect(201);
    const banned = await author.agent.post('/api/forum/threads').send({ ...newThread, title: 'Başqa bir mövzu yazıram' }).expect(403);
    expect(banned.body.error).toBe('FORUM_BANNED');
    expect((await author.agent.get('/api/forum/meta').expect(200)).body.banned).toMatchObject({ reason: 'spam' });
    await admin.agent.delete(`/api/admin/forum/bans/${author.user.id}`).expect(200);
    await admin.agent.post(`/api/admin/forum/threads/${t.body.id}/moderate`).send({ action: 'delete' }).expect(200);
    expect(await prisma.forumPost.count()).toBe(0);

    // pinned announcement by staff appears first for members
    await admin.agent.post('/api/admin/forum/threads').send({ category: 'VISA', title: 'Yeni qaydalar haqqında elan', body: 'Ətraflı məlumat tezliklə.', announcement: true }).expect(201);
    const list = await reporter.agent.get('/api/forum/threads').expect(200);
    expect(list.body.items[0]).toMatchObject({ announcement: true, pinned: true, author: { name: 'Triad Vision', staff: true } });
    expect(await prisma.auditLog.count({ where: { action: { startsWith: 'FORUM_' } } })).toBeGreaterThanOrEqual(5);
  });
});
