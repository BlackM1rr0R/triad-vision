import type { CaseStatus, Role } from '@prisma/client';
import { prisma } from '../../db.js';
import { delayedCaseWhere, OVERDUE_DAYS } from '../caseDelay.js';
import { maskIp } from '../aiMgmt/security/alerts.js';
import { FAILED_LOGIN_ACTIONS } from '../aiMgmt/security/rules.js';
import { alertTitle } from '../aiMgmt/security/texts.js';
import type { Lang } from '../reports/types.js';

/**
 * Extra sections of the Monday report (weeklyReport): delayed cases (the cases list rule, lib/caseDelay), payments
 * received in the report week, and "Admin girişləri" — staff / admin / super-admin sign-ins of the last 7 days
 * (Session rows), failed sign-ins and the open SecurityAlert rows (lib/aiMgmt/security). IPs are shortened
 * (85.132.x.x) everywhere here: the report goes out by e-mail; the full detail stays in /admin/security-alerts.
 * The pure builders (summarizeLogins, summarizePayments, emailSummary) are unit-tested.
 */

const DAY = 24 * 60 * 60 * 1000;
export const LOGIN_DAYS = 7;
export const DELAYED_TOP = 10;
const STAFF_ROLES: Role[] = ['STAFF', 'ADMIN', 'SUPER_ADMIN'];

export interface SessionLite {
  userId: string;
  ip: string | null;
  createdAt: Date;
  authMethod: string | null;
  country: string | null;
  client: string;
}

export interface LoginRow {
  userId: string;
  name: string;
  role: Role;
  count: number;
  lastAt: Date;
  /** Shortened IPs (85.132.x.x), distinct. */
  ips: string[];
  /** Shortened IPs never seen for this user before the window. */
  newIps: string[];
  methods: string[];
  countries: string[];
  /** A sign-in from an IP the user never used before (only when the user has earlier sign-ins). */
  suspicious: boolean;
}

const uniq = <T>(a: T[]) => [...new Set(a)];

/**
 * One row per staff user with sign-ins in the window. `knownIps`: the full IPs each user signed in from before the
 * window (a user without any earlier sign-in is not marked: a first login is not suspicious by itself).
 */
export const summarizeLogins = (sessions: SessionLite[], users: Map<string, { name: string; role: Role }>, knownIps: Map<string, Set<string>>): LoginRow[] => {
  const by = new Map<string, SessionLite[]>();
  for (const s of sessions) if (users.has(s.userId)) by.set(s.userId, [...(by.get(s.userId) ?? []), s]);
  const rows: LoginRow[] = [];
  for (const [userId, list] of by) {
    const u = users.get(userId)!;
    const known = knownIps.get(userId) ?? new Set<string>();
    const fullIps = uniq(list.map((s) => s.ip).filter((v): v is string => !!v));
    const fresh = fullIps.filter((ip) => !known.has(ip));
    rows.push({
      userId,
      name: u.name,
      role: u.role,
      count: list.length,
      lastAt: new Date(Math.max(...list.map((s) => s.createdAt.getTime()))),
      ips: uniq(fullIps.map((ip) => maskIp(ip) ?? ip)),
      newIps: uniq(fresh.map((ip) => maskIp(ip) ?? ip)),
      methods: uniq(list.map((s) => `${s.authMethod === 'passkey' ? 'passkey' : 'password'}/${s.client}`)).sort(),
      countries: uniq(list.map((s) => s.country).filter((v): v is string => !!v)).sort(),
      suspicious: fresh.length > 0 && known.size > 0,
    });
  }
  return rows.sort((a, b) => Number(b.suspicious) - Number(a.suspicious) || b.count - a.count || a.name.localeCompare(b.name));
};

export interface PaymentSummary {
  count: number;
  /** Cents per currency (EUR, AZN, …), voided payments excluded. */
  byCurrency: Record<string, number>;
}

export const summarizePayments = (rows: { amountCents: number; currency: string }[]): PaymentSummary => {
  const byCurrency: Record<string, number> = {};
  for (const r of rows) byCurrency[r.currency || 'EUR'] = (byCurrency[r.currency || 'EUR'] ?? 0) + r.amountCents;
  return { count: rows.length, byCurrency };
};

export const fmtMoney = (byCurrency: Record<string, number>) => {
  const parts = Object.entries(byCurrency)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([cur, cents]) => `${(cents / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`);
  return parts.length ? parts.join(' · ') : '0';
};

export interface DelayedItem {
  number: string;
  status: CaseStatus;
  staff: string | null;
  days: number;
}

export interface AlertRow {
  title: string;
  severity: string;
  hits: number;
  lastSeenAt: Date;
  ip: string | null;
  suspicious: boolean;
}

export interface WeeklyExtras {
  delayed: { days: number; count: number; items: DelayedItem[] };
  payments: PaymentSummary;
  logins: { days: number; rows: LoginRow[]; total: number; failed: number; failedIps: number };
  alerts: AlertRow[];
}

/** HIGH and MEDIUM open alerts are marked as suspicious in the report. */
export const isSuspiciousAlert = (severity: string) => severity === 'HIGH' || severity === 'MEDIUM';

const nameOf = (u: { firstName: string; lastName: string } | null | undefined) => (u ? `${u.firstName} ${u.lastName}`.trim() : null);

export const loadWeeklyExtras = async (week: { start: Date; end: Date }, now: Date, lang: Lang): Promise<WeeklyExtras> => {
  const since = new Date(now.getTime() - LOGIN_DAYS * DAY);
  const delayedWhere = delayedCaseWhere(now);
  const [delayedCount, delayedRows, payRows, sessions, failedRows, alerts] = await Promise.all([
    prisma.case.count({ where: delayedWhere }),
    prisma.case.findMany({
      where: delayedWhere,
      select: {
        number: true,
        status: true,
        createdAt: true,
        assignedStaff: { select: { firstName: true, lastName: true } },
        events: { where: { toStatus: { not: null } }, orderBy: { createdAt: 'desc' }, take: 1, select: { toStatus: true, createdAt: true } },
      },
      take: 500,
    }),
    prisma.clientPayment.findMany({ where: { voidedAt: null, paidAt: { gte: week.start, lt: week.end } }, select: { amountCents: true, currency: true } }),
    prisma.session.findMany({
      where: { createdAt: { gte: since, lte: now }, user: { role: { in: STAFF_ROLES } } },
      select: { userId: true, ip: true, createdAt: true, authMethod: true, country: true, client: true },
      take: 20_000,
    }),
    prisma.auditLog.findMany({ where: { action: { in: FAILED_LOGIN_ACTIONS }, createdAt: { gte: since, lte: now } }, select: { ip: true }, take: 50_000 }),
    prisma.securityAlert.findMany({ where: { status: 'OPEN' }, orderBy: { lastSeenAt: 'desc' }, take: 30, select: { rule: true, severity: true, hits: true, lastSeenAt: true, ip: true } }),
  ]);

  const userIds = uniq(sessions.map((s) => s.userId));
  const [users, earlier] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, firstName: true, lastName: true, role: true } }),
    userIds.length
      ? prisma.session.findMany({ where: { userId: { in: userIds }, createdAt: { lt: since }, ip: { not: null } }, select: { userId: true, ip: true }, distinct: ['userId', 'ip'], take: 50_000 })
      : Promise.resolve([] as { userId: string; ip: string | null }[]),
  ]);
  const userMap = new Map(users.map((u) => [u.id, { name: nameOf(u) ?? u.id, role: u.role }]));
  const known = new Map<string, Set<string>>();
  for (const e of earlier) if (e.ip) known.set(e.userId, (known.get(e.userId) ?? new Set()).add(e.ip));

  const delayedItems = delayedRows
    .map((c) => {
      const entered = c.events[0]?.toStatus === c.status ? c.events[0].createdAt : c.createdAt;
      return { number: c.number, status: c.status, staff: nameOf(c.assignedStaff), days: Math.floor((now.getTime() - entered.getTime()) / DAY) };
    })
    .sort((a, b) => b.days - a.days)
    .slice(0, DELAYED_TOP);

  return {
    delayed: { days: OVERDUE_DAYS, count: delayedCount, items: delayedItems },
    payments: summarizePayments(payRows),
    logins: {
      days: LOGIN_DAYS,
      rows: summarizeLogins(sessions, userMap, known),
      total: sessions.length,
      failed: failedRows.length,
      failedIps: uniq(failedRows.map((r) => r.ip).filter(Boolean)).length,
    },
    alerts: alerts.map((a) => ({ title: alertTitle(a.rule, lang), severity: a.severity, hits: a.hits, lastSeenAt: a.lastSeenAt, ip: maskIp(a.ip), suspicious: isSuspiciousAlert(a.severity) })),
  };
};
