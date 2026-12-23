import type { Prisma, WalkInTicket } from '@prisma/client';
import { prisma } from '../../db.js';
import { conflict, notFound } from '../http.js';
import { notifyUser } from '../notifications.js';
import { canWith, loadAccess } from '../access/index.js';
import { isImpersonating } from '../privacy/impersonationContext.js';
import { RETENTION_DAYS, averageMinutes, estimateWait, hashTicketToken, isOpen, newTicketToken, nextNumber, peopleAhead, queueDayKey, TICKET_TOKEN_RE } from './logic.js';

/** Creates today's ticket for a visitor. One open ticket per phone per day (409 ALREADY_QUEUED). */
export const createTicket = async (input: { firstName: string; phone: string; userId: string | null }) => {
  const dayKey = queueDayKey();
  const open = await prisma.walkInTicket.findFirst({ where: { dayKey, phone: input.phone, status: { in: ['WAITING', 'CALLED'] } }, select: { id: true } });
  if (open) throw conflict('ALREADY_QUEUED');
  const token = newTicketToken();
  for (let attempt = 0; attempt < 5; attempt++) {
    const last = await prisma.walkInTicket.findFirst({ where: { dayKey }, orderBy: { number: 'desc' }, select: { number: true } });
    try {
      const ticket = await prisma.walkInTicket.create({
        data: { dayKey, number: nextNumber(last?.number), firstName: input.firstName, phone: input.phone, userId: input.userId, tokenHash: hashTicketToken(token) },
      });
      await notifyArrival(ticket);
      return { token, ticket };
    } catch (e) {
      if ((e as { code?: string }).code !== 'P2002') throw e; // two visitors took the same number: try the next one
    }
  }
  throw conflict('QUEUE_BUSY');
};

/** Who gets "X gəldi (növbə №N)": the client's assigned staff member, else STAFF who may view cases, else admins. */
export const arrivalRecipients = async (userId: string | null) => {
  if (userId) {
    const c = await prisma.case.findFirst({
      where: { clientId: userId, assignedStaffId: { not: null }, assignedStaff: { isActive: true }, status: { notIn: ['APPROVED', 'REJECTED', 'CANCELLED'] } },
      orderBy: { updatedAt: 'desc' },
      select: { assignedStaffId: true },
    });
    if (c?.assignedStaffId) return [c.assignedStaffId];
  }
  const staff = await prisma.user.findMany({ where: { role: { in: ['STAFF', 'ADMIN', 'SUPER_ADMIN'] }, isActive: true }, select: { id: true, role: true } });
  const out: string[] = [];
  for (const u of staff) {
    if (u.role === 'ADMIN' || u.role === 'SUPER_ADMIN') out.push(u.id);
    else if (canWith(await loadAccess({ id: u.id, role: u.role }), 'cases', 'view')) out.push(u.id);
  }
  return out;
};

const notifyArrival = async (t: WalkInTicket) => {
  if (isImpersonating()) return;
  try {
    const ids = await arrivalRecipients(t.userId);
    const title = `${t.firstName} gəldi (növbə №${t.number})`;
    await Promise.all(ids.map((id) => notifyUser(id, { type: 'STAFF', title, body: 'Ofisə qeydiyyatdan keçdi. Növbə siyahısı: Admin → Növbə.', link: '/admin/queue', email: false })));
  } catch (e) {
    console.error('[walk-in queue] arrival notification failed', e);
  }
};

/** What the visitor's page shows: own number, status, people ahead and the wait estimate. Null for a bad token. */
export const ticketView = async (token: string) => {
  if (!TICKET_TOKEN_RE.test(token)) return null;
  const t = await prisma.walkInTicket.findUnique({ where: { tokenHash: hashTicketToken(token) } });
  if (!t) return null;
  const today = queueDayKey();
  const status = t.dayKey !== today && isOpen(t.status) ? 'EXPIRED' : t.status;
  if (!isOpen(status)) return { number: t.number, status, ahead: 0, waitMinutes: 0, minutesEach: 0 };
  const [open, served] = await Promise.all([
    prisma.walkInTicket.findMany({ where: { dayKey: t.dayKey, status: { in: ['WAITING', 'CALLED'] } }, select: { number: true, status: true } }),
    prisma.walkInTicket.findMany({ where: { dayKey: t.dayKey, status: 'DONE' }, select: { calledAt: true, doneAt: true }, take: 50, orderBy: { doneAt: 'desc' } }),
  ]);
  const minutesEach = averageMinutes(served);
  const ahead = status === 'CALLED' ? 0 : peopleAhead(t.number, open);
  return { number: t.number, status, ahead, waitMinutes: estimateWait(ahead, minutesEach), minutesEach };
};

export const leaveTicket = async (token: string) => {
  if (!TICKET_TOKEN_RE.test(token)) return false;
  const { count } = await prisma.walkInTicket.updateMany({ where: { tokenHash: hashTicketToken(token), status: 'WAITING' }, data: { status: 'LEFT', doneAt: new Date() } });
  return count > 0;
};

/** Today's queue for the staff list (phone included: staff only). */
export const todayQueue = async () => {
  const dayKey = queueDayKey();
  const rows = await prisma.walkInTicket.findMany({
    where: { dayKey },
    orderBy: { number: 'asc' },
    include: { handledBy: { select: { firstName: true, lastName: true } } },
  });
  const minutesEach = averageMinutes(rows.filter((r) => r.status === 'DONE'));
  return {
    dayKey,
    minutesEach,
    items: rows.map((r) => ({
      id: r.id,
      number: r.number,
      firstName: r.firstName,
      phone: r.phone,
      isClient: !!r.userId,
      clientId: r.userId,
      status: r.status,
      createdAt: r.createdAt,
      calledAt: r.calledAt,
      doneAt: r.doneAt,
      handledBy: r.handledBy ? `${r.handledBy.firstName} ${r.handledBy.lastName}`.trim() : null,
    })),
  };
};

export type QueueAction = 'call' | 'done' | 'no-show';
const TRANSITIONS: Record<QueueAction, { from: string[]; data: (actor: string) => Prisma.WalkInTicketUncheckedUpdateManyInput }> = {
  call: { from: ['WAITING'], data: (actor) => ({ status: 'CALLED', calledAt: new Date(), handledById: actor }) },
  done: { from: ['CALLED', 'WAITING'], data: (actor) => ({ status: 'DONE', doneAt: new Date(), handledById: actor }) },
  'no-show': { from: ['WAITING', 'CALLED'], data: (actor) => ({ status: 'NO_SHOW', doneAt: new Date(), handledById: actor }) },
};

export const applyAction = async (id: string, action: QueueAction, actorId: string) => {
  const t = await prisma.walkInTicket.findUnique({ where: { id } });
  if (!t || t.dayKey !== queueDayKey()) throw notFound('TICKET_NOT_FOUND');
  const rule = TRANSITIONS[action];
  const { count } = await prisma.walkInTicket.updateMany({ where: { id, status: { in: rule.from } }, data: rule.data(actorId) });
  if (!count) throw conflict('TICKET_STATE');
  return prisma.walkInTicket.findUniqueOrThrow({ where: { id } });
};

/** "Call next": the lowest-numbered WAITING ticket of today. Null when nobody waits. */
export const callNext = async (actorId: string) => {
  for (let i = 0; i < 3; i++) {
    const next = await prisma.walkInTicket.findFirst({ where: { dayKey: queueDayKey(), status: 'WAITING' }, orderBy: { number: 'asc' } });
    if (!next) return null;
    try {
      return await applyAction(next.id, 'call', actorId);
    } catch (e) {
      if ((e as { status?: number }).status !== 409) throw e; // somebody else called it first: take the next one
    }
  }
  return null;
};

/** Job: close yesterday's open tickets (end of the Baku day) and delete name + phone rows after 30 days. */
export const runQueueMaintenance = async (now = new Date()) => {
  const today = queueDayKey(now);
  const expired = await prisma.walkInTicket.updateMany({ where: { dayKey: { lt: today }, status: { in: ['WAITING', 'CALLED'] } }, data: { status: 'EXPIRED' } });
  const deleted = await prisma.walkInTicket.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - RETENTION_DAYS * 86_400_000) } } });
  return { expired: expired.count, deleted: deleted.count };
};

/** Account deletion: the visitor's rows (name + phone) go with the account. */
export const eraseWalkInTickets = (userId: string) => prisma.walkInTicket.deleteMany({ where: { userId } });
