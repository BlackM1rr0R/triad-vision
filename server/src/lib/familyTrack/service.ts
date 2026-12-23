import { prisma } from '../../db.js';
import { conflict, forbidden, notFound } from '../http.js';
import { isImpersonating } from '../privacy/impersonationContext.js';
import { MAX_ACTIVE_LINKS, TRACK_TOKEN_RE, cleanLabel, expiryFrom, firstNameOf, hashTrackToken, linkActive, newTrackToken, progressOf, stageOf } from './logic.js';

/** The client's links of one of their own cases (never the token: only its hash exists). */
export const listLinks = async (userId: string) => {
  const rows = await prisma.familyTrackLink.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, include: { case: { select: { number: true } } } });
  const now = new Date();
  return rows.map((l) => ({
    id: l.id,
    caseId: l.caseId,
    caseNumber: l.case.number,
    label: l.label,
    createdAt: l.createdAt,
    expiresAt: l.expiresAt,
    revokedAt: l.revokedAt,
    lastViewedAt: l.lastViewedAt,
    active: linkActive(l, now),
  }));
};

export const createLink = async (userId: string, caseId: string, label: string) => {
  if (isImpersonating()) throw forbidden('IMPERSONATION_READ_ONLY');
  const kase = await prisma.case.findUnique({ where: { id: caseId }, select: { id: true, clientId: true } });
  if (!kase || kase.clientId !== userId) throw notFound('CASE_NOT_FOUND'); // someone else's case looks like a missing one
  const now = new Date();
  const active = await prisma.familyTrackLink.count({ where: { caseId, revokedAt: null, expiresAt: { gt: now } } });
  if (active >= MAX_ACTIVE_LINKS) throw conflict('LINK_LIMIT');
  const token = newTrackToken();
  const row = await prisma.familyTrackLink.create({ data: { caseId, userId, label: cleanLabel(label), tokenHash: hashTrackToken(token), expiresAt: expiryFrom(now) } });
  return { token, row };
};

export const revokeLink = async (userId: string, id: string) => {
  if (isImpersonating()) throw forbidden('IMPERSONATION_READ_ONLY');
  const { count } = await prisma.familyTrackLink.updateMany({ where: { id, userId, revokedAt: null }, data: { revokedAt: new Date() } });
  if (!count) throw notFound('LINK_NOT_FOUND');
};

/**
 * What the public page may show. An explicit allow-list: first name, stage, progress, last update day.
 * Null (→ 404) for a bad, revoked or expired token.
 */
export const publicView = async (token: string) => {
  if (!TRACK_TOKEN_RE.test(token)) return null;
  const link = await prisma.familyTrackLink.findUnique({
    where: { tokenHash: hashTrackToken(token) },
    select: {
      id: true,
      revokedAt: true,
      expiresAt: true,
      case: {
        select: {
          status: true,
          createdAt: true,
          client: { select: { firstName: true } },
          events: { where: { toStatus: { not: null } }, select: { createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 },
        },
      },
    },
  });
  if (!link || !linkActive(link)) return null;
  if (!isImpersonating()) void prisma.familyTrackLink.update({ where: { id: link.id }, data: { lastViewedAt: new Date() } }).catch(() => undefined);
  const stage = stageOf(link.case.status);
  const updated = link.case.events[0]?.createdAt ?? link.case.createdAt;
  return { firstName: firstNameOf(link.case.client.firstName), stage, ...progressOf(stage), updatedOn: updated.toISOString().slice(0, 10) };
};
