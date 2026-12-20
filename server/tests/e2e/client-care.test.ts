import { beforeEach, describe, expect, it } from 'vitest';
import { anon, asAdmin, asClient, asStaff, ORIGIN, type Actor } from '../helpers/api';
import { prisma } from '../helpers/db';
import { createCaseVia, expectStatus } from '../helpers/workflow';
import { subscribe, type RealtimeEvent } from '../../src/lib/messaging/realtime.js';
import { resetPublicAiGuards } from '../../src/lib/publicAi/guard.js';
import { runGreetings } from '../../src/lib/greetings/service.js';

/**
 * Live chat plus (read receipts, transfer / assign, transcript to the client's case, access of visitor vs client vs
 * staff), self-study progress (/api/learning-progress) and the automatic greetings job (idempotent per year).
 */

const ALL_DAY = { days: [0, 1, 2, 3, 4, 5, 6], from: '00:00', to: '24:00' };
const configure = async (admin: Actor) =>
  expectStatus(
    await admin.agent.put('/api/calls/settings').send({
      provider: 'fake',
      callerId: '+4930123456',
      recording: false,
      recordingNotice: { az: 'Zəng yazılır.', de: 'Das Gespräch wird aufgezeichnet.', en: 'This call is recorded.', ru: 'Звонок записывается.' },
      webhookBaseUrl: 'https://api.example.test',
      inboundForwardTo: '',
      officeHours: ALL_DAY,
      twilio: { accountSid: '' },
      sipgate: { tokenId: '', deviceId: '', allowedIps: [] },
    }),
    200,
  );
const online = (userId: string) => {
  const events: RealtimeEvent[] = [];
  const off = subscribe(userId, (ev) => events.push(ev));
  return { events, off };
};

beforeEach(() => resetPublicAiGuards());

describe('live chat plus', () => {
  it('visitor vs client vs staff: staff routes need staff, visitor routes need the chat token', async () => {
    const admin = await asAdmin();
    await configure(admin);
    const staff = await asStaff({ firstName: 'Aynur' });
    const bus = online(staff.user.id);
    const client = await asClient();
    // A signed-in client starts from the cabinet: the chat is linked to the client.
    const started = expectStatus(await client.agent.post('/api/livechat').set('Origin', ORIGIN).send({ lang: 'az', message: 'Salam' }), 201);
    const { token, chat } = started.body as { token: string; chat: { id: string } };
    expect((await prisma.liveChat.findUniqueOrThrow({ where: { id: chat.id } })).clientId).toBe(client.user.id);

    // Staff API: anonymous and client → refused.
    expect((await anon().get('/api/livechat/staff/queue')).status).toBe(401);
    expect((await client.agent.get('/api/livechat/staff/queue')).status).toBe(403);
    expect((await client.agent.post(`/api/livechat/staff/${chat.id}/accept`)).status).toBe(403);
    expect((await client.agent.get('/api/livechat/staff/agents')).status).toBe(403);
    // Visitor API without / with a wrong token → refused, even for the signed-in client.
    expect((await client.agent.get(`/api/livechat/${chat.id}`)).status).toBe(403);
    expect((await anon().post(`/api/livechat/${chat.id}/read`).set('x-livechat-token', `${chat.id}.nope`)).status).toBe(403);
    expectStatus(await anon().get(`/api/livechat/${chat.id}`).set('x-livechat-token', token), 200);

    const agents = expectStatus(await staff.agent.get('/api/livechat/staff/agents'), 200).body.agents as { id: string; online: boolean }[];
    expect(agents.find((a) => a.id === staff.user.id)?.online).toBe(true);
    bus.off();
  });

  it('read receipts both ways, transfer by the owner, assign only by ADMIN+, transcript saved to the case', async () => {
    const admin = await asAdmin();
    await configure(admin);
    const aynur = await asStaff({ firstName: 'Aynur' });
    const rauf = await asStaff({ firstName: 'Rauf' });
    const b1 = online(aynur.user.id);
    const b2 = online(rauf.user.id);
    const client = await asClient();
    const kase = await createCaseVia(client.agent);
    const { token, chat } = expectStatus(await client.agent.post('/api/livechat').set('Origin', ORIGIN).send({ lang: 'az', message: 'Sənədlər haqqında sualım var' }), 201).body as { token: string; chat: { id: string } };

    // WAITING: a plain colleague cannot assign it to someone else; an admin can.
    expect((await aynur.agent.post(`/api/livechat/staff/${chat.id}/transfer`).send({ staffId: rauf.user.id })).status).toBe(403);
    const assigned = expectStatus(await admin.agent.post(`/api/livechat/staff/${chat.id}/transfer`).send({ staffId: aynur.user.id }), 200).body.chat;
    expect(assigned).toMatchObject({ status: 'ACTIVE', staff: { id: aynur.user.id } });
    expect(b1.events.some((e) => e.type === 'livechat.queue' && e.payload.change === 'assigned' && e.payload.staffId === aynur.user.id)).toBe(true);

    // Unread (visitor messages after the accept) → read receipt.
    expectStatus(await anon().post(`/api/livechat/${chat.id}/messages`).set('x-livechat-token', token).send({ body: 'Bir sual da var' }), 201);
    let queue = expectStatus(await aynur.agent.get('/api/livechat/staff/queue'), 200).body.chats as { id: string; unread: number }[];
    expect(queue.find((c) => c.id === chat.id)?.unread).toBe(1);
    expect((await rauf.agent.post(`/api/livechat/staff/${chat.id}/read`)).status).toBe(204); // not the owner: ignored
    expect((await prisma.liveChat.findUniqueOrThrow({ where: { id: chat.id } })).staffReadAt).toBeNull();
    expect((await aynur.agent.post(`/api/livechat/staff/${chat.id}/read`)).status).toBe(204);
    queue = expectStatus(await aynur.agent.get('/api/livechat/staff/queue'), 200).body.chats;
    expect(queue.find((c) => c.id === chat.id)?.unread).toBe(0);
    expect(expectStatus(await anon().get(`/api/livechat/${chat.id}`).set('x-livechat-token', token), 200).body.chat.staffReadAt).toBeTruthy();

    expectStatus(await aynur.agent.post(`/api/livechat/staff/${chat.id}/messages`).send({ body: 'Buyurun' }), 201);
    expect((await anon().post(`/api/livechat/${chat.id}/read`).set('x-livechat-token', token)).status).toBe(204);
    expect(b1.events.some((e) => e.type === 'livechat.read' && e.payload.who === 'VISITOR')).toBe(true);

    // Transfer: not the owner → 403; the owner → Rauf.
    expect((await rauf.agent.post(`/api/livechat/staff/${chat.id}/transfer`).send({ staffId: rauf.user.id })).status).toBe(403);
    expect((await aynur.agent.post(`/api/livechat/staff/${chat.id}/transfer`).send({ staffId: client.user.id })).status).toBe(404);
    expectStatus(await aynur.agent.post(`/api/livechat/staff/${chat.id}/transfer`).send({ staffId: rauf.user.id }), 200);
    expect((await aynur.agent.post(`/api/livechat/staff/${chat.id}/messages`).send({ body: 'x' })).status).toBe(403);
    expectStatus(await rauf.agent.post(`/api/livechat/staff/${chat.id}/messages`).send({ body: 'Mən davam edirəm' }), 201);

    // Spam: the same text a third time in a row is refused.
    for (let i = 0; i < 2; i += 1) expectStatus(await anon().post(`/api/livechat/${chat.id}/messages`).set('x-livechat-token', token).send({ body: 'tez cavab' }), 201);
    expect((await anon().post(`/api/livechat/${chat.id}/messages`).set('x-livechat-token', token).send({ body: 'tez cavab' })).status).toBe(409);

    // Close → transcript as an internal case event, once.
    expectStatus(await rauf.agent.post(`/api/livechat/staff/${chat.id}/close`), 200);
    expectStatus(await rauf.agent.post(`/api/livechat/staff/${chat.id}/close`), 200);
    const events = await prisma.caseEvent.findMany({ where: { caseId: kase.id, type: 'LIVECHAT_TRANSCRIPT' } });
    expect(events).toHaveLength(1);
    expect(events[0].visibleToClient).toBe(false);
    expect(events[0].note).toContain('Mən davam edirəm');
    b1.off();
    b2.off();
  });
});

describe('learning progress', () => {
  it('own rows only, best score kept, staff refused', async () => {
    const a = await asClient();
    const b = await asClient();
    const staff = await asStaff();
    expect((await anon().get('/api/learning-progress/german')).status).toBe(401);
    expect((await staff.agent.get('/api/learning-progress/german')).status).toBe(403);
    expect((await a.agent.get('/api/learning-progress/nope')).status).toBe(404);
    expect((await a.agent.put('/api/learning-progress/german/Bad%20Id').send({})).status).toBe(400);
    expectStatus(await a.agent.put('/api/learning-progress/german/quiz:a1-greetings').send({ score: 6, max: 7 }), 200);
    const worse = expectStatus(await a.agent.put('/api/learning-progress/german/quiz:a1-greetings').send({ score: 3, max: 7 }), 200).body.item;
    expect(worse).toMatchObject({ score: 6, max: 7 });
    expect(expectStatus(await b.agent.get('/api/learning-progress/german'), 200).body.items).toHaveLength(0);
    expect((await a.agent.delete('/api/learning-progress/german/quiz:a1-greetings')).status).toBe(204);
    expect(expectStatus(await a.agent.get('/api/learning-progress/german'), 200).body.items).toHaveLength(0);
  });
});

describe('automatic greetings', () => {
  it('birthday once per year, opt-out respected, the day scan runs once', async () => {
    const now = new Date('2027-03-14T06:00:00Z'); // 10:00 Baku
    const yes = await asClient();
    const no = await asClient();
    await prisma.user.update({ where: { id: yes.user.id }, data: { birthDate: new Date('1995-03-14T00:00:00Z'), locale: 'de' } });
    await prisma.user.update({ where: { id: no.user.id }, data: { birthDate: new Date('1995-03-14T00:00:00Z'), greetingsOptIn: false } });

    expect(await runGreetings(new Date('2027-03-14T04:00:00Z'))).toMatchObject({ skipped: 'before-window' });
    expect(await runGreetings(now)).toMatchObject({ birthday: 1 });
    expect(await runGreetings(now)).toMatchObject({ skipped: 'done-today', birthday: 0 });
    expect(await runGreetings(now, { force: true })).toMatchObject({ birthday: 0 }); // (forced past the day key) the per-year key still holds
    await prisma.reminderLog.deleteMany({ where: { key: { startsWith: 'greeting-run:' } } });
    expect(await runGreetings(now)).toMatchObject({ birthday: 0 });

    const notes = await prisma.notification.findMany({ where: { type: 'GREETING' } });
    expect(notes).toHaveLength(1);
    expect(notes[0].userId).toBe(yes.user.id);
    expect(notes[0].title).toContain('Geburtstag');
    // Opt-out from the profile
    expectStatus(await yes.agent.patch('/api/auth/me').send({ greetingsOptIn: false }), 200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: yes.user.id } })).greetingsOptIn).toBe(false);
  });

  it('visa anniversary after one year and first work day', async () => {
    const client = await asClient();
    const kase = await createCaseVia(client.agent);
    await prisma.case.update({ where: { id: kase.id }, data: { status: 'APPROVED', closedAt: new Date('2026-05-11T08:00:00Z') } });
    const r = await runGreetings(new Date('2027-05-11T06:00:00Z'));
    expect(r.visa).toBe(1);
    await prisma.employmentContract.create({ data: { caseId: kase.id, employerName: 'Muster GmbH', startDate: new Date('2027-06-01T00:00:00Z') } });
    expect((await runGreetings(new Date('2027-06-01T06:00:00Z'))).work).toBe(1);
    expect((await runGreetings(new Date('2027-06-01T07:00:00Z'))).skipped).toBe('done-today');
  });
});
