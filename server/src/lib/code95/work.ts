import type { Prisma } from '@prisma/client';
import { prisma } from '../../db.js';
import type { WorkAction } from '../myWork.js';
import { CODE95_VISIT_REASON } from './flow.js';

/**
 * "Bu günün işləri" source (lib/myWork.ts kind `code95`): Cod 95 applications that wait for the team —
 *  - asked for / payment visit booked (REQUESTED, PAYMENT_DUE): record the payment ("Ödəniş alındı" on the case);
 *  - the appointment in Lithuania is over (SCHEDULED, time passed): "Tamamlandı" (one click, certificate optional).
 */

const DAY = 86_400_000;
const LIMIT = 25;

interface WorkDraft {
  id: string;
  kind: 'code95';
  title: string;
  subtitle: string | null;
  note?: { key: string; params?: Record<string, string | number> };
  priority: 'URGENT' | 'HIGH' | 'NORMAL';
  dueAt: Date | null;
  since: Date;
  link: string;
  refs: Record<string, string | null>;
  assignee: { id: string; name: string } | null;
  actions: WorkAction[];
}

const fullName = (u: { firstName: string; lastName: string } | null) => (u ? `${u.firstName} ${u.lastName}`.trim() : '');

export const code95Work = async (caseWhere: Prisma.CaseWhereInput, now: Date) => {
  const rows = await prisma.code95Application.findMany({
    where: {
      OR: [{ status: { in: ['REQUESTED', 'PAYMENT_DUE'] } }, { status: 'SCHEDULED', appointmentAt: { lte: now } }],
      case: caseWhere,
    },
    orderBy: { updatedAt: 'asc' },
    take: 200,
    select: {
      id: true,
      status: true,
      requestedAt: true,
      appointmentAt: true,
      appointmentPlace: true,
      updatedAt: true,
      case: { select: { id: true, number: true, client: { select: { firstName: true, lastName: true } }, assignedStaff: { select: { id: true, firstName: true, lastName: true } } } },
    },
  });
  const visits = rows.length
    ? await prisma.booking.findMany({
        where: { caseId: { in: rows.map((r) => r.case.id) }, topic: CODE95_VISIT_REASON, status: 'BOOKED' },
        select: { caseId: true, slot: { select: { startsAt: true } } },
        orderBy: { slot: { startsAt: 'asc' } },
      })
    : [];
  return {
    kind: 'code95' as const,
    total: rows.length,
    items: rows.slice(0, LIMIT).map((r): WorkDraft => {
      const c = r.case;
      const href = `/admin/cases/${c.id}#case-code95`;
      const base = {
        id: `code95:${r.id}`,
        kind: 'code95' as const,
        title: fullName(c.client) || c.number,
        link: href,
        refs: { caseId: c.id, caseNumber: c.number, code95Id: r.id },
        assignee: c.assignedStaff ? { id: c.assignedStaff.id, name: fullName(c.assignedStaff) } : null,
      };
      if (r.status === 'SCHEDULED') {
        return {
          ...base,
          subtitle: [c.number, r.appointmentPlace].filter(Boolean).join(' · ') || null,
          note: { key: 'code95.passed' },
          priority: 'URGENT',
          dueAt: r.appointmentAt,
          since: r.appointmentAt ?? r.updatedAt,
          actions: [
            { key: 'code95Complete', label: 'code95Complete', type: 'api', method: 'POST', endpoint: `/admin/cases/${c.id}/code95/complete`, body: {}, confirm: true, primary: true },
            { key: 'open', label: 'open', type: 'link', href },
          ],
        };
      }
      const visit = visits.find((v) => v.caseId === c.id);
      return {
        ...base,
        subtitle: c.number,
        note: { key: visit ? 'code95.visit' : 'code95.requested' },
        priority: visit && visit.slot.startsAt.getTime() - now.getTime() < DAY ? 'HIGH' : 'NORMAL',
        dueAt: visit?.slot.startsAt ?? null,
        since: r.requestedAt,
        actions: [{ key: 'open', label: 'open', type: 'link', href, primary: true }],
      };
    }),
  };
};
