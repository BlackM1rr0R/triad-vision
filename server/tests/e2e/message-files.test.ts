import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { anon, app, asAdmin, asClient, asStaff, asSuperAdmin, ORIGIN, sessionAgent, type Agent } from '../helpers/api';
import { prisma, waitFor } from '../helpers/db';
import { createUser } from '../helpers/factories';
import { binaryParser, makePdf, SAMPLE } from '../helpers/files';
import { TEST_UPLOADS_DIR } from '../helpers/testEnv';
import { createCaseVia, expectStatus } from '../helpers/workflow';
import { asCompany } from './vacancies.fixtures';
import { invalidateAccess } from '../../src/lib/access/store';
import { runRetention } from '../../src/jobs/retention.js';
import { MESSAGE_DRAFTS_MAX, MESSAGE_FILES_CASE_MAX_BYTES, sweepMessageDrafts } from '../../src/lib/messagingPlus/files.js';

/** Files in the case chat: upload, send, who may open them, clean-up (lib/messagingPlus/files). */

const DIR = path.join(TEST_UPLOADS_DIR, 'private', 'messages');
const onDisk = async (id: string) => {
  const f = await prisma.caseMessageFile.findUnique({ where: { id } });
  return !!f && fs.existsSync(path.join(DIR, f.storedName));
};
const stored = async (id: string) => path.join(DIR, (await prisma.caseMessageFile.findUniqueOrThrow({ where: { id } })).storedName);
const photo = () => sharp({ create: { width: 800, height: 600, channels: 3, background: '#48a' } }).jpeg().toBuffer();

const upload = (agent: Agent, base: string, buf: Buffer, filename: string, contentType: string) => agent.post(`${base}/messages/files`).attach('file', buf, { filename, contentType });
const uploadPdf = async (agent: Agent, base: string, filename = 'cv.pdf') =>
  expectStatus(await upload(agent, base, await makePdf('chat'), filename, 'application/pdf'), 201).body.file as { id: string; name: string; hasThumb: boolean; size: number };
const setScope = async (sup: Agent, userId: string, caseScope: 'ALL' | 'ASSIGNED') => {
  expectStatus(await sup.put(`/api/admin/access/scope/users/${userId}`).send({ caseScope }), 200);
  invalidateAccess(userId);
};
const setup = async () => {
  const client = await asClient();
  const c = await createCaseVia(client.agent);
  return { client, c, mine: `/api/cases/${c.id}`, admin: `/api/admin/cases/${c.id}` };
};
const fileOf = (id: string, q = '') => `/api/messaging-plus/files/${id}${q}`;

describe('case chat files: sending', () => {
  it('the client sends a photo and a PDF without text; staff see and open them, the client sees who did', async () => {
    const s = await setup();
    const staff = await asStaff();
    const img = expectStatus(await upload(s.client.agent, s.mine, await photo(), 'Otaq şəkli.jpg', 'image/jpeg'), 201).body.file;
    expect(img).toMatchObject({ name: 'Otaq şəkli.jpg', mimeType: 'image/jpeg', hasThumb: true, width: 640, height: 480 });
    expect(JSON.stringify(img)).not.toContain('storedName');
    const pdf = await uploadPdf(s.client.agent, s.mine);

    const sent = expectStatus(await s.client.agent.post(`${s.mine}/messages`).send({ fileIds: [img.id, pdf.id] }), 201).body.message;
    expect(sent).toMatchObject({ body: '', files: [{ id: img.id }, { id: pdf.id }] });

    const list = expectStatus(await staff.agent.get(`${s.admin}/messages`), 200).body.messages;
    expect(list.at(-1).files.map((f: { name: string }) => f.name)).toEqual(['Otaq şəkli.jpg', 'cv.pdf']);
    const inbox = expectStatus(await (await asAdmin()).agent.get('/api/admin/inbox?scope=all'), 200).body.items;
    expect(inbox.find((i: { caseId: string }) => i.caseId === s.c.id).lastMessage.excerpt).toBe('📎 Otaq şəkli.jpg (+1)');

    const open = expectStatus(await staff.agent.get(fileOf(pdf.id)).buffer(true).parse(binaryParser), 200);
    expect(open.headers['content-type']).toContain('application/pdf');
    expect(open.headers['content-disposition']).toMatch(/^inline/);
    expect(open.headers['x-content-type-options']).toBe('nosniff');
    expect(open.headers['content-security-policy']).toContain('sandbox');
    expect(open.headers['cache-control']).toContain('private');
    expect((open.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
    const thumb = expectStatus(await staff.agent.get(fileOf(img.id, '?thumb=1')), 200);
    expect(thumb.headers['content-type']).toContain('image/webp');
    expect(expectStatus(await staff.agent.get(fileOf(pdf.id, '?download=1')), 200).headers['content-disposition']).toMatch(/^attachment/);

    await waitFor(async () => (await prisma.documentAccessLog.count({ where: { clientId: s.client.user.id, source: 'CHAT', documentId: pdf.id } })) >= 1);
    await waitFor(async () => (await prisma.auditLog.count({ where: { action: 'FILE_DOWNLOADED', target: `messageFile:${pdf.id}` } })) === 1);
    expectStatus(await s.client.agent.get(fileOf(pdf.id)), 200);
  });

  it('staff send a Word file with a text; it is always a download', async () => {
    const s = await setup();
    const staff = await asStaff();
    const doc = expectStatus(await upload(staff.agent, s.admin, SAMPLE.zip, 'Siyahı.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'), 201).body.file;
    expectStatus(await staff.agent.post(`${s.admin}/messages`).send({ body: 'Baxın', fileIds: [doc.id] }), 201);
    const res = expectStatus(await s.client.agent.get(fileOf(doc.id)), 200);
    expect(res.headers['content-disposition']).toMatch(/^attachment/);
  });

  it('refuses a wrong type, wrong content, a file over 5 MB, no file, an empty message and more than five files', async () => {
    const s = await setup();
    const a = s.client.agent;
    expect(expectStatus(await upload(a, s.mine, SAMPLE.svg, 'x.svg', 'image/svg+xml'), 400).body.error).toBe('UNSUPPORTED_FILE_TYPE');
    expect(expectStatus(await upload(a, s.mine, SAMPLE.txt, 'x.pdf', 'application/pdf'), 400).body.error).toBe('FILE_CONTENT_MISMATCH');
    expect(expectStatus(await upload(a, s.mine, Buffer.concat([await makePdf('big'), Buffer.alloc(5 * 1024 * 1024 + 1)]), 'big.pdf', 'application/pdf'), 413).body.error).toBe('FILE_TOO_LARGE');
    expect(expectStatus(await a.post(`${s.mine}/messages/files`).field('x', '1'), 400).body.error).toBe('FILE_REQUIRED');
    expect(await prisma.caseMessageFile.count({ where: { caseId: s.c.id } })).toBe(0);

    expectStatus(await a.post(`${s.mine}/messages`).send({ body: '  ' }), 400);
    const ids: string[] = [];
    for (let i = 0; i < 6; i++) ids.push((await uploadPdf(a, s.mine, `f${i}.pdf`)).id);
    expectStatus(await a.post(`${s.mine}/messages`).send({ fileIds: ids }), 400);
    expectStatus(await a.post(`${s.mine}/messages`).send({ fileIds: [ids[0], ids[0]] }), 400);
    expect(await prisma.caseMessage.count({ where: { caseId: s.c.id } })).toBe(0);
    expectStatus(await a.post(`${s.mine}/messages`).send({ fileIds: ids.slice(0, 5) }), 201);
  });

  it('refuses more once the case holds its limit', async () => {
    const s = await setup();
    await prisma.caseMessageFile.create({ data: { caseId: s.c.id, uploaderId: s.client.user.id, name: 'big.pdf', storedName: 'does-not-exist.pdf', mimeType: 'application/pdf', size: MESSAGE_FILES_CASE_MAX_BYTES } });
    const before = fs.readdirSync(DIR).length;
    expect(expectStatus(await upload(s.client.agent, s.mine, await makePdf(), 'a.pdf', 'application/pdf'), 409).body.error).toBe('CHAT_STORAGE_FULL');
    expect(fs.readdirSync(DIR).length).toBe(before); // nothing left behind
  });

  it('only an own unsent upload of this case can be attached, once; otherwise no message is created', async () => {
    const s = await setup();
    const staff = await asStaff();
    const other = await setup();
    const second = await prisma.case.create({ data: { number: `TV-T-${Date.now()}`, clientId: s.client.user.id, profession: 'Aşpaz' } });

    const theirs = await uploadPdf(other.client.agent, other.mine);
    const byStaff = await uploadPdf(staff.agent, s.admin);
    const mine = await uploadPdf(s.client.agent, s.mine);
    const send = (url: string, fileIds: string[]) => s.client.agent.post(`${url}/messages`).send({ body: 'x', fileIds });
    for (const id of [theirs.id, byStaff.id, 'nope']) expect(expectStatus(await send(s.mine, [id]), 409).body.error).toBe('ATTACHMENT_NOT_AVAILABLE');
    expect(expectStatus(await send(`/api/cases/${second.id}`, [mine.id]), 409).body.error).toBe('ATTACHMENT_NOT_AVAILABLE');
    expect(expectStatus(await send(s.mine, [mine.id, byStaff.id]), 409).body.error).toBe('ATTACHMENT_NOT_AVAILABLE'); // all or nothing
    expect(await prisma.caseMessage.count({ where: { caseId: { in: [s.c.id, second.id] } } })).toBe(0);
    expectStatus(await send(s.mine, [mine.id]), 201);
    expect(expectStatus(await send(s.mine, [mine.id]), 409).body.error).toBe('ATTACHMENT_NOT_AVAILABLE');
  });

  it('an unsent file is visible to its uploader only and can be taken back; a sent one cannot', async () => {
    const s = await setup();
    const staff = await asStaff();
    const draft = await uploadPdf(staff.agent, s.admin);
    expectStatus(await s.client.agent.get(fileOf(draft.id)), 404);
    expectStatus(await (await asAdmin()).agent.get(fileOf(draft.id)), 404);
    expectStatus(await staff.agent.get(fileOf(draft.id)), 200);
    const file = await stored(draft.id);
    expectStatus(await s.client.agent.delete(`${s.mine}/messages/files/${draft.id}`), 200); // somebody else's: untouched
    expect(await onDisk(draft.id)).toBe(true);
    expectStatus(await staff.agent.delete(`${s.admin}/messages/files/${draft.id}`), 200);
    expect(fs.existsSync(file)).toBe(false);

    const sent = await uploadPdf(s.client.agent, s.mine);
    expectStatus(await s.client.agent.post(`${s.mine}/messages`).send({ fileIds: [sent.id] }), 201);
    expectStatus(await s.client.agent.delete(`${s.mine}/messages/files/${sent.id}`), 200);
    expect(await onDisk(sent.id)).toBe(true);
  });
});

describe('case chat files: access', () => {
  it('other clients, employers, partners and visitors get nothing', async () => {
    const s = await setup();
    const f = await uploadPdf(s.client.agent, s.mine);
    expectStatus(await s.client.agent.post(`${s.mine}/messages`).send({ fileIds: [f.id] }), 201);
    const partner = await createUser({ role: 'AGENT' });
    for (const agent of [(await asClient()).agent, (await asCompany()).agent, sessionAgent(partner.token)]) {
      expectStatus(await agent.get(fileOf(f.id)), 404);
      expectStatus(await agent.get(fileOf(f.id, '?thumb=1')), 404);
      expectStatus(await upload(agent, s.mine, await makePdf(), 'a.pdf', 'application/pdf'), 404);
      expectStatus(await upload(agent, s.admin, await makePdf(), 'a.pdf', 'application/pdf'), 403);
    }
    expectStatus(await anon().get(fileOf(f.id)), 401);
    expect(await prisma.caseMessageFile.count({ where: { caseId: s.c.id } })).toBe(1);
  });

  it('staff need 2FA and the case in their scope', async () => {
    const s = await setup();
    const f = await uploadPdf(s.client.agent, s.mine);
    expectStatus(await s.client.agent.post(`${s.mine}/messages`).send({ fileIds: [f.id] }), 201);
    expectStatus(await (await asStaff({ twoFactor: false })).agent.get(fileOf(f.id)), 403);

    const staff = await asStaff();
    expectStatus(await staff.agent.get(fileOf(f.id)), 200);
    await setScope((await asSuperAdmin()).agent, staff.user.id, 'ASSIGNED');
    expectStatus(await staff.agent.get(fileOf(f.id)), 403);
    expectStatus(await staff.agent.get(fileOf(f.id, '?thumb=1')), 403);
    expectStatus(await upload(staff.agent, s.admin, await makePdf(), 'a.pdf', 'application/pdf'), 403);
    await prisma.case.update({ where: { id: s.c.id }, data: { assignedStaffId: staff.user.id } });
    expectStatus(await staff.agent.get(fileOf(f.id)), 200);
  });

  it('"view as client" can read but not upload, send or remove', async () => {
    const s = await setup();
    const admin = await asAdmin();
    const f = await uploadPdf(s.client.agent, s.mine);
    const started = expectStatus(await admin.agent.post(`/api/admin/impersonate/${s.client.user.id}`).send({ reason: 'SUPPORT_REQUEST' }), 201);
    const imp = ([] as string[]).concat(started.headers['set-cookie'] ?? []).find((x) => x.startsWith('tv_imp='))!.split(';')[0];
    const as = (m: 'get' | 'post' | 'delete', url: string) => request(app)[m](url).set('Cookie', `tv_session=${admin.token}; ${imp}`).set('Origin', ORIGIN);
    expectStatus(await as('get', fileOf(f.id)), 200);
    for (const res of [
      await as('post', `${s.mine}/messages/files`).attach('file', await makePdf(), { filename: 'a.pdf', contentType: 'application/pdf' }),
      await as('post', `${s.mine}/messages`).send({ fileIds: [f.id] }),
      await as('delete', `${s.mine}/messages/files/${f.id}`),
    ])
      expect(expectStatus(res, 403).body.error).toBe('IMPERSONATION_READ_ONLY');
    expect(await prisma.caseMessageFile.count({ where: { caseId: s.c.id, messageId: null } })).toBe(1);
  });
});

describe('case chat files: export and deletion', () => {
  it('the data export lists them', async () => {
    const s = await setup();
    const f = await uploadPdf(s.client.agent, s.mine, 'arayış.pdf');
    expectStatus(await s.client.agent.post(`${s.mine}/messages`).send({ fileIds: [f.id] }), 201);
    const res = expectStatus(await s.client.agent.get('/api/privacy/export'), 200);
    expect(res.text).toContain('arayış.pdf');
    expect(res.text).not.toContain('storedName');
  });

  it('deleting the account removes the files from disk', async () => {
    const s = await setup();
    const staff = await asStaff();
    const sup = await asSuperAdmin();
    const a = await uploadPdf(s.client.agent, s.mine);
    expectStatus(await s.client.agent.post(`${s.mine}/messages`).send({ fileIds: [a.id] }), 201);
    const b = await uploadPdf(staff.agent, s.admin);
    const files = [await stored(a.id), await stored(b.id)];
    expectStatus(await sup.agent.delete(`/api/admin/users/${s.client.user.id}`).send({ confirmEmail: s.client.user.email }), 200);
    expect(await prisma.caseMessageFile.count({ where: { caseId: s.c.id } })).toBe(0);
    for (const f of files) expect(fs.existsSync(f)).toBe(false);
  });

  it('retention removes the bytes; the conversation stays and says so', async () => {
    const s = await setup();
    const f = await uploadPdf(s.client.agent, s.mine);
    expectStatus(await s.client.agent.post(`${s.mine}/messages`).send({ body: 'CV', fileIds: [f.id] }), 201);
    const file = await stored(f.id);
    await prisma.case.update({ where: { id: s.c.id }, data: { status: 'CANCELLED', closedAt: new Date(Date.now() - 400 * 24 * 3600_000) } });
    await runRetention();
    expect(fs.existsSync(file)).toBe(false);
    const list = expectStatus(await s.client.agent.get(`${s.mine}/messages`), 200).body.messages;
    expect(list[0]).toMatchObject({ body: 'CV', files: [{ id: f.id, name: 'cv.pdf', purgedAt: expect.any(String) }] });
    expectStatus(await s.client.agent.get(fileOf(f.id)), 404);
  });

  it('unsent uploads go after a day, and the oldest when one person holds too many', async () => {
    const s = await setup();
    const old = await uploadPdf(s.client.agent, s.mine);
    const file = await stored(old.id);
    await prisma.caseMessageFile.update({ where: { id: old.id }, data: { createdAt: new Date(Date.now() - 25 * 3600_000) } });
    const fresh = await uploadPdf(s.client.agent, s.mine);
    expect(await sweepMessageDrafts()).toBe(1);
    expect(fs.existsSync(file)).toBe(false);
    expect(await onDisk(fresh.id)).toBe(true);
    for (let i = 0; i < MESSAGE_DRAFTS_MAX + 1; i++) await uploadPdf(s.client.agent, s.mine, `n${i}.pdf`);
    expect(await prisma.caseMessageFile.count({ where: { caseId: s.c.id, messageId: null } })).toBe(MESSAGE_DRAFTS_MAX);
  });
});
