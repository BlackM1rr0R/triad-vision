import { prisma } from '../../db.js';
import { config } from '../../config.js';
import { computeEtaTable, estimateFor, windowStart, type EtaEstimate, type EtaTable } from './logic.js';

const TTL_MS = 6 * 60 * 60 * 1000;
const MAX_CASES = 5000;
let cache: { at: number; table: EtaTable } | null = null;

/** The per-status table, cached in memory for 6 hours (read only). */
export const etaTable = async (now = new Date()): Promise<EtaTable> => {
  if (cache && !config.isTest && now.getTime() - cache.at < TTL_MS) return cache.table;
  const approved = await prisma.caseEvent.findMany({
    where: { toStatus: 'APPROVED', createdAt: { gte: windowStart(now) } },
    select: { caseId: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
    take: MAX_CASES,
  });
  const approvedAt = new Map<string, Date>();
  for (const a of approved) if (!approvedAt.has(a.caseId)) approvedAt.set(a.caseId, a.createdAt);
  const events = approvedAt.size
    ? await prisma.caseEvent.findMany({ where: { caseId: { in: [...approvedAt.keys()] }, toStatus: { not: null } }, select: { caseId: true, toStatus: true, createdAt: true } })
    : [];
  const byCase = new Map<string, { toStatus: string | null; createdAt: Date }[]>();
  for (const e of events) byCase.set(e.caseId, [...(byCase.get(e.caseId) ?? []), e]);
  const table = computeEtaTable([...approvedAt].map(([id, at]) => ({ approvedAt: at, events: byCase.get(id) ?? [] })), now);
  cache = { at: now.getTime(), table };
  return table;
};

export const resetEtaCache = () => {
  cache = null;
};

/** Estimate for one case, from when it entered its current status. Read only. */
export const etaForCase = async (caseId: string, status: string, createdAt: Date, now = new Date()): Promise<EtaEstimate | null> => {
  const table = await etaTable(now);
  if (!table[status]) return null;
  const last = await prisma.caseEvent.findFirst({ where: { caseId, toStatus: status as never }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
  return estimateFor(table, status, last?.createdAt ?? createdAt, now);
};
