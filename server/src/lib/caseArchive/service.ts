import type { Request } from 'express';
import { prisma } from '../../db.js';
import { audit } from '../audit.js';
import { notFound } from '../http.js';
import { OCCUPYING_APPLICATION_STATUSES } from '../vacancyPlaces/places.js';

/**
 * «Müraciəti sil» (SUPER_ADMIN only, DELETE /api/admin/cases/:id and POST /api/admin/bulk/cases/delete): a soft delete.
 *   - Case.deletedAt / deletedById are set on the case and its family-member cases; every Case read leaves them out
 *     from then on (lib/caseArchive/filter.ts): lists, queues, counts, the client portal, the "one active
 *     application" rule (the client can apply again) and the vacancy places.
 *   - The client's accepted application to the same vacancy is withdrawn, so that place is free as well.
 *   - Open signature requests of the case are cancelled (no more reminders / signing links).
 *   - Nothing else is removed (documents, events, messages, the drive folder stay for the audit trail);
 *     audit log CASE_DELETED.
 */
export const softDeleteCase = async (req: Pick<Request, 'user' | 'ip'> & Partial<Pick<Request, 'impersonator'>>, caseId: string) => {
  const c = await prisma.case.findFirst({ where: { id: caseId }, select: { id: true, number: true, status: true, clientId: true, vacancyId: true } });
  if (!c) throw notFound('CASE_NOT_FOUND');
  const members = await prisma.case.findMany({ where: { parentCaseId: c.id }, select: { id: true, number: true } });
  const ids = [c.id, ...members.map((m) => m.id)];
  const now = new Date();
  const actorId = req.user!.id;
  await prisma.$transaction(async (tx) => {
    await tx.case.updateMany({ where: { id: { in: ids }, deletedAt: null }, data: { deletedAt: now, deletedById: actorId } });
    if (c.vacancyId) {
      await tx.vacancyApplication.updateMany({ where: { vacancyId: c.vacancyId, userId: c.clientId, status: { in: OCCUPYING_APPLICATION_STATUSES } }, data: { status: 'WITHDRAWN' } });
    }
    await tx.signatureRequest.updateMany({
      where: { caseId: { in: ids }, status: { in: ['DRAFT', 'SENT'] } },
      data: { status: 'CANCELLED', cancelledAt: now, cancelReason: 'Case deleted' },
    });
    await tx.caseEvent.create({ data: { caseId: c.id, type: 'CASE_DELETED', actorId, visibleToClient: false, note: c.status } });
  });
  await audit(req, 'CASE_DELETED', c.id, { number: c.number, status: c.status, clientId: c.clientId, vacancyId: c.vacancyId, members: members.map((m) => m.number) });
  return { id: c.id, number: c.number, members: members.length };
};
