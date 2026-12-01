import type { Prisma } from '@prisma/client';
import { prisma } from '../db.js';

/**
 * Office visit availability: every responsible staff member has weekly working hours (minutes since midnight,
 * Asia/Baku = UTC+4, no daylight saving since 2016) plus blocked days / hours. Free slots of the next 21 days are
 * generated from that (minus existing bookings and blocks); the ConsultationSlot row is only created when a client
 * books (lib/clientProcess/office).
 */

export const OFFICE_TZ = 'Asia/Baku';
export const BAKU_OFFSET_MIN = 240;
export const AVAILABILITY_DAYS = 21;
export const DEFAULT_SLOT_MINUTES = 30;
export const SLOT_MINUTES_CHOICES = [15, 20, 30, 45, 60] as const;
const MIN_MS = 60_000;
const DAY_MS = 86_400_000;

export interface Interval {
  from: number;
  to: number;
}
/** Key "1".."7" = Monday..Sunday. */
export type Weekly = Record<string, Interval[]>;

export const DEFAULT_WEEKLY: Weekly = Object.fromEntries(['1', '2', '3', '4', '5'].map((d) => [d, [{ from: 9 * 60, to: 18 * 60 }]]));

export interface TimeOff {
  day: string;
  fromMin: number | null;
  toMin: number | null;
}
export interface Busy {
  startsAt: Date;
  endsAt: Date;
}
export interface VirtualSlot {
  startsAt: Date;
  endsAt: Date;
}

export const isDayKey = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** Cleans a weekly schedule: valid days, sorted, non-overlapping intervals inside 0..1440. */
export const normalizeWeekly = (raw: unknown): Weekly => {
  const out: Weekly = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const d of ['1', '2', '3', '4', '5', '6', '7']) {
    const list = (raw as Record<string, unknown>)[d];
    if (!Array.isArray(list)) continue;
    const iv = list
      .map((x) => ({ from: Number((x as Interval)?.from), to: Number((x as Interval)?.to) }))
      .filter((x) => Number.isInteger(x.from) && Number.isInteger(x.to) && x.from >= 0 && x.to <= 1440 && x.from < x.to)
      .sort((a, b) => a.from - b.from);
    const merged: Interval[] = [];
    for (const x of iv) {
      const last = merged[merged.length - 1];
      if (last && x.from <= last.to) last.to = Math.max(last.to, x.to);
      else merged.push({ ...x });
    }
    if (merged.length) out[d] = merged;
  }
  return out;
};

/** Calendar day (YYYY-MM-DD) in Baku of an instant. */
export const bakuDayKey = (date: Date) => new Date(date.getTime() + BAKU_OFFSET_MIN * MIN_MS).toISOString().slice(0, 10);

/**
 * Free slots of one staff member. `days` counts from today in Baku. Slots are `slotMinutes` long, start on the
 * interval start and must fit completely; they are dropped when they overlap a block, a booking, or start before
 * now + minNotice.
 */
export const generateSlots = (opts: {
  weekly: Weekly;
  slotMinutes?: number;
  timeOff?: TimeOff[];
  busy?: Busy[];
  now?: Date;
  days?: number;
  minNoticeMs?: number;
}): VirtualSlot[] => {
  const now = opts.now ?? new Date();
  const len = opts.slotMinutes && opts.slotMinutes >= 5 ? opts.slotMinutes : DEFAULT_SLOT_MINUTES;
  const earliest = now.getTime() + (opts.minNoticeMs ?? 0);
  const off = new Map<string, TimeOff[]>();
  for (const o of opts.timeOff ?? []) off.set(o.day, [...(off.get(o.day) ?? []), o]);
  const busy = (opts.busy ?? []).map((b) => [b.startsAt.getTime(), b.endsAt.getTime()] as const);
  const [y, m, d0] = bakuDayKey(now).split('-').map(Number) as [number, number, number];
  const out: VirtualSlot[] = [];
  for (let i = 0; i < (opts.days ?? AVAILABILITY_DAYS); i++) {
    const midnightUtc = Date.UTC(y, m - 1, d0 + i); // midnight of the Baku day, as if UTC
    const dayKey = new Date(midnightUtc).toISOString().slice(0, 10);
    const dow = ((new Date(midnightUtc).getUTCDay() + 6) % 7) + 1; // 1 = Monday
    const intervals = opts.weekly[String(dow)] ?? [];
    if (!intervals.length) continue;
    const blocks = off.get(dayKey) ?? [];
    if (blocks.some((b) => b.fromMin == null || b.toMin == null)) continue; // whole day blocked
    const dayStartMs = midnightUtc - BAKU_OFFSET_MIN * MIN_MS;
    for (const iv of intervals) {
      for (let s = iv.from; s + len <= iv.to; s += len) {
        if (blocks.some((b) => s < (b.toMin as number) && s + len > (b.fromMin as number))) continue;
        const start = dayStartMs + s * MIN_MS;
        const end = start + len * MIN_MS;
        if (start < earliest) continue;
        if (busy.some(([bs, be]) => start < be && end > bs)) continue;
        out.push({ startsAt: new Date(start), endsAt: new Date(end) });
      }
    }
  }
  return out;
};

// ─── Storage ──────────────────────────────────────────────────────────

export const SETTING_KEY = 'officeVisitStaff';

export const readAvailability = async (userId: string) => {
  const row = await prisma.staffAvailability.findUnique({ where: { userId } });
  return {
    custom: !!row,
    weekly: row ? normalizeWeekly(row.weekly) : DEFAULT_WEEKLY,
    slotMinutes: row?.slotMinutes ?? DEFAULT_SLOT_MINUTES,
  };
};

export const saveAvailability = (userId: string, weekly: Weekly, slotMinutes: number) =>
  prisma.staffAvailability.upsert({
    where: { userId },
    create: { userId, weekly: weekly as unknown as Prisma.InputJsonValue, slotMinutes },
    update: { weekly: weekly as unknown as Prisma.InputJsonValue, slotMinutes },
  });

/** Blocks from today (Baku) on. */
export const listTimeOff = (userId: string) =>
  prisma.staffTimeOff.findMany({ where: { userId, day: { gte: bakuDayKey(new Date()) } }, orderBy: [{ day: 'asc' }, { fromMin: 'asc' }], take: 200 });

export const readResponsibleSetting = async (): Promise<string[]> => {
  const row = await prisma.setting.findUnique({ where: { key: SETTING_KEY } });
  const ids = (row?.value as { userIds?: unknown } | null)?.userIds;
  return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : [];
};

export const saveResponsibleSetting = (userIds: string[]) =>
  prisma.setting.upsert({ where: { key: SETTING_KEY }, create: { key: SETTING_KEY, value: { userIds } }, update: { value: { userIds } } });

/**
 * Staff who receive office visits: the admin-chosen ones; else everyone who saved an availability schedule;
 * else the oldest admin (default schedule) so the client never sees an empty calendar.
 */
export const responsibleStaffIds = async (db: Pick<typeof prisma, 'user' | 'staffAvailability' | 'setting'> = prisma): Promise<string[]> => {
  const staffRoles = ['STAFF', 'ADMIN', 'SUPER_ADMIN'] as const;
  const chosen = await readResponsibleSetting();
  if (chosen.length) {
    const rows = await db.user.findMany({ where: { id: { in: chosen }, isActive: true, role: { in: [...staffRoles] } }, select: { id: true } });
    if (rows.length) return rows.map((r) => r.id);
  }
  const withSchedule = await db.staffAvailability.findMany({ select: { userId: true } });
  if (withSchedule.length) {
    const rows = await db.user.findMany({ where: { id: { in: withSchedule.map((r) => r.userId) }, isActive: true, role: { in: [...staffRoles] } }, select: { id: true } });
    if (rows.length) return rows.map((r) => r.id);
  }
  const fallback = await db.user.findFirst({ where: { isActive: true, role: { in: ['ADMIN', 'SUPER_ADMIN'] } }, orderBy: { createdAt: 'asc' }, select: { id: true } });
  return fallback ? [fallback.id] : [];
};

/** Free generated slots per responsible staff member for the next 21 days. */
export const virtualOfficeSlots = async (now = new Date(), minNoticeMs = 0, staffIds?: string[]) => {
  const ids = staffIds ?? (await responsibleStaffIds());
  if (!ids.length) return [] as (VirtualSlot & { staffId: string })[];
  const from = new Date(now.getTime() - DAY_MS);
  const to = new Date(now.getTime() + (AVAILABILITY_DAYS + 1) * DAY_MS);
  const [avail, offs, booked] = await Promise.all([
    prisma.staffAvailability.findMany({ where: { userId: { in: ids } } }),
    prisma.staffTimeOff.findMany({ where: { userId: { in: ids }, day: { gte: bakuDayKey(now) } } }),
    prisma.consultationSlot.findMany({
      where: { staffId: { in: ids }, startsAt: { gte: from, lte: to }, booking: { is: { status: { in: ['BOOKED', 'DONE', 'NO_SHOW'] } } } },
      select: { staffId: true, startsAt: true, endsAt: true },
    }),
  ]);
  const out: (VirtualSlot & { staffId: string })[] = [];
  for (const id of ids) {
    const a = avail.find((x) => x.userId === id);
    const slots = generateSlots({
      weekly: a ? normalizeWeekly(a.weekly) : DEFAULT_WEEKLY,
      slotMinutes: a?.slotMinutes ?? DEFAULT_SLOT_MINUTES,
      timeOff: offs.filter((o) => o.userId === id),
      busy: booked.filter((b) => b.staffId === id),
      now,
      minNoticeMs,
    });
    for (const s of slots) out.push({ ...s, staffId: id });
  }
  return out.sort((x, y) => x.startsAt.getTime() - y.startsAt.getTime());
};

/** Virtual slot id: "v:<staffId>:<start epoch minutes>". */
export const virtualSlotId = (staffId: string, startsAt: Date) => `v:${staffId}:${Math.round(startsAt.getTime() / MIN_MS)}`;
export const parseVirtualSlotId = (id: string) => {
  const m = /^v:([^:]{1,60}):(\d{1,10})$/.exec(id);
  return m ? { staffId: m[1] as string, startsAt: new Date(Number(m[2]) * MIN_MS) } : null;
};
