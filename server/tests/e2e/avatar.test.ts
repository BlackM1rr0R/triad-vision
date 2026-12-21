import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { anon, app, asAdmin, asClient, asStaff, asSuperAdmin, ORIGIN, sessionAgent, type Agent } from '../helpers/api';
import { prisma } from '../helpers/db';
import { createUser } from '../helpers/factories';
import { binaryParser, SAMPLE } from '../helpers/files';
import { TEST_UPLOADS_DIR } from '../helpers/testEnv';
import { createCaseVia, expectStatus } from '../helpers/workflow';
import { asCompany } from './vacancies.fixtures';
import { invalidateAccess } from '../../src/lib/access/store';

/** Optional profile photo of a client (lib/avatar): the client and the team only. */

const photo = () => sharp({ create: { width: 700, height: 500, channels: 3, background: '#a53' } }).jpeg().withExif({ IFD0: { Copyright: 'exif-secret' } }).toBuffer();
const put = async (agent: Agent, buf?: Buffer, contentType = 'image/jpeg', filename = 'men.jpg') => agent.post('/api/avatars/me').attach('file', buf ?? (await photo()), { filename, contentType });
const fileOf = async (userId: string) => {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return u.avatarKey ? path.join(TEST_UPLOADS_DIR, 'private', 'avatars', u.avatarKey) : null;
};

describe('client profile photo', () => {
  it('is stored as a square WebP without EXIF, replaced and removed by the client', async () => {
    const c = await asClient();
    expect((await c.agent.get('/api/auth/me')).body.user.avatarUpdatedAt).toBeNull();
    expectStatus(await c.agent.get('/api/avatars/me'), 404);

    const { avatarUpdatedAt } = expectStatus(await put(c.agent), 201).body;
    expect((await c.agent.get('/api/auth/me')).body.user.avatarUpdatedAt).toBe(avatarUpdatedAt);
    const res = expectStatus(await c.agent.get(`/api/avatars/${c.user.id}`).buffer(true).parse(binaryParser), 200);
    expect(res.headers['content-type']).toContain('image/webp');
    expect(res.headers['cache-control']).toContain('private');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(await sharp(res.body as Buffer).metadata()).toMatchObject({ format: 'webp', width: 512, height: 512 });
    expect((res.body as Buffer).includes(Buffer.from('exif-secret'))).toBe(false);

    const first = (await fileOf(c.user.id))!;
    expectStatus(await put(c.agent), 201);
    const second = (await fileOf(c.user.id))!;
    expect(second).not.toBe(first);
    expect(fs.existsSync(first)).toBe(false);
    expectStatus(await c.agent.delete('/api/avatars/me'), 200);
    expect(fs.existsSync(second)).toBe(false);
    expectStatus(await c.agent.get(`/api/avatars/${c.user.id}`), 404);
  });

  it('refuses other files', async () => {
    const c = await asClient();
    expect(expectStatus(await put(c.agent, SAMPLE.txt, 'application/pdf', 'a.pdf'), 400).body.error).toBe('UNSUPPORTED_FILE_TYPE');
    expect(expectStatus(await put(c.agent, SAMPLE.txt), 400).body.error).toBe('FILE_CONTENT_MISMATCH');
    expect(expectStatus(await put(c.agent, SAMPLE.jpg), 400).body.error).toBe('IMAGE_UNREADABLE');
    expect(expectStatus(await put(c.agent, Buffer.alloc(5 * 1024 * 1024 + 1)), 413).body.error).toBe('FILE_TOO_LARGE');
    expect(await fileOf(c.user.id)).toBeNull();
  });

  it('is only for clients, and only the client and staff with the client in scope see it', async () => {
    const c = await asClient();
    const kase = await createCaseVia(c.agent);
    expectStatus(await put(c.agent), 201);
    const url = `/api/avatars/${c.user.id}`;
    const partner = sessionAgent((await createUser({ role: 'AGENT' })).token);
    const company = (await asCompany()).agent;
    for (const agent of [(await asClient()).agent, partner, company]) expectStatus(await agent.get(url), 404);
    expectStatus(await anon().get(url), 401);
    expectStatus(await (await asStaff({ twoFactor: false })).agent.get(url), 403);
    const staff = await asStaff();
    for (const agent of [partner, company, staff.agent]) expectStatus(await put(agent), 403);

    expectStatus(await staff.agent.get(url), 200);
    expectStatus(await (await asSuperAdmin()).agent.put(`/api/admin/access/scope/users/${staff.user.id}`).send({ caseScope: 'ASSIGNED' }), 200);
    invalidateAccess(staff.user.id);
    expectStatus(await staff.agent.get(url), 403);
    await prisma.case.update({ where: { id: kase.id }, data: { assignedStaffId: staff.user.id } });
    expectStatus(await staff.agent.get(url), 200);
  });

  it('staff lists carry only the date of the photo', async () => {
    const c = await asClient();
    const kase = await createCaseVia(c.agent);
    const { avatarUpdatedAt } = expectStatus(await put(c.agent), 201).body;
    const admin = await asAdmin();
    const list = expectStatus(await admin.agent.get('/api/admin/cases'), 200);
    const items = (list.body.cases ?? list.body.items) as { id: string; client: { id: string; avatarUpdatedAt: string } }[];
    expect(items.find((x) => x.id === kase.id)!.client).toMatchObject({ id: c.user.id, avatarUpdatedAt });
    expect(expectStatus(await admin.agent.get(`/api/admin/cases/${kase.id}`), 200).body.case.client.avatarUpdatedAt).toBe(avatarUpdatedAt);
    expect(list.text).not.toContain('avatarKey');
  });

  it('"view as client" shows it but cannot change it; export and account deletion include it', async () => {
    const c = await asClient();
    expectStatus(await put(c.agent), 201);
    const file = (await fileOf(c.user.id))!;
    const admin = await asAdmin();
    const started = expectStatus(await admin.agent.post(`/api/admin/impersonate/${c.user.id}`).send({ reason: 'SUPPORT_REQUEST' }), 201);
    const imp = ([] as string[]).concat(started.headers['set-cookie'] ?? []).find((x) => x.startsWith('tv_imp='))!.split(';')[0];
    const as = (m: 'get' | 'post' | 'delete') => request(app)[m]('/api/avatars/me').set('Cookie', `tv_session=${admin.token}; ${imp}`).set('Origin', ORIGIN);
    expectStatus(await as('get'), 200);
    expectStatus(await as('delete'), 403);
    expectStatus(await as('post').attach('file', await photo(), { filename: 'a.jpg', contentType: 'image/jpeg' }), 403);
    expect(await fileOf(c.user.id)).toBe(file);

    const exported = expectStatus(await c.agent.get('/api/privacy/export'), 200);
    expect(exported.text).toContain('profilePhoto');
    expect(exported.text).not.toContain('avatarKey');
    expectStatus(await (await asSuperAdmin()).agent.delete(`/api/admin/users/${c.user.id}`).send({ confirmEmail: c.user.email }), 200);
    expect(fs.existsSync(file)).toBe(false);
  });
});
