import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, asAdmin, asClient, asStaff, asSuperAdmin, ORIGIN } from '../helpers/api';
import { createClient, TEST_PASSWORD } from '../helpers/factories';
import { prisma } from '../helpers/db';
import { createCaseVia, expectStatus } from '../helpers/workflow';
import { issueSession } from '../../src/middleware/auth.js';
import { loadWeeklyExtras } from '../../src/lib/weeklyReport/extras.js';
import { reportWeek } from '../../src/lib/weeklyReport/kpis.js';
import { scanAllDuplicates } from '../../src/lib/duplicates/detect.js';
import { pairNoticeKey } from '../../src/lib/duplicates/notify.js';

// Ops gaps: Session.country + Monday report "Admin girişləri", delayed cases on the workload board, high-score
// duplicate notices and the contact-match warning, job alert city, site explainer videos, home counter "since" label.

const DAY = 24 * 60 * 60 * 1000;

describe('Session country and the Monday report extras', () => {
  it('stores cf-ipcountry on a new session (Cloudflare), null without it', async () => {
    const c = await createClient();
    const res = await request(app).post('/api/auth/login').set('Origin', ORIGIN).set('cf-ipcountry', 'az').send({ email: c.user.email, password: TEST_PASSWORD });
    expect(res.status).toBe(200);
    const s = await prisma.session.findFirst({ where: { userId: c.user.id, country: { not: null } }, orderBy: { createdAt: 'desc' } });
    expect(s?.country).toBe('AZ');
    expect((await prisma.session.findFirst({ where: { userId: c.user.id, country: null } }))).not.toBeNull(); // the factory session
  });

  it('lists staff sign-ins with masked IPs, marks a new IP, counts failed logins and open alerts', async () => {
    const now = new Date();
    const staff = await asStaff({ firstName: 'Nigar', lastName: 'Staff' });
    const client = await asClient();
    await prisma.session.create({ data: { userId: staff.user.id, client: 'web', ip: '10.1.2.3', createdAt: new Date(now.getTime() - 30 * DAY), expiresAt: new Date(now.getTime() + DAY) } });
    await issueSession(staff.user.id, { client: 'web', ip: '203.0.113.9', country: 'NL' });
    await issueSession(client.user.id, { client: 'web', ip: '198.51.100.1' });
    await prisma.auditLog.create({ data: { action: 'LOGIN_FAILED', target: `user:${staff.user.id}`, ip: '192.0.2.5' } });
    await prisma.securityAlert.create({ data: { rule: 'newIpLogin', severity: 'HIGH', fingerprint: `newIpLogin:${staff.user.id}`, userId: staff.user.id, ip: '203.0.113.9', facts: {}, eventIds: [] } });

    const x = await loadWeeklyExtras(reportWeek(now), new Date(Date.now() + 1000), 'en'); // the sessions above are stamped by the database
    const row = x.logins.rows.find((r) => r.userId === staff.user.id)!;
    expect(row).toBeTruthy();
    expect(row.suspicious).toBe(true);
    expect(row.newIps).toEqual(['203.0.x.x']);
    expect(row.countries).toEqual(['NL']);
    expect(x.logins.rows.some((r) => r.userId === client.user.id)).toBe(false); // clients are not listed
    expect(x.logins.failed).toBeGreaterThanOrEqual(1);
    expect(x.alerts.find((a) => a.ip === '203.0.x.x')?.suspicious).toBe(true);
    expect(JSON.stringify(x)).not.toContain('203.0.113.9');
  });
});

describe('workload: delayed cases', () => {
  it('counts open cases 3+ days in one status per staff member and lists them (own row for STAFF)', async () => {
    const admin = await asAdmin();
    const staff = await asStaff();
    const other = await asStaff();
    const c = await asClient();
    const kase = await createCaseVia(c.agent);
    await prisma.case.update({ where: { id: kase.id }, data: { assignedStaffId: staff.user.id, createdAt: new Date(Date.now() - 10 * DAY) } });
    await prisma.caseEvent.updateMany({ where: { caseId: kase.id }, data: { createdAt: new Date(Date.now() - 10 * DAY) } });

    const board = expectStatus(await admin.agent.get('/api/admin/workload'), 200).body;
    expect(board.rows.find((r: { id: string }) => r.id === staff.user.id).delayed).toBe(1);
    expect(board.totals.delayed).toBeGreaterThanOrEqual(1);
    const list = expectStatus(await admin.agent.get(`/api/admin/workload/delayed/${staff.user.id}`), 200).body.cases;
    expect(list.map((x: { id: string }) => x.id)).toEqual([kase.id]);
    expect(list[0].daysInStatus).toBeGreaterThanOrEqual(3);

    expect((await staff.agent.get(`/api/admin/workload/delayed/${staff.user.id}`)).status).toBe(200);
    expect((await other.agent.get(`/api/admin/workload/delayed/${staff.user.id}`)).status).toBe(404);
  });
});

describe('duplicates: high-score notice and contact match', () => {
  it('notifies admins once per new pair with score >= 90', async () => {
    const admin = await asAdmin();
    const a = await asClient();
    const b = await asClient();
    await prisma.user.update({ where: { id: a.user.id }, data: { passportNumber: 'C11112222' } });
    await prisma.user.update({ where: { id: b.user.id }, data: { passportNumber: 'C11112222' } });
    await scanAllDuplicates();
    await scanAllDuplicates();
    const notes = await prisma.notification.findMany({ where: { userId: admin.user.id, type: 'DUPLICATE_PAIR' } });
    expect(notes).toHaveLength(1);
    expect(notes[0]!.link).toContain('/admin/duplicates?a=');
    const [x, y] = a.user.id < b.user.id ? [a.user.id, b.user.id] : [b.user.id, a.user.id];
    expect(await prisma.reminderLog.count({ where: { key: pairNoticeKey(x, y) } })).toBe(1);
    expect(await prisma.notification.count({ where: { userId: { in: [a.user.id, b.user.id] }, type: 'DUPLICATE_PAIR' } })).toBe(0); // never the client
  });

  it('warns staff when an e-mail / phone belongs to another client; clients cannot ask', async () => {
    const staff = await asStaff();
    const c = await asClient({ phone: '+994 50 765 43 21' });
    const r = expectStatus(await staff.agent.get('/api/admin/clients/match').query({ phone: '050 765 43 21' }), 200).body;
    expect(r.total).toBe(1);
    expect(r.items[0]).toMatchObject({ id: c.user.id, by: ['PHONE'] });
    expect(expectStatus(await staff.agent.get('/api/admin/clients/match').query({ email: c.user.email.toUpperCase() }), 200).body.items[0].by).toEqual(['EMAIL']);
    expect(expectStatus(await staff.agent.get('/api/admin/clients/match').query({ email: c.user.email, exclude: c.user.id }), 200).body.total).toBe(0);
    expect((await c.agent.get('/api/admin/clients/match').query({ phone: '050 765 43 21' })).status).toBe(403);
  });
});

describe('job alerts: optional city', () => {
  it('a signed-in client saves a profession alert with a city, clears it to "any"', async () => {
    const c = await asClient();
    const created = expectStatus(await c.agent.post('/api/job-alerts/mine').send({ professions: ['truck_driver'], city: 'Bayern' }), 201).body.alert;
    expect(created.city).toBe('Bayern');
    expect(created.waitlist).toBe(false);
    const cleared = expectStatus(await c.agent.patch(`/api/job-alerts/mine/${created.id}`).send({ city: '' }), 200).body.alert;
    expect(cleared.city).toBeNull();
  });
});

describe('site explainer videos and home counter label', () => {
  it('validates the setting and serves only valid videos publicly', async () => {
    const admin = await asAdmin();
    const title = { az: 'Necə işləyirik', de: '', en: '', ru: '' };
    expect((await admin.agent.put('/api/admin/settings/siteVideos').send({ value: { howWeWork: { url: 'https://evil.example/v.mp4', title } } })).status).toBe(400);
    expectStatus(await admin.agent.put('/api/admin/settings/siteVideos').send({ value: { howWeWork: { url: 'https://youtu.be/dQw4w9WgXcQ', posterUrl: '', title }, documents: null } }), 200);
    const content = expectStatus(await request(app).get('/api/public/content'), 200).body;
    expect(content.settings.siteVideos).toEqual({ howWeWork: { url: 'https://youtu.be/dQw4w9WgXcQ', posterUrl: null, title } });
  });

  it('home stats carry the "since" year only with a real placed figure', async () => {
    const sup = await asSuperAdmin();
    const map = expectStatus(await sup.agent.get('/api/admin/growth/map'), 200).body.settings;
    expectStatus(await sup.agent.put('/api/admin/growth/map/settings').send({ ...map, sinceYear: 2019 }), 200);
    const stats = expectStatus(await request(app).get('/api/growth/home-stats'), 200).body;
    expect(stats.placed === null ? stats.sinceYear === undefined : stats.sinceYear === 2019).toBe(true);
  });
});
