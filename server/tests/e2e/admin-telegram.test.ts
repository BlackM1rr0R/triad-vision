import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { asAdmin, asClient, asSuperAdmin } from '../helpers/api';
import { prisma } from '../helpers/db';
import { expectStatus } from '../helpers/workflow';

const TOKEN = '987654321:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw';
const calls: { method: string; body: Record<string, unknown> }[] = [];
const realFetch = globalThis.fetch;

beforeAll(() => {
  vi.stubGlobal('fetch', async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    if (!url.startsWith('https://api.telegram.org/')) return realFetch(input as string, init);
    const method = url.split('/').pop()!;
    calls.push({ method, body: init?.body ? JSON.parse(String(init.body)) : {} });
    if (!url.includes(TOKEN)) return new Response('{"ok":false,"description":"Unauthorized"}', { status: 401 });
    if (method === 'getMe') return new Response('{"ok":true,"result":{"id":987654321,"is_bot":true,"username":"triad_owner_bot"}}');
    if (method === 'getWebhookInfo') return new Response('{"ok":true,"result":{"url":"https://x/api/telegram/webhook/s","pending_update_count":2,"last_error_message":"Wrong response"}}');
    return new Response('{"ok":true,"result":true}');
  });
});
afterAll(() => vi.unstubAllGlobals());

describe('Admin Telegram setup', () => {
  it('is SUPER_ADMIN only', async () => {
    const admin = await asAdmin();
    expectStatus(await admin.agent.get('/api/admin/telegram'), 403);
    expectStatus(await admin.agent.put('/api/admin/telegram').send({ token: TOKEN }), 403);
    const client = await asClient();
    expectStatus(await client.agent.get('/api/admin/telegram'), 403);
  });

  it('validates the token with getMe, registers the webhook, never echoes the token, and disconnects', async () => {
    const sa = await asSuperAdmin();
    expect((await sa.agent.get('/api/admin/telegram')).body).toMatchObject({ connected: false });

    expectStatus(await sa.agent.put('/api/admin/telegram').send({ token: 'not a token' }), 400);
    expectStatus(await sa.agent.put('/api/admin/telegram').send({ token: '111111111:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsbad' }), 400);

    calls.length = 0;
    const saved = await sa.agent.put('/api/admin/telegram').send({ token: TOKEN });
    expectStatus(saved, 200);
    expect(saved.body).toMatchObject({ connected: true, source: 'db', username: 'triad_owner_bot', webhook: { pending: 2, lastError: 'Wrong response' } });
    expect(JSON.stringify(saved.body)).not.toContain(TOKEN);
    const hook = calls.find((c) => c.method === 'setWebhook')!;
    expect(String(hook.body.url)).toMatch(/\/api\/telegram\/webhook\/[A-Za-z0-9_-]{40,}$/);
    expect(hook.body.secret_token).toBeTruthy();

    const row = await prisma.setting.findUniqueOrThrow({ where: { key: 'telegram' } });
    expect(JSON.stringify(row.value)).not.toContain(TOKEN); // sealed

    const got = await sa.agent.get('/api/admin/telegram');
    expect(JSON.stringify(got.body)).not.toContain(TOKEN);
    expect(got.body.tokenHint).toMatch(/^•+ \w{4}$/);

    const audits = await prisma.auditLog.findMany({ where: { action: 'TELEGRAM_BOT_CONNECTED' } });
    expect(audits.length).toBeGreaterThan(0);
    expect(JSON.stringify(audits)).not.toContain(TOKEN);

    const off = await sa.agent.delete('/api/admin/telegram');
    expectStatus(off, 200);
    expect(off.body).toMatchObject({ connected: false });
    expect(calls.some((c) => c.method === 'deleteWebhook')).toBe(true);
    expect(await prisma.setting.findUnique({ where: { key: 'telegram' } })).toBeNull();
  });

  it('a rejected token is not stored', async () => {
    const sa = await asSuperAdmin();
    expectStatus(await sa.agent.put('/api/admin/telegram').send({ token: '555555555:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsxyz' }), 400);
    expect(await prisma.setting.findUnique({ where: { key: 'telegram' } })).toBeNull();
  });

  it('the client card is available once the DB bot is connected', async () => {
    const sa = await asSuperAdmin();
    expectStatus(await sa.agent.put('/api/admin/telegram').send({ token: TOKEN }), 200);
    const client = await asClient();
    expect((await client.agent.get('/api/account/telegram')).body).toMatchObject({ available: true });
    expectStatus(await sa.agent.delete('/api/admin/telegram'), 200);
    expect((await client.agent.get('/api/account/telegram')).body).toMatchObject({ available: false });
  });
});
