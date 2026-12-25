import { describe, expect, it } from 'vitest';
import { anon, asClient, asStaff, asSuperAdmin } from '../helpers/api';
import { prisma, waitFor } from '../helpers/db';
import { uniq } from '../helpers/factories';
import { expectStatus } from '../helpers/workflow';
import { expireStale } from '../../src/lib/screenHelp/service.js';

const makeCase = async (clientId: string, assignedStaffId?: string) =>
  prisma.case.create({ data: { clientId, number: `TV-2026-${uniq('h')}`, profession: 'Pflegefachkraft', status: 'DOCUMENTS_PENDING', assignedStaffId: assignedStaffId ?? null } });

const offer = { type: 'offer', data: { type: 'offer', sdp: 'v=0\r\n' } };

describe('screen-share help sessions', () => {
  it('a client starts one open session; asking again returns it; only CLIENT may start', async () => {
    const client = await asClient();
    const first = expectStatus(await client.agent.post('/api/account/help-sessions').send({}), 201).body.session;
    expect(first.status).toBe('WAITING');
    const again = expectStatus(await client.agent.post('/api/account/help-sessions').send({}), 200).body.session;
    expect(again.id).toBe(first.id);
    expect(expectStatus(await client.agent.get('/api/account/help-sessions/current'), 200).body.session.id).toBe(first.id);
    expect(await prisma.helpSession.count({ where: { clientId: client.user.id } })).toBe(1);
    const staff = await asStaff();
    expectStatus(await staff.agent.post('/api/account/help-sessions').send({}), 403);
    expectStatus(await anon().post('/api/account/help-sessions').send({}), 401);
    await waitFor(async () => (await prisma.auditLog.count({ where: { action: 'HELP_SESSION_START', target: first.id } })) >= 1);
  });

  it("a client cannot attach another client's case", async () => {
    const owner = await asClient();
    const other = await asClient();
    const c = await makeCase(owner.user.id);
    expectStatus(await other.agent.post('/api/account/help-sessions').send({ caseId: c.id }), 404);
    expectStatus(await owner.agent.post('/api/account/help-sessions').send({ caseId: c.id }), 201);
  });

  it('staff outside the case scope neither see nor join the session (403 OUT_OF_SCOPE); staff in scope can', async () => {
    const sup = await asSuperAdmin();
    const inScope = await asStaff();
    const outScope = await asStaff();
    const client = await asClient();
    await makeCase(client.user.id, inScope.user.id);
    for (const s of [inScope, outScope]) expectStatus(await sup.agent.put(`/api/admin/access/scope/users/${s.user.id}`).send({ caseScope: 'ASSIGNED' }), 200);
    const id = expectStatus(await client.agent.post('/api/account/help-sessions').send({}), 201).body.session.id;

    const seenOut = expectStatus(await outScope.agent.get('/api/admin/screen-help'), 200).body;
    expect(seenOut.waiting.map((x: { id: string }) => x.id)).not.toContain(id);
    const joinOut = await outScope.agent.post(`/api/admin/screen-help/${id}/join`);
    expect(joinOut.status).toBe(403);
    expect(joinOut.body.error).toBe('OUT_OF_SCOPE');

    const seenIn = expectStatus(await inScope.agent.get('/api/admin/screen-help'), 200).body;
    expect(seenIn.waiting.map((x: { id: string }) => x.id)).toContain(id);
    expect(JSON.stringify(seenIn)).not.toContain(client.user.email);
    expectStatus(await inScope.agent.post(`/api/admin/screen-help/${id}/join`), 200);
    expect((await prisma.helpSession.findUniqueOrThrow({ where: { id } })).staffId).toBe(inScope.user.id);
    // a second staff member cannot take an already active session
    expectStatus(await sup.agent.post(`/api/admin/screen-help/${id}/join`), 409);
  });

  it('only the two participants can signal; direction and payload are validated; clients cannot use admin routes', async () => {
    const staff = await asStaff();
    const stranger = await asStaff();
    const client = await asClient();
    const otherClient = await asClient();
    const id = expectStatus(await client.agent.post('/api/account/help-sessions').send({}), 201).body.session.id;
    // not active yet
    expectStatus(await client.agent.post(`/api/account/help-sessions/${id}/signal`).send(offer), 409);
    expectStatus(await staff.agent.post(`/api/admin/screen-help/${id}/join`), 200);

    expectStatus(await client.agent.post(`/api/account/help-sessions/${id}/signal`).send(offer), 200);
    expectStatus(await staff.agent.post(`/api/admin/screen-help/${id}/signal`).send({ type: 'answer', data: { type: 'answer', sdp: 'v=0\r\n' } }), 200);
    expectStatus(await staff.agent.post(`/api/admin/screen-help/${id}/signal`).send({ type: 'candidate', data: { candidate: 'candidate:1 1 udp 1 1.1.1.1 1 typ host' } }), 200);
    // wrong direction: staff cannot send an offer, the client cannot send an answer
    expectStatus(await staff.agent.post(`/api/admin/screen-help/${id}/signal`).send(offer), 403);
    expectStatus(await client.agent.post(`/api/account/help-sessions/${id}/signal`).send({ type: 'answer', data: { sdp: 'x' } }), 403);
    // bad type, missing data, too large
    expectStatus(await client.agent.post(`/api/account/help-sessions/${id}/signal`).send({ type: 'control', data: {} }), 400);
    expectStatus(await client.agent.post(`/api/account/help-sessions/${id}/signal`).send({ type: 'offer' }), 400);
    const big = await client.agent.post(`/api/account/help-sessions/${id}/signal`).send({ type: 'offer', data: { sdp: 'x'.repeat(20000) } });
    expect(big.status).toBe(400);
    expect(big.body.error).toBe('SIGNAL_TOO_LARGE');
    // outsiders: another client and unrelated staff
    expectStatus(await otherClient.agent.post(`/api/account/help-sessions/${id}/signal`).send(offer), 404);
    expectStatus(await otherClient.agent.post(`/api/account/help-sessions/${id}/end`), 404);
    expectStatus(await stranger.agent.post(`/api/admin/screen-help/${id}/signal`).send({ type: 'candidate', data: {} }), 404);
    expectStatus(await stranger.agent.post(`/api/admin/screen-help/${id}/end`), 404);
    expectStatus(await client.agent.post(`/api/admin/screen-help/${id}/signal`).send({ type: 'end' }), 403);
    expect((await prisma.helpSession.findUniqueOrThrow({ where: { id } })).status).toBe('ACTIVE');
  });

  it('either side ends the session; afterwards signalling is refused', async () => {
    const staff = await asStaff();
    const client = await asClient();
    const id = expectStatus(await client.agent.post('/api/account/help-sessions').send({}), 201).body.session.id;
    expectStatus(await staff.agent.post(`/api/admin/screen-help/${id}/join`), 200);
    expectStatus(await client.agent.post(`/api/account/help-sessions/${id}/signal`).send({ type: 'end' }), 200);
    const row = await prisma.helpSession.findUniqueOrThrow({ where: { id } });
    expect(row.status).toBe('ENDED');
    expect(row.endedAt).not.toBeNull();
    expectStatus(await client.agent.post(`/api/account/help-sessions/${id}/signal`).send(offer), 409);
    expectStatus(await staff.agent.post(`/api/admin/screen-help/${id}/end`), 200); // idempotent
    expect(expectStatus(await client.agent.get('/api/account/help-sessions/current'), 200).body.session).toBeNull();
  });

  it('expired sessions are closed: waiting after 10 minutes, active after 60', async () => {
    const staff = await asStaff();
    const a = await asClient();
    const b = await asClient();
    const waitingId = expectStatus(await a.agent.post('/api/account/help-sessions').send({}), 201).body.session.id;
    const activeId = expectStatus(await b.agent.post('/api/account/help-sessions').send({}), 201).body.session.id;
    expectStatus(await staff.agent.post(`/api/admin/screen-help/${activeId}/join`), 200);
    await prisma.helpSession.update({ where: { id: waitingId }, data: { createdAt: new Date(Date.now() - 11 * 60 * 1000) } });
    await prisma.helpSession.update({ where: { id: activeId }, data: { startedAt: new Date(Date.now() - 61 * 60 * 1000) } });
    // expired but not yet swept: already invisible / unusable
    expect(expectStatus(await a.agent.get('/api/account/help-sessions/current'), 200).body.session).toBeNull();
    expectStatus(await a.agent.post(`/api/admin/screen-help/${waitingId}/join`), 403);
    expectStatus(await b.agent.post(`/api/account/help-sessions/${activeId}/signal`).send(offer), 409);
    expect(await expireStale()).toBeGreaterThanOrEqual(2);
    expect((await prisma.helpSession.findUniqueOrThrow({ where: { id: waitingId } })).status).toBe('ENDED');
    expect((await prisma.helpSession.findUniqueOrThrow({ where: { id: activeId } })).status).toBe('ENDED');
    // a new session can be started afterwards
    expectStatus(await a.agent.post('/api/account/help-sessions').send({}), 201);
  });
});

describe('screen-share help: staff notification', () => {
  it('the assigned staff member gets one in-app notification per session, linking to /admin/screen-help; asking again adds none', async () => {
    const assigned = await asStaff();
    const other = await asStaff();
    const client = await asClient();
    await makeCase(client.user.id, assigned.user.id);
    expectStatus(await client.agent.post('/api/account/help-sessions').send({}), 201);
    expectStatus(await client.agent.post('/api/account/help-sessions').send({}), 200);
    const mine = await prisma.notification.findMany({ where: { userId: assigned.user.id, type: 'HELP_SESSION' } });
    expect(mine).toHaveLength(1);
    expect(mine[0]!.link).toBe('/admin/screen-help');
    expect(await prisma.notification.count({ where: { userId: other.user.id, type: 'HELP_SESSION' } })).toBe(0);
  });

  it('without an assigned staff member the admins are notified', async () => {
    const sup = await asSuperAdmin();
    const client = await asClient();
    expectStatus(await client.agent.post('/api/account/help-sessions').send({}), 201);
    expect(await prisma.notification.count({ where: { userId: sup.user.id, type: 'HELP_SESSION' } })).toBe(1);
  });
});
