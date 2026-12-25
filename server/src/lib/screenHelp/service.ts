import type { HelpSession } from '@prisma/client';
import { prisma } from '../../db.js';
import { assertUserInScope } from '../access/api.js';
import type { AccessUser } from '../access/types.js';
import { badRequest, conflict, forbidden, notFound } from '../http.js';
import { publish } from '../messaging/realtime.js';
import { arrivalRecipients } from '../walkInQueue/service.js';
import { notifyUser } from '../notifications.js';
import { HELP_NOTIFY_TEXTS, HELP_NOTIFY_TYPE } from './notifyTexts.js';
import { ACTIVE_TTL_MS, WAITING_TTL_MS, counterpart, expiryDate, isExpired, isParticipant, senderMaySend, validateSignal } from './logic.js';

/** Closes sessions past their lifetime (waiting 10 min, active 60 min) and tells both sides. Returns how many. */
export const expireStale = async (now = new Date()) => {
  const stale = await prisma.helpSession.findMany({
    where: { OR: [{ status: 'WAITING', createdAt: { lt: new Date(now.getTime() - WAITING_TTL_MS) } }, { status: 'ACTIVE', startedAt: { lt: new Date(now.getTime() - ACTIVE_TTL_MS) } }] },
    select: { id: true, clientId: true, staffId: true },
  });
  for (const s of stale) {
    const r = await prisma.helpSession.updateMany({ where: { id: s.id, status: { in: ['WAITING', 'ACTIVE'] } }, data: { status: 'ENDED', endedAt: now } });
    if (r.count) publish([s.clientId, ...(s.staffId ? [s.staffId] : [])], 'help.signal', { sessionId: s.id, type: 'end', reason: 'EXPIRED' });
  }
  return stale.length;
};

export const sessionView = (s: HelpSession) => ({ id: s.id, status: s.status, caseId: s.caseId, createdAt: s.createdAt, expiresAt: expiryDate(s) });

/** The client's open session (WAITING / ACTIVE and not expired), or null. */
export const currentSession = async (clientId: string) => {
  const s = await prisma.helpSession.findFirst({ where: { clientId, status: { in: ['WAITING', 'ACTIVE'] } }, orderBy: { createdAt: 'desc' } });
  return s && !isExpired(s) ? s : null;
};

/** The client asks for help. One open session per client: asking again returns it. Optional caseId must be the client's own. */
export const startSession = async (clientId: string, caseId: string | null) => {
  if (caseId) {
    const own = await prisma.case.findFirst({ where: { id: caseId, clientId }, select: { id: true } });
    if (!own) throw notFound('CASE_NOT_FOUND');
  }
  await expireStale();
  const open = await currentSession(clientId);
  if (open) return { session: open, created: false };
  const session = await prisma.helpSession.create({ data: { clientId, caseId } });
  try {
    const me = await prisma.user.findUnique({ where: { id: clientId }, select: { firstName: true } });
    const ids = await arrivalRecipients(clientId);
    publish(ids, 'help.session', { id: session.id, status: 'WAITING', firstName: me?.firstName ?? '' });
    // Real notification (in-app + push) for the same recipients: the assigned staff member, else everyone who may see cases.
    // Only here, when the session is CREATED: asking again returns the open one above, so there is one per session.
    const people = ids.length ? await prisma.user.findMany({ where: { id: { in: ids }, isActive: true }, select: { id: true, locale: true } }) : [];
    for (const p of people) {
      const tx = HELP_NOTIFY_TEXTS[p.locale] ?? HELP_NOTIFY_TEXTS.az;
      await notifyUser(p.id, { type: HELP_NOTIFY_TYPE, title: tx.title, body: tx.body(me?.firstName ?? ''), link: '/admin/screen-help', email: false }).catch(() => undefined);
    }
  } catch (e) {
    console.error('[screen help] staff notify failed', e);
  }
  return { session, created: true };
};

const loadOpen = async (id: string) => {
  const s = await prisma.helpSession.findUnique({ where: { id } });
  if (!s) throw notFound('SESSION_NOT_FOUND');
  return s;
};

/** Waiting sessions of clients in the staff member's case scope (names: first name + last initial only). */
export const listWaiting = async (user: AccessUser) => {
  const rows = await prisma.helpSession.findMany({
    where: { status: 'WAITING', createdAt: { gt: new Date(Date.now() - WAITING_TTL_MS) } },
    orderBy: { createdAt: 'asc' },
    take: 100,
    include: { client: { select: { firstName: true, lastName: true } } },
  });
  const out: (ReturnType<typeof sessionView> & { firstName: string; lastInitial: string })[] = [];
  for (const s of rows) {
    try {
      await assertUserInScope(user, s.clientId);
    } catch {
      continue; // outside the staff member's case scope: not listed
    }
    out.push({ ...sessionView(s), firstName: s.client.firstName, lastInitial: s.client.lastName.slice(0, 1) });
  }
  const mine = await prisma.helpSession.findMany({ where: { status: 'ACTIVE', staffId: user.id }, include: { client: { select: { firstName: true, lastName: true } } } });
  const active = mine.filter((s) => !isExpired(s)).map((s) => ({ ...sessionView(s), firstName: s.client.firstName, lastInitial: s.client.lastName.slice(0, 1) }));
  return { waiting: out, active };
};

/** Staff take a waiting session (scope-checked, atomic: only one staff member wins). */
export const joinSession = async (user: AccessUser, id: string) => {
  const s = await loadOpen(id);
  await assertUserInScope(user, s.clientId);
  if (s.status !== 'WAITING' || isExpired(s)) throw conflict('SESSION_NOT_WAITING');
  const now = new Date();
  const r = await prisma.helpSession.updateMany({ where: { id, status: 'WAITING' }, data: { status: 'ACTIVE', staffId: user.id, startedAt: now } });
  if (!r.count) throw conflict('SESSION_NOT_WAITING');
  publish(s.clientId, 'help.session', { id, status: 'ACTIVE' });
  return { ...s, status: 'ACTIVE', staffId: user.id, startedAt: now };
};

/** Either participant ends the session; the other side is told. Idempotent. */
export const endSession = async (userId: string, id: string) => {
  const s = await loadOpen(id);
  if (!isParticipant(s, userId)) throw notFound('SESSION_NOT_FOUND');
  if (s.status === 'ENDED') return s;
  await prisma.helpSession.updateMany({ where: { id, status: { in: ['WAITING', 'ACTIVE'] } }, data: { status: 'ENDED', endedAt: new Date() } });
  const other = counterpart(s, userId);
  if (other) publish(other, 'help.signal', { sessionId: id, type: 'end', reason: 'ENDED' });
  return { ...s, status: 'ENDED' };
};

/** Relays one signalling message (offer / answer / candidate / end) to the other participant. Nothing is stored. */
export const relaySignal = async (userId: string, id: string, body: unknown) => {
  const v = validateSignal(body);
  if (!v.ok) throw badRequest(v.error);
  const s = await loadOpen(id);
  if (!isParticipant(s, userId)) throw notFound('SESSION_NOT_FOUND'); // another client / unrelated staff: the session does not exist for them
  if (v.signal.type === 'end') {
    await endSession(userId, id);
    return { ok: true };
  }
  if (s.status !== 'ACTIVE' || isExpired(s)) throw conflict('SESSION_NOT_ACTIVE');
  if (!senderMaySend(s, userId, v.signal.type)) throw forbidden('SIGNAL_DIRECTION');
  const to = counterpart(s, userId);
  if (!to) throw conflict('SESSION_NOT_ACTIVE');
  publish(to, 'help.signal', { sessionId: id, type: v.signal.type, data: v.signal.data ?? null });
  return { ok: true };
};
