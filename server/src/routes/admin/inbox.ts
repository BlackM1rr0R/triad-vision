import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../db.js';
import { forbidden, parse } from '../../lib/http.js';
import { hasMinRole } from '../../middleware/auth.js';
import { unansweredThreads } from '../../lib/myWork.js';
import { caseScopeWhere, withCaseScope } from '../../lib/access/index.js';
import { inboxSearchWhere } from '../../lib/inboxSearch.js';
import { MESSAGE_FILE_NAMES, messageText } from '../../lib/messagingPlus/files.js';

/**
 * Staff message inbox (mounted at /api/admin/inbox, STAFF+): every case conversation with at least one message (no
 * time window, closed cases included), newest conversation first; `filter=awaiting` lists the threads waiting for the
 * team (oldest wait first). Built for the phone "Mesajlar" tab and the desktop split view (pages/admin/Inbox.tsx);
 * replies and "read" use the existing case endpoints (POST /admin/cases/:id/messages, POST /admin/cases/:id/messages/read).
 * A new conversation is started from the page ("Yeni mesaj": pick a case, then the same reply endpoint).
 *
 *   GET /inbox?scope=mine|all&filter=all|awaiting|unread&q=<name | case number | phone>
 *       { items: [{ caseId, number, status, client, assignedStaff, lastMessage: { excerpt, at, fromClient, voice },
 *                   awaitingReply, since, waitingCount, unread }], counts: { awaiting, unread }, scope }
 *
 * Scope follows "my work": STAFF see their own cases, ADMIN+ their own plus unassigned ones; scope=all (every case)
 * is ADMIN+ only. "Awaiting" = the latest message is from the client and no staff member has opened the conversation
 * since (lib/myWork unansweredThreads; opening = POST …/messages/read, never this GET); "unread" = threads with client
 * messages nobody has read yet. `q` (desktop split view search) narrows the cases by
 * client name, case number or phone — inside the same case scope. The desktop view reads the thread, marks it read and
 * replies through the case message endpoints (GET/POST /admin/cases/:id/messages[/read]).
 */
export const adminInboxRouter = Router();

export const INBOX_MAX_THREADS = 100;
/** Newest messages scanned per request (covers far more than INBOX_MAX_THREADS conversations). */
const SCAN = 5000;

const excerpt = (s: string) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > 160 ? `${t.slice(0, 159)}…` : t;
};

adminInboxRouter.get('/', async (req, res) => {
  const q = parse(z.object({ scope: z.enum(['mine', 'all']).default('mine'), filter: z.enum(['all', 'awaiting', 'unread']).default('all'), q: z.string().trim().max(80).optional() }), req.query);
  const me = req.user!;
  const isAdmin = hasMinRole(me.role, 'ADMIN');
  if (q.scope === 'all' && !isAdmin) throw forbidden('TEAM_SCOPE_FORBIDDEN');
  const mine: Prisma.CaseWhereInput = q.scope === 'all' ? {} : isAdmin ? { OR: [{ assignedStaffId: me.id }, { assignedStaffId: null }] } : { assignedStaffId: me.id };

  const search = inboxSearchWhere(q.q);
  const rows = await prisma.caseMessage.findMany({
    // + the viewer's case scope (lib/access; every case by default)
    where: { case: withCaseScope({ ...mine, ...search }, await caseScopeWhere(me)) },
    // No `body` here: only the newest message of the (at most INBOX_MAX_THREADS) threads shown needs its text.
    select: { id: true, caseId: true, createdAt: true, authorId: true, readAt: true, voiceId: true, case: { select: { clientId: true } } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: SCAN,
  });
  const fromClient = (m: (typeof rows)[number]) => m.authorId === m.case.clientId;
  const open = unansweredThreads(rows.map((m) => ({ caseId: m.caseId, createdAt: m.createdAt, fromClient: fromClient(m), read: !!m.readAt })));
  const latest = new Map<string, (typeof rows)[number]>();
  const unread = new Map<string, number>();
  for (const m of rows) {
    if (!latest.has(m.caseId)) latest.set(m.caseId, m);
    if (fromClient(m) && !m.readAt) unread.set(m.caseId, (unread.get(m.caseId) ?? 0) + 1);
  }
  const awaiting = [...open.entries()].sort((a, b) => a[1].since.getTime() - b[1].since.getTime()).map(([id]) => id);
  // latest: insertion order = newest conversation first
  const ids = (q.filter === 'awaiting' ? awaiting : [...latest.keys()].filter((id) => q.filter !== 'unread' || unread.has(id))).slice(0, INBOX_MAX_THREADS);
  const cases = ids.length
    ? await prisma.case.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          number: true,
          status: true,
          client: { select: { id: true, firstName: true, lastName: true, phone: true, avatarUpdatedAt: true } },
          assignedStaff: { select: { id: true, firstName: true, lastName: true } },
        },
      })
    : [];
  const byId = new Map(cases.map((c) => [c.id, c]));
  const latestIds = ids.map((id) => latest.get(id)?.id).filter((x): x is string => !!x);
  const bodies = latestIds.length
    ? new Map((await prisma.caseMessage.findMany({ where: { id: { in: latestIds } }, select: { id: true, body: true, files: MESSAGE_FILE_NAMES } })).map((m) => [m.id, messageText(m)]))
    : new Map<string, string>();
  res.json({
    scope: q.scope,
    counts: { awaiting: awaiting.length, unread: [...unread.values()].reduce((a, b) => a + b, 0) },
    items: ids
      .map((id) => byId.get(id))
      .filter((c): c is NonNullable<typeof c> => !!c)
      .map((c) => {
        const m = latest.get(c.id)!;
        const wait = open.get(c.id);
        return {
          caseId: c.id,
          number: c.number,
          status: c.status,
          client: c.client,
          assignedStaff: c.assignedStaff,
          lastMessage: { excerpt: excerpt(bodies.get(m.id) ?? ''), at: m.createdAt, fromClient: fromClient(m), voice: !!m.voiceId },
          awaitingReply: !!wait,
          since: wait?.since ?? null,
          waitingCount: wait?.count ?? 0,
          unread: unread.get(c.id) ?? 0,
        };
      }),
  });
});
