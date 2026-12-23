import { describe, expect, it } from 'vitest';
import { anon, asAdmin, asClient, asStaff } from '../helpers/api';
import { prisma, waitFor } from '../helpers/db';
import { uniq } from '../helpers/factories';
import { expectStatus } from '../helpers/workflow';
import { createTvToken } from '../../src/lib/tvDisplay/tokens.js';
import { hashTrackToken } from '../../src/lib/familyTrack/logic.js';
import { hashTicketToken } from '../../src/lib/walkInQueue/logic.js';

const BAD_TOKEN = 'A'.repeat(43);
const tokenOf = (url: string) => url.split('/track/')[1]!;

const makeCase = async (clientId: string, status: 'DOCUMENTS_PENDING' | 'EMBASSY_REVIEW' | 'APPROVED' = 'EMBASSY_REVIEW') =>
  prisma.case.create({
    data: { clientId, number: `TV-2026-${uniq('f')}`, profession: 'Pflegefachkraft', status, appointmentAt: new Date('2027-02-03T08:30:00Z'), staffNote: 'secret staff note' },
  });

describe('family tracking link', () => {
  it('shows only first name, stage, progress and a day; never employer, case number, documents or appointment', async () => {
    const company = await prisma.company.create({ data: { name: `Secret Employer ${uniq('c')}` } });
    const client = await asClient({ firstName: 'Aysel', lastName: 'Məmmədova' });
    const c = await prisma.case.create({
      data: { clientId: client.user.id, number: `TV-2026-${uniq('f')}`, profession: 'Pflegefachkraft', status: 'APPOINTMENT_SCHEDULED', companyId: company.id, appointmentAt: new Date('2027-02-03T08:30:00Z'), staffNote: 'secret staff note' },
    });
    const created = await client.agent.post('/api/account/family-links').send({ caseId: c.id, label: 'Anam' });
    expectStatus(created, 201);
    const token = tokenOf(created.body.url);
    const stored = await prisma.familyTrackLink.findFirstOrThrow({ where: { caseId: c.id } });
    expect(stored.tokenHash).toBe(hashTrackToken(token));
    expect(JSON.stringify(stored)).not.toContain(token);

    const res = await anon().get(`/api/family-track/${token}`);
    expectStatus(res, 200);
    expect(res.body).toMatchObject({ firstName: 'Aysel', stage: 'APPOINTMENT' });
    expect(Object.keys(res.body).sort()).toEqual(['firstName', 'percent', 'stage', 'step', 'total', 'updatedOn']);
    const json = JSON.stringify(res.body);
    for (const secret of [c.number, 'Məmmədova', 'Secret Employer', 'secret staff note', '2027-02-03', 'document', 'company', 'email']) {
      expect(json).not.toContain(secret);
    }
    expect(res.headers['x-robots-tag']).toContain('noindex');
  });

  it('a bad token and a revoked link answer 404', async () => {
    expectStatus(await anon().get(`/api/family-track/${BAD_TOKEN}`), 404);
    expectStatus(await anon().get('/api/family-track/short'), 404);
    const client = await asClient();
    const c = await makeCase(client.user.id);
    const created = await client.agent.post('/api/account/family-links').send({ caseId: c.id, label: 'Qardaş' });
    const token = tokenOf(created.body.url);
    expectStatus(await anon().get(`/api/family-track/${token}`), 200);
    expectStatus(await client.agent.delete(`/api/account/family-links/${created.body.id}`), 200);
    expectStatus(await anon().get(`/api/family-track/${token}`), 404);
    await waitFor(async () => (await prisma.auditLog.count({ where: { action: 'FAMILY_LINK_REVOKE' } })) >= 1);
  });

  it('an expired link answers 404', async () => {
    const client = await asClient();
    const c = await makeCase(client.user.id);
    const created = await client.agent.post('/api/account/family-links').send({ caseId: c.id, label: 'Xala' });
    await prisma.familyTrackLink.update({ where: { id: created.body.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expectStatus(await anon().get(`/api/family-track/${tokenOf(created.body.url)}`), 404);
  });

  it('a client cannot create a link for another client\'s case; max 3 active per case; staff cannot use the client route', async () => {
    const owner = await asClient();
    const other = await asClient();
    const c = await makeCase(owner.user.id);
    expectStatus(await other.agent.post('/api/account/family-links').send({ caseId: c.id, label: 'Hack' }), 404);
    expect(await prisma.familyTrackLink.count({ where: { caseId: c.id } })).toBe(0);
    for (const label of ['A', 'B', 'C']) expectStatus(await owner.agent.post('/api/account/family-links').send({ caseId: c.id, label }), 201);
    expectStatus(await owner.agent.post('/api/account/family-links').send({ caseId: c.id, label: 'D' }), 409);
    const mine = await owner.agent.get('/api/account/family-links');
    expect(mine.body.items).toHaveLength(3);
    expect(JSON.stringify(mine.body)).not.toContain('tokenHash');
    // revoking somebody else's link is a 404 too
    expectStatus(await other.agent.delete(`/api/account/family-links/${mine.body.items[0].id}`), 404);
    const staff = await asStaff();
    expectStatus(await staff.agent.post('/api/account/family-links').send({ caseId: c.id, label: 'S' }), 403);
    expectStatus(await anon().post('/api/account/family-links').send({ caseId: c.id, label: 'S' }), 401);
    await waitFor(async () => (await prisma.auditLog.count({ where: { action: 'FAMILY_LINK_CREATE', target: { not: null } } })) >= 3);
  });

  it('links go with the case', async () => {
    const client = await asClient();
    const c = await makeCase(client.user.id);
    await client.agent.post('/api/account/family-links').send({ caseId: c.id, label: 'Ata' });
    await prisma.case.delete({ where: { id: c.id } });
    expect(await prisma.familyTrackLink.count({ where: { caseId: c.id } })).toBe(0);
  });
});

describe('walk-in queue', () => {
  it('issues numbered tickets, refuses a second open ticket for the same phone, ignores the honeypot', async () => {
    const phone = `+99450${Math.floor(1000000 + Math.random() * 8999999)}`;
    const first = await anon().post('/api/visit/tickets').send({ firstName: 'Nigar', phone });
    expectStatus(first, 201);
    expect(first.body).toMatchObject({ status: 'WAITING' });
    expect(typeof first.body.token).toBe('string');
    const row = await prisma.walkInTicket.findFirstOrThrow({ where: { phone } });
    expect(row.tokenHash).toBe(hashTicketToken(first.body.token));
    expectStatus(await anon().post('/api/visit/tickets').send({ firstName: 'Nigar', phone }), 409);
    const view = await anon().get(`/api/visit/tickets/${first.body.token}`);
    expectStatus(view, 200);
    expect(view.body.number).toBe(row.number);
    expectStatus(await anon().get(`/api/visit/tickets/${BAD_TOKEN}`), 404);
    expectStatus(await anon().post('/api/visit/tickets').send({ firstName: 'X', phone: '12' }), 400);

    const bot = `+99455${Math.floor(1000000 + Math.random() * 8999999)}`;
    expectStatus(await anon().post('/api/visit/tickets').send({ firstName: 'Bot', phone: bot, website: 'http://spam' }), 201);
    expect(await prisma.walkInTicket.count({ where: { phone: bot } })).toBe(0);
  });

  it('notifies the assigned staff member when a client arrives, and staff can call next / done', async () => {
    const staff = await asStaff();
    const client = await asClient({ firstName: 'Rəşad', phone: `+99451${Math.floor(1000000 + Math.random() * 8999999)}` });
    await prisma.case.create({ data: { clientId: client.user.id, number: `TV-2026-${uniq('q')}`, profession: 'Koch', status: 'DOCUMENTS_REVIEW', assignedStaffId: staff.user.id } });
    const res = await client.agent.post('/api/visit/tickets').send({});
    expectStatus(res, 201);
    const note = await waitFor(() => prisma.notification.findFirst({ where: { userId: staff.user.id, title: { contains: 'gəldi' } } }));
    expect(note.title).toBe(`Rəşad gəldi (növbə №${res.body.number})`);

    const list = await staff.agent.get('/api/admin/queue');
    expectStatus(list, 200);
    const item = list.body.items.find((i: { number: number }) => i.number === res.body.number);
    expect(item).toMatchObject({ firstName: 'Rəşad', isClient: true, status: 'WAITING' });
    expectStatus(await staff.agent.post(`/api/admin/queue/${item.id}/call`), 200);
    expect((await anon().get(`/api/visit/tickets/${res.body.token}`)).body.status).toBe('CALLED');
    expectStatus(await staff.agent.post(`/api/admin/queue/${item.id}/call`), 409);
    expectStatus(await staff.agent.post(`/api/admin/queue/${item.id}/done`), 200);
    expectStatus(await staff.agent.post(`/api/admin/queue/${item.id}/no-show`), 409);
    const qr = await staff.agent.get('/api/admin/queue/qr.svg');
    expectStatus(qr, 200);
    expect(qr.headers['content-type']).toContain('image/svg+xml');
  });

  it('a CLIENT or anonymous caller cannot use the admin queue routes', async () => {
    const client = await asClient();
    expectStatus(await client.agent.get('/api/admin/queue'), 403);
    expectStatus(await client.agent.post('/api/admin/queue/next'), 403);
    expectStatus(await client.agent.get('/api/admin/queue/qr.svg'), 403);
    expectStatus(await anon().get('/api/admin/queue'), 401);
  });
});

describe('office TV screen (existing /api/tv)', () => {
  it('a bad token is refused and the payload has no full last names', async () => {
    const admin = await asAdmin();
    expectStatus(await anon().get('/api/tv/data').set('Authorization', `Bearer tvd_${BAD_TOKEN}`), 401);
    const { token, row } = await createTvToken('Test TV', admin.user.id);
    const client = await asClient({ firstName: 'Vüsal', lastName: 'Hüseynzadəxyz' });
    await prisma.case.create({
      data: { clientId: client.user.id, number: `TV-2026-${uniq('t')}`, profession: 'Koch', status: 'APPROVED', decisionAt: new Date(), closedAt: new Date() },
    });
    const res = await anon().get('/api/tv/data').set('Authorization', `Bearer ${token}`);
    expectStatus(res, 200);
    const json = JSON.stringify(res.body);
    expect(json).not.toContain('Hüseynzadəxyz');
    expect(json).toContain('Vüsal');
    await prisma.tvDisplayToken.update({ where: { id: row.id }, data: { revokedAt: new Date() } });
    expectStatus(await anon().get('/api/tv/data').set('Authorization', `Bearer ${token}`), 401);
  });
});
