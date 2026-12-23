import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { anon, asAdmin, asClient } from '../helpers/api';
import { prisma } from '../helpers/db';
import { uniq } from '../helpers/factories';
import { expectStatus } from '../helpers/workflow';
import { hashLinkCode } from '../../src/lib/telegram/logic.js';

const SECRET = 'test_webhook_secret_1234567890';
const sent: { chat_id: string; text: string }[] = [];
const realFetch = globalThis.fetch;

beforeAll(() => {
  process.env.TELEGRAM_BOT_TOKEN = '123:test-token';
  process.env.TELEGRAM_BOT_USERNAME = 'triad_test_bot';
  process.env.TELEGRAM_WEBHOOK_SECRET = SECRET;
  // never reach api.telegram.org: record the messages instead
  vi.stubGlobal('fetch', async (input: unknown, init?: RequestInit) => {
    if (String(input).startsWith('https://api.telegram.org/')) {
      sent.push(JSON.parse(String(init?.body)));
      return new Response('{"ok":true}', { status: 200 });
    }
    return realFetch(input as string, init);
  });
});
afterAll(() => {
  vi.unstubAllGlobals();
  delete process.env.TELEGRAM_BOT_TOKEN;
  delete process.env.TELEGRAM_BOT_USERNAME;
  delete process.env.TELEGRAM_WEBHOOK_SECRET;
});

const hook = (body: unknown, opts: { secret?: string; header?: string | null } = {}) => {
  const t = anon().post(`/api/telegram/webhook/${opts.secret ?? SECRET}`);
  if (opts.header !== null) t.set('x-telegram-bot-api-secret-token', opts.header ?? SECRET);
  return t.send(body as object);
};
const msg = (chatId: number, text: string, type = 'private') => ({ update_id: 1, message: { chat: { id: chatId, type }, text } });
const lastTo = (chatId: number) => [...sent].reverse().find((m) => String(m.chat_id) === String(chatId));
const chatNo = () => 100_000 + Math.floor(Math.random() * 800_000_000);

describe('Telegram bot', () => {
  it('link card: code → /start links, /status shows only number + status, /stop unlinks', async () => {
    const client = await asClient({ locale: 'en' });
    const c = await prisma.case.create({ data: { clientId: client.user.id, number: `TV-2026-${uniq('t')}`, profession: 'Pflegefachkraft', status: 'CONTRACT_SENT', staffNote: 'secret staff note' } });
    expect((await client.agent.get('/api/account/telegram')).body).toMatchObject({ available: true, linked: false });
    const created = await client.agent.post('/api/account/telegram').send({});
    expectStatus(created, 201);
    expect(created.body.url).toMatch(/^https:\/\/t\.me\/triad_test_bot\?start=[A-Za-z0-9_-]{24,}$/);
    const code = created.body.url.split('start=')[1] as string;
    const stored = await prisma.telegramLink.findUniqueOrThrow({ where: { userId: client.user.id } });
    expect(stored.codeHash).toBe(hashLinkCode(code));
    expect(JSON.stringify(stored)).not.toContain(code);

    const chat = chatNo();
    expectStatus(await hook(msg(chat, `/start ${code}`)), 200);
    expect(lastTo(chat)?.text).toContain('linked');
    expect((await client.agent.get('/api/account/telegram')).body).toMatchObject({ linked: true });
    // the code is single use
    const other = chatNo();
    await hook(msg(other, `/start ${code}`));
    expect(lastTo(other)?.text).toContain('wrong or has expired');

    await hook(msg(chat, '/status'));
    const status = lastTo(chat)!.text;
    expect(status).toContain(c.number);
    expect(status).toContain('Contract waiting for your signature');
    expect(status).not.toContain('secret staff note');

    await hook(msg(chat, 'hello'));
    expect(lastTo(chat)?.text).toContain('/status');

    await hook(msg(chat, '/stop'));
    expect((await client.agent.get('/api/account/telegram')).body).toMatchObject({ linked: false });
  });

  it('an expired code does not link', async () => {
    const client = await asClient();
    const created = await client.agent.post('/api/account/telegram').send({});
    const code = created.body.url.split('start=')[1] as string;
    await prisma.telegramLink.update({ where: { userId: client.user.id }, data: { codeExpiresAt: new Date(Date.now() - 1000) } });
    const chat = chatNo();
    await hook(msg(chat, `/start ${code}`));
    expect((await client.agent.get('/api/account/telegram')).body.linked).toBe(false);
  });

  it('webhook: a wrong path secret or header answers 404; groups are ignored', async () => {
    expectStatus(await hook(msg(1, '/status'), { secret: 'nope' }), 404);
    expectStatus(await hook(msg(1, '/status'), { header: 'nope' }), 404);
    expectStatus(await hook(msg(1, '/status'), { header: null }), 404);
    const before = sent.length;
    expectStatus(await hook(msg(-100500, '/status', 'supergroup')), 200);
    expect(sent.length).toBe(before);
  });

  it('an in-app notification of a linked client is mirrored to Telegram; unlinked users get nothing', async () => {
    const client = await asClient({ locale: 'az' });
    const created = await client.agent.post('/api/account/telegram').send({});
    const chat = chatNo();
    await hook(msg(chat, `/start ${created.body.url.split('start=')[1]}`));
    const { notifyUser } = await import('../../src/lib/notifications.js');
    await notifyUser(client.user.id, { type: 'TEST', title: 'Salam başlıq', body: 'Salam mətn', link: '/account/mentors', email: false, push: false });
    await vi.waitFor(() => expect(lastTo(chat)?.text).toContain('Salam başlıq'));
    expect(lastTo(chat)?.text).toContain('/account/mentors');
    const bare = await asClient();
    const before = sent.length;
    await notifyUser(bare.user.id, { type: 'TEST', title: 'x', body: 'y', email: false, push: false });
    expect(sent.length).toBe(before);
  });

  it('only a CLIENT can use the card', async () => {
    const admin = await asAdmin();
    expectStatus(await admin.agent.post('/api/account/telegram').send({}), 403);
  });
});

const approvedCase = async (clientId: string) =>
  prisma.case.create({ data: { clientId, number: `TV-2026-${uniq('m')}`, profession: 'Pflegefachkraft', status: 'APPROVED' } });

const profile = { city: 'Hamburg', profession: 'Pflegefachkraft', bio: 'Hamburgda işləyirəm, sənədlərdə kömək edə bilərəm.', contactKind: 'TELEGRAM', contactValue: 'mentor_user', active: true };

describe('mentor programme', () => {
  it('only a client with an approved visa can become a mentor', async () => {
    const early = await asClient();
    await prisma.case.create({ data: { clientId: early.user.id, number: `TV-2026-${uniq('m')}`, profession: 'x', status: 'EMBASSY_REVIEW' } });
    expect((await early.agent.get('/api/account/mentors/me')).body).toMatchObject({ eligible: false, profile: null });
    expectStatus(await early.agent.put('/api/account/mentors/me').send(profile), 403);

    const ok = await asClient();
    await approvedCase(ok.user.id);
    expectStatus(await ok.agent.put('/api/account/mentors/me').send({ ...profile, contactValue: '!!' }), 400);
    const saved = await ok.agent.put('/api/account/mentors/me').send(profile);
    expectStatus(saved, 200);
    expect(saved.body.profile).toMatchObject({ city: 'Hamburg', active: true, helped: 0 });
  });

  it('browse hides contacts; accept reveals them to both sides; limits hold', async () => {
    const mentor = await asClient({ firstName: 'Murad', lastName: 'Əliyev' });
    await approvedCase(mentor.user.id);
    expectStatus(await mentor.agent.put('/api/account/mentors/me').send(profile), 200);
    const mentee = await asClient({ firstName: 'Leyla', lastName: 'Həsənova', phone: '+994501112233' });

    const list = await mentee.agent.get('/api/account/mentors?city=Hambu');
    expectStatus(list, 200);
    const item = list.body.items.find((i: { name: string }) => i.name === 'Murad Ə.');
    expect(item).toBeTruthy();
    expect(Object.keys(item).sort()).toEqual(['bio', 'city', 'helped', 'id', 'myRequest', 'name', 'profession']);
    expect(JSON.stringify(list.body)).not.toContain('mentor_user');
    expect(JSON.stringify(list.body)).not.toContain('Əliyev');
    // own profile is not listed to oneself
    expect((await mentor.agent.get('/api/account/mentors')).body.items.some((i: { id: string }) => i.id === item.id)).toBe(false);

    const req = await mentee.agent.post(`/api/account/mentors/${item.id}/requests`).send({ message: 'Salam, viza müsahibəsində kömək edərsiniz?' });
    expectStatus(req, 201);
    expect((await mentee.agent.post(`/api/account/mentors/${item.id}/requests`).send({ message: 'Yenə yazıram, cavab verin.' })).body.error).toBe('REQUEST_EXISTS');
    expect(await prisma.notification.count({ where: { userId: mentor.user.id, type: 'MENTOR_REQUEST' } })).toBe(1);

    // before accept: no contact on either side
    const incomingBefore = (await mentor.agent.get('/api/account/mentors/requests/incoming')).body.items[0];
    expect(incomingBefore).toMatchObject({ name: 'Leyla H.', status: 'PENDING', contact: null });
    expect((await mentee.agent.get('/api/account/mentors/requests/outgoing')).body.items[0].contact).toBeNull();
    // a stranger cannot answer it
    expectStatus(await mentee.agent.post(`/api/account/mentors/requests/${req.body.id}/accept`).send({}), 404);

    expectStatus(await mentor.agent.post(`/api/account/mentors/requests/${req.body.id}/accept`).send({}), 200);
    expect((await mentor.agent.post(`/api/account/mentors/requests/${req.body.id}/decline`).send({})).body.error).toBe('REQUEST_ANSWERED');
    expect((await mentor.agent.get('/api/account/mentors/requests/incoming')).body.items[0].contact).toBe('+994501112233');
    expect((await mentee.agent.get('/api/account/mentors/requests/outgoing')).body.items[0].contact).toEqual({ kind: 'TELEGRAM', value: '@mentor_user' });
    expect(await prisma.notification.count({ where: { userId: mentee.user.id, type: 'MENTOR_ACCEPTED' } })).toBe(1);
    expect((await mentor.agent.get('/api/account/mentors/me')).body.profile.helped).toBe(1);
    expect((await mentee.agent.get('/api/account/mentors')).body.items.find((i: { id: string }) => i.id === item.id).helped).toBe(1);
  });

  it('a mentee may have at most 3 pending requests; you cannot ask yourself', async () => {
    const mentee = await asClient();
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) {
      const m = await asClient();
      await approvedCase(m.user.id);
      await m.agent.put('/api/account/mentors/me').send(profile);
      ids.push((await prisma.mentorProfile.findUniqueOrThrow({ where: { userId: m.user.id } })).id);
      if (i === 0) expect((await m.agent.post(`/api/account/mentors/${ids[0]}/requests`).send({ message: 'Özümə yazıram' })).body.error).toBe('MENTOR_SELF');
    }
    for (const id of ids.slice(0, 3)) expectStatus(await mentee.agent.post(`/api/account/mentors/${id}/requests`).send({ message: 'Kömək lazımdır, zəhmət olmasa.' }), 201);
    expect((await mentee.agent.post(`/api/account/mentors/${ids[3]}/requests`).send({ message: 'Dördüncü sorğu burada.' })).body.error).toBe('TOO_MANY_PENDING');
  });

  it('staff deactivate with a reason: hidden from the list, mentor cannot switch back on; admin list has no contacts', async () => {
    const mentor = await asClient();
    await approvedCase(mentor.user.id);
    await mentor.agent.put('/api/account/mentors/me').send(profile);
    const row = await prisma.mentorProfile.findUniqueOrThrow({ where: { userId: mentor.user.id } });
    const admin = await asAdmin();
    expectStatus(await admin.agent.post(`/api/admin/mentors/${row.id}/deactivate`).send({ reason: 'x' }), 400);
    expectStatus(await admin.agent.post(`/api/admin/mentors/${row.id}/deactivate`).send({ reason: 'Uyğunsuz məzmun' }), 200);
    const viewer = await asClient();
    expect((await viewer.agent.get('/api/account/mentors')).body.items.some((i: { id: string }) => i.id === row.id)).toBe(false);
    expect((await viewer.agent.post(`/api/account/mentors/${row.id}/requests`).send({ message: 'Salam, kömək edin' })).status).toBe(404);
    expect((await mentor.agent.put('/api/account/mentors/me').send(profile)).body.error).toBe('MENTOR_DEACTIVATED_BY_STAFF');
    expect(await prisma.notification.count({ where: { userId: mentor.user.id, type: 'MENTOR_DEACTIVATED' } })).toBe(1);

    const overview = await admin.agent.get('/api/admin/mentors');
    expectStatus(overview, 200);
    expect(JSON.stringify(overview.body)).not.toContain('mentor_user');
    expect(overview.body.mentors.find((m: { id: string }) => m.id === row.id)).toMatchObject({ active: false, deactivatedReason: 'Uyğunsuz məzmun' });
    expectStatus(await admin.agent.post(`/api/admin/mentors/${row.id}/reactivate`).send({}), 200);
    expect((await viewer.agent.get('/api/account/mentors')).body.items.some((i: { id: string }) => i.id === row.id)).toBe(true);
    // clients cannot use the admin API
    expectStatus(await viewer.agent.get('/api/admin/mentors'), 403);
  });
});

describe('success feed', () => {
  it('stays empty below 3 events, then lists anonymised events only', async () => {
    await prisma.caseEvent.deleteMany({ where: { toStatus: 'APPROVED' } });
    await prisma.arrivalPlan.deleteMany();
    expect((await anon().get('/api/public/success-feed')).body).toEqual({ events: [] });

    const company = await prisma.company.create({ data: { name: `Secret Employer ${uniq('c')}` } });
    const vacancy = await prisma.vacancy.create({
      data: { slug: uniq('v'), companyId: company.id, title: { az: `${company.name} - Pflege`, de: 'x', en: 'x', ru: 'x' }, description: { az: 'x', de: 'x', en: 'x', ru: 'x' }, profession: 'Pflegefachkraft', city: 'Hamburg', status: 'OPEN' },
    });
    const numbers: string[] = [];
    for (let i = 0; i < 3; i++) {
      const client = await asClient({ firstName: 'Secretname', lastName: 'Secretsurname' });
      const c = await prisma.case.create({ data: { clientId: client.user.id, number: `TV-2026-${uniq('s')}`, profession: 'Pflegefachkraft', status: 'APPROVED', vacancyId: vacancy.id } });
      numbers.push(c.number);
      await prisma.caseEvent.create({ data: { caseId: c.id, type: 'STATUS_CHANGED', fromStatus: 'DECISION_PENDING', toStatus: 'APPROVED', createdAt: new Date(Date.now() - (i + 1) * 3_600_000) } });
    }
    // an old one is outside the 30 days
    const oldClient = await asClient();
    const oldCase = await prisma.case.create({ data: { clientId: oldClient.user.id, number: `TV-2026-${uniq('s')}`, profession: 'x', status: 'APPROVED' } });
    await prisma.caseEvent.create({ data: { caseId: oldCase.id, type: 'STATUS_CHANGED', toStatus: 'APPROVED', createdAt: new Date(Date.now() - 40 * 86_400_000) } });

    const res = await anon().get('/api/public/success-feed');
    expectStatus(res, 200);
    expect(res.body.events).toHaveLength(3);
    for (const e of res.body.events) {
      expect(Object.keys(e).sort()).toEqual(['at', 'city', 'kind', 'profession']);
      expect(e).toMatchObject({ kind: 'VISA_APPROVED', profession: 'Pflegefachkraft', city: 'Hamburg' });
      expect(new Date(e.at).getUTCMinutes()).toBe(0);
    }
    const json = JSON.stringify(res.body);
    for (const secret of ['Secretname', 'Secretsurname', 'Secret Employer', ...numbers]) expect(json).not.toContain(secret);
  });
});

