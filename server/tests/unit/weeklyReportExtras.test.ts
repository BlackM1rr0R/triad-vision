import { describe, expect, it } from 'vitest';
import { fmtMoney, isSuspiciousAlert, summarizeLogins, summarizePayments, type SessionLite, type WeeklyExtras } from '../../src/lib/weeklyReport/extras.js';
import { buildWeeklyReportPdf, emailSummary } from '../../src/lib/weeklyReport/pdf.js';
import type { Kpis } from '../../src/lib/weeklyReport/kpis.js';

const s = (userId: string, ip: string | null, at: string, extra: Partial<SessionLite> = {}): SessionLite => ({ userId, ip, createdAt: new Date(at), authMethod: null, country: null, client: 'web', ...extra });

const users = new Map([
  ['a', { name: 'Aysel Admin', role: 'ADMIN' as const }],
  ['b', { name: 'Bahruz Staff', role: 'STAFF' as const }],
  ['n', { name: 'New Person', role: 'STAFF' as const }],
]);

describe('weekly report extras: login summary', () => {
  it('groups sign-ins per user with count, last time, masked distinct IPs, methods and countries', () => {
    const rows = summarizeLogins(
      [
        s('b', '85.132.10.20', '2026-11-17T08:00:00Z', { country: 'AZ' }),
        s('b', '85.132.10.20', '2026-11-19T08:00:00Z', { authMethod: 'passkey', country: 'AZ' }),
        s('b', '85.132.99.1', '2026-11-18T08:00:00Z', { client: 'mobile' }),
      ],
      users,
      new Map([['b', new Set(['85.132.10.20', '85.132.99.1'])]]),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: 'Bahruz Staff', count: 3, ips: ['85.132.x.x'], newIps: [], countries: ['AZ'], suspicious: false });
    expect(rows[0]!.lastAt.toISOString()).toBe('2026-11-19T08:00:00.000Z');
    expect(rows[0]!.methods).toEqual(['passkey/web', 'password/mobile', 'password/web']);
  });

  it('marks a sign-in from an IP the user never used before; a first-ever login is not suspicious', () => {
    const rows = summarizeLogins(
      [s('a', '10.0.0.1', '2026-11-17T08:00:00Z'), s('a', '203.0.113.7', '2026-11-18T03:00:00Z', { country: 'NL' }), s('n', '198.51.100.2', '2026-11-18T09:00:00Z')],
      users,
      new Map([['a', new Set(['10.0.0.1'])]]),
    );
    const a = rows.find((r) => r.userId === 'a')!;
    expect(a.suspicious).toBe(true);
    expect(a.newIps).toEqual(['203.0.x.x']);
    expect(rows[0]!.userId).toBe('a'); // suspicious first
    expect(rows.find((r) => r.userId === 'n')!.suspicious).toBe(false);
  });

  it('ignores sessions of users that are not staff (not in the user map)', () => {
    expect(summarizeLogins([s('client-1', '1.2.3.4', '2026-11-17T08:00:00Z')], users, new Map())).toEqual([]);
  });
});

describe('weekly report extras: payments and alerts', () => {
  it('sums payments per currency', () => {
    const p = summarizePayments([
      { amountCents: 50000, currency: 'AZN' },
      { amountCents: 120000, currency: 'EUR' },
      { amountCents: 30000, currency: 'AZN' },
    ]);
    expect(p).toEqual({ count: 3, byCurrency: { AZN: 80000, EUR: 120000 } });
    expect(fmtMoney(p.byCurrency)).toBe('800,00 AZN · 1.200,00 EUR');
    expect(fmtMoney({})).toBe('0');
  });

  it('HIGH and MEDIUM alerts are suspicious', () => {
    expect(isSuspiciousAlert('HIGH')).toBe(true);
    expect(isSuspiciousAlert('MEDIUM')).toBe(true);
    expect(isSuspiciousAlert('LOW')).toBe(false);
  });
});

describe('weekly report extras: e-mail summary', () => {
  const current: Kpis = { registrations: 4, cases: 2, documents: 9, contracts: 1, visas: 3, revenueCents: 0 };
  const extras: WeeklyExtras = {
    delayed: { days: 3, count: 5, items: [] },
    payments: { count: 2, byCurrency: { EUR: 150000 } },
    logins: {
      days: 7,
      total: 6,
      failed: 4,
      failedIps: 2,
      rows: [{ userId: 'a', name: 'Aysel Admin', role: 'ADMIN', count: 6, lastAt: new Date(), ips: ['85.132.x.x', '203.0.x.x'], newIps: ['203.0.x.x'], methods: ['password/web'], countries: ['NL'], suspicious: true }],
    },
    alerts: [
      { title: 'New network', severity: 'HIGH', hits: 2, lastSeenAt: new Date(), ip: '203.0.x.x', suspicious: true },
      { title: 'Low thing', severity: 'LOW', hits: 1, lastSeenAt: new Date(), ip: null, suspicious: false },
    ],
  };

  it('lists the figures and flags suspicious items, never a full IP', () => {
    const text = emailSummary(current, extras, 'en');
    expect(text).toContain('Visas approved this week: 3');
    expect(text).toContain('Payments received (recorded, not voided): 2 · 1.500,00 EUR');
    expect(text).toContain('Delayed cases (3+): 5');
    expect(text).toContain('Failed sign-in attempts: 4 (2 distinct IPs)');
    expect(text).toContain('Open security alerts: 2');
    expect(text).toContain('! Aysel Admin: new IP 203.0.x.x (NL)');
    expect(text).toContain('! SUSPICIOUS: New network (high) · 203.0.x.x');
    expect(text).not.toContain('Low thing');
    expect(text).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
  });

  it('has Azerbaijani wording', () => {
    const text = emailSummary(current, extras, 'az');
    expect(text).toContain('Bu həftə təsdiqlənən vizalar: 3');
    expect(text).toContain('Gecikən müraciətlər (3+): 5');
  });

  it('the PDF builds with the extra sections in every language', async () => {
    for (const lang of ['az', 'de', 'en', 'ru'] as const) {
      const pdf = await buildWeeklyReportPdf({ weekKey: '2026-W47', start: new Date('2026-11-15T23:00:00Z'), end: new Date('2026-11-22T23:00:00Z'), current, previous: current, lang, brandName: 'Triad Vision', extras: { ...extras, delayed: { days: 3, count: 1, items: [{ number: 'TV-1', status: 'DOCUMENTS_REVIEW', staff: null, days: 5 }] } } });
      expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
    }
  });
});
