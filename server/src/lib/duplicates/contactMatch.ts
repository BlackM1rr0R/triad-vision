import type { Prisma } from '@prisma/client';
import { prisma } from '../../db.js';
import { clientUsersInScope } from '../accessAudit/scope.js';
import { normEmail, normPhone } from './normalize.js';

/**
 * "This e-mail / phone already belongs to another client" — the warning staff see while creating or editing a
 * client (inquiry → client, client 360°). Same normalisation as the duplicate scan (lib/duplicates/normalize).
 * Only clients in the viewer's case scope are named; `total` also counts the others (no data about them).
 */
export interface ContactMatch {
  id: string;
  name: string;
  by: ('EMAIL' | 'PHONE')[];
}

export const contactMatches = async (q: { email?: string | null; phone?: string | null; excludeUserId?: string | null }, scope?: Prisma.CaseWhereInput) => {
  const email = normEmail(q.email);
  const phone = normPhone(q.phone);
  if (!email && !phone) return { total: 0, items: [] as ContactMatch[] };
  const base: Prisma.UserWhereInput = { role: 'CLIENT', mergedIntoId: null, ...(q.excludeUserId ? { id: { not: q.excludeUserId } } : {}) };
  const domain = email ? email.slice(email.lastIndexOf('@') + 1) : null;
  const [byEmail, byPhone] = await Promise.all([
    email
      ? prisma.user.findMany({ where: { ...base, OR: [{ email: String(q.email).trim().toLowerCase() }, { email: { endsWith: `@${domain}` } }] }, select: { id: true, email: true }, take: 5000 })
      : Promise.resolve([]),
    phone ? prisma.user.findMany({ where: { ...base, phone: { not: null } }, select: { id: true, phone: true }, take: 50_000 }) : Promise.resolve([]),
  ]);
  const by = new Map<string, Set<'EMAIL' | 'PHONE'>>();
  const add = (id: string, k: 'EMAIL' | 'PHONE') => by.set(id, (by.get(id) ?? new Set()).add(k));
  for (const u of byEmail) if (normEmail(u.email) === email) add(u.id, 'EMAIL');
  for (const u of byPhone) if (normPhone(u.phone) === phone) add(u.id, 'PHONE');
  if (!by.size) return { total: 0, items: [] as ContactMatch[] };
  const visible = await prisma.user.findMany({ where: { AND: [{ id: { in: [...by.keys()] } }, clientUsersInScope(scope)] }, select: { id: true, firstName: true, lastName: true }, take: 10 });
  return { total: by.size, items: visible.map((u) => ({ id: u.id, name: `${u.firstName} ${u.lastName}`.trim(), by: [...by.get(u.id)!].sort() })) };
};
