import { config } from '../../config.js';
import { prisma } from '../../db.js';
import { buildFeed, makeCache, windowStart, type FeedEvent, type RawEvent } from './logic.js';

const cache = makeCache<{ events: FeedEvent[] }>();

const load = async (): Promise<{ events: FeedEvent[] }> => {
  const now = new Date();
  const since = windowStart(now);
  const [approved, arrived] = await Promise.all([
    // CaseEvent is the status history: the row of the change to APPROVED carries the time.
    prisma.caseEvent.findMany({
      where: { toStatus: 'APPROVED', createdAt: { gte: since } },
      orderBy: { createdAt: 'desc' },
      take: 60,
      select: { caseId: true, createdAt: true, case: { select: { profession: true, vacancy: { select: { profession: true, city: true } } } } },
    }),
    // No arrival status exists on the case: the arrival plan reaching COMPLETED ("arrived") is the event.
    prisma.arrivalPlan.findMany({
      where: { status: 'COMPLETED', updatedAt: { gte: since } },
      orderBy: { updatedAt: 'desc' },
      take: 60,
      select: { caseId: true, updatedAt: true, housingCity: true, case: { select: { profession: true, vacancy: { select: { profession: true, city: true } } } } },
    }),
  ]);
  const seen = new Set<string>();
  const raw: RawEvent[] = [];
  for (const e of approved) {
    if (seen.has(`A:${e.caseId}`)) continue; // a case re-approved after a reopen counts once
    seen.add(`A:${e.caseId}`);
    raw.push({ kind: 'VISA_APPROVED', profession: e.case.vacancy?.profession ?? e.case.profession, city: e.case.vacancy?.city ?? null, at: e.createdAt });
  }
  for (const a of arrived) {
    raw.push({ kind: 'ARRIVED', profession: a.case.vacancy?.profession ?? a.case.profession, city: a.case.vacancy?.city ?? a.housingCity ?? null, at: a.updatedAt });
  }
  return { events: buildFeed(raw, now) };
};

/** Anonymised events, cached for 10 minutes (not in tests: they create data and read it right away). */
export const successFeed = (): Promise<{ events: FeedEvent[] }> => (config.isTest ? load() : cache.get(load));
