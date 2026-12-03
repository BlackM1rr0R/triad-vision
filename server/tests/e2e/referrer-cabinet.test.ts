import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { TEST_UPLOADS_DIR } from '../helpers/testEnv';
import { asAdmin, asClient, sessionAgent } from '../helpers/api';
import { prisma, waitFor } from '../helpers/db';
import { createUser, uniq } from '../helpers/factories';
import { binaryParser, makePdf, PDF } from '../helpers/files';
import { adminCase, clientCase, createCaseVia, expectStatus } from '../helpers/workflow';

// A referrer's cabinet per OWN client (lib/partnerPortal/cabinetRoutes.ts, routes/partnerPortal.ts): checklist,
// upload on the client's behalf (the client's own pipeline, lib/caseUpload), submit, documents Triad Vision sent.

beforeEach(() => {
  fs.mkdirSync(path.join(TEST_UPLOADS_DIR, 'private'), { recursive: true });
  fs.mkdirSync(path.join(TEST_UPLOADS_DIR, 'public'), { recursive: true });
});

type Admin = Awaited<ReturnType<typeof asAdmin>>;

/** An approved referrer created by an admin (REFERRER template), with a portal login. */
const referrerWithLogin = async (admin: Admin, name: string, parentPartnerId: string | null = null) => {
  const created = expectStatus(await admin.agent.post('/api/admin/referrers').send({ name, parentPartnerId }), 201).body.referrer as { id: string };
  const login = await createUser({ role: 'AGENT', firstName: name, lastName: 'Ref', locale: 'az' });
  await prisma.referralPartner.update({ where: { id: created.id }, data: { userId: login.user.id } });
  return { id: created.id, name, user: login.user, agent: sessionAgent(login.token) };
};

/** A client the partner owns, with a case (requirements from the normal case creation) linked to the partner. */
const ownedCase = async (partnerId: string) => {
  const client = await asClient({ firstName: 'Eli', lastName: uniq('Vahidov') });
  const c = await createCaseVia(client.agent);
  await prisma.user.update({ where: { id: client.user.id }, data: { ownerPartnerId: partnerId, ownerPartnerAt: new Date() } });
  await prisma.case.update({ where: { id: c.id }, data: { referrerId: partnerId } });
  return { client, case: c };
};

const upload = async (agent: ReturnType<typeof sessionAgent>, caseId: string, requirementId: string, filename = 'pasport.pdf') =>
  agent.post(`/api/partner/cases/${caseId}/documents`).field('requirementId', requirementId).attach('file', await makePdf(filename), { filename, ...PDF });

describe('referrer cabinet: own client', () => {
  it('checklist, upload for the client (staff notified, client sees it, staff see who), submit, sent documents, files', async () => {
    const admin = await asAdmin();
    const ref = await referrerWithLogin(admin, uniq('İlqar Abbasov '));
    const { client, case: c } = await ownedCase(ref.id);

    const me = expectStatus(await ref.agent.get('/api/partner/me'), 200).body;
    expect(me.access).toMatchObject({ template: 'REFERRER', permissions: { documents: 'download' } });

    const detail = expectStatus(await ref.agent.get(`/api/partner/cases/${c.id}`), 200).body.case;
    expect(detail.requirements.length).toBeGreaterThan(0);
    expect(detail.cabinet).toEqual({ submit: false, received: true, clientEmailVerified: true, canUpload: true, remindSign: false });
    const required = detail.requirements.filter((r: { stage: string; required: boolean }) => r.stage === 'INITIAL' && r.required) as { id: string }[];
    expect(required.length).toBeGreaterThan(0);

    // Not everything uploaded yet: the client's own submit rule answers.
    expect(expectStatus(await ref.agent.post(`/api/partner/cases/${c.id}/submit`), 400).body.error).toBe('REQUIRED_DOCUMENTS_MISSING');

    const first = expectStatus(await upload(ref.agent, c.id, required[0]!.id), 201).body.document;
    const doc = await prisma.document.findUniqueOrThrow({ where: { id: first.id } });
    expect(doc).toMatchObject({ uploadedById: ref.user.id, status: 'PENDING', stage: 'INITIAL', caseId: c.id });
    expect(await prisma.auditLog.findFirst({ where: { action: 'PARTNER_DOCUMENT_UPLOADED', actorId: ref.user.id } })).toMatchObject({ target: `case:${c.id}` });
    expect(JSON.stringify((await prisma.auditLog.findFirstOrThrow({ where: { action: 'PARTNER_DOCUMENT_UPLOADED', actorId: ref.user.id } })).details)).toContain('PARTNER');
    // Staff are told who uploaded what.
    const note = await waitFor(() => prisma.notification.findFirst({ where: { userId: admin.user.id, caseId: c.id, type: 'STAFF', title: { contains: 'referal sənəd yüklədi' } } }));
    expect(note.body).toContain(ref.name);
    // The client sees the document in their own cabinet.
    const mine = await clientCase(client.agent, c.id);
    expect(mine.requirements.flatMap((r) => r.documents.map((d) => d.id))).toContain(doc.id);
    // Staff see "Referal yüklədi: …" on it.
    const staffDoc = (await adminCase(admin.agent, c.id)).requirements.flatMap((r) => r.documents).find((d) => d.id === doc.id) as unknown as { uploadedByPartner?: unknown };
    expect(staffDoc.uploadedByPartner).toEqual({ name: ref.name, referrer: true });

    // The client's own upload: the referrer sees it and may open it.
    const clientUp = expectStatus(
      await client.agent.post(`/api/cases/${c.id}/documents`).field('requirementId', required[required.length > 1 ? 1 : 0]!.id).attach('file', await makePdf('own'), { filename: 'client-own.pdf', ...PDF }),
      201,
    ).body.document;
    const withFiles = expectStatus(await ref.agent.get(`/api/partner/cases/${c.id}`), 200).body.case;
    expect(JSON.stringify(withFiles.requirements)).toContain('client-own.pdf');
    const file = await ref.agent.get(`/api/partner/cases/${c.id}/documents/${clientUp.id}/file`).query({ download: '1' }).buffer(true).parse(binaryParser);
    expect(file.status).toBe(200);
    expect(String(file.headers['content-disposition'])).toContain('attachment');

    for (const r of required.slice(1)) expectStatus(await upload(ref.agent, c.id, r.id, `r-${r.id}.pdf`), 201);
    expect(expectStatus(await ref.agent.get(`/api/partner/cases/${c.id}`), 200).body.case.cabinet.submit).toBe(true);
    expectStatus(await ref.agent.post(`/api/partner/cases/${c.id}/submit`), 200);
    expect((await prisma.case.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('DOCUMENTS_REVIEW');
    const submitted = await prisma.caseEvent.findFirstOrThrow({ where: { caseId: c.id, type: 'DOCUMENTS_SUBMITTED' } });
    expect(submitted.actorId).toBe(ref.user.id);
    const staffSubmit = await waitFor(() => prisma.notification.findFirst({ where: { userId: admin.user.id, caseId: c.id, title: { contains: 'yoxlamaya göndərildi' } } }));
    expect(staffSubmit.body).toContain(`Referal ${ref.name}`);
    expect(await prisma.auditLog.count({ where: { action: 'PARTNER_DOCUMENTS_SUBMITTED', actorId: ref.user.id } })).toBe(1);

    // Documents Triad Vision sent to the client: listed and opened; internal files of the case are not.
    const storedName = `sent-${uniq('x')}.pdf`;
    fs.writeFileSync(path.join(TEST_UPLOADS_DIR, 'private', storedName), await makePdf('Arbeitsvertrag'));
    const sent = await prisma.document.create({ data: { caseId: c.id, stage: 'OTHER', originalName: 'Arbeitsvertrag.pdf', storedName, mimeType: 'application/pdf', size: 100, uploadedById: admin.user.id } });
    const internal = await prisma.document.create({ data: { caseId: c.id, stage: 'OTHER', originalName: 'x_Botschaft_.pdf', storedName: `internal-${storedName}`, mimeType: 'application/pdf', size: 100, uploadedById: admin.user.id } });
    const received = expectStatus(await ref.agent.get(`/api/partner/cases/${c.id}/received-documents`), 200).body;
    const ids = received.groups.flatMap((g: { files: { id: string }[] }) => g.files.map((f) => f.id));
    expect(ids).toContain(sent.id);
    expect(ids).not.toContain(internal.id);
    expect(received.newCount).toBeGreaterThan(0);
    expect(expectStatus(await ref.agent.post(`/api/partner/cases/${c.id}/received-documents/seen`).send({}), 200).body.newCount).toBe(0);
    // The client's own "new" marks are untouched.
    expect(expectStatus(await client.agent.get(`/api/cases/${c.id}/received-documents`), 200).body.newCount).toBeGreaterThan(0);
    const inline = await ref.agent.get(`/api/partner/cases/${c.id}/documents/${sent.id}/file`).buffer(true).parse(binaryParser);
    expect(inline.status).toBe(200);
    expect(String(inline.headers['content-disposition'])).toContain('inline');
    expect(expectStatus(await ref.agent.get(`/api/partner/cases/${c.id}/documents/${internal.id}/file`), 404).body.error).toBe('DOCUMENT_NOT_FOUND');
  });
});

describe('referrer cabinet: ownership and permissions', () => {
  it('404 for another partner’s and a downline sub-referrer’s client; 403 for non-referrers, members without documents, clients', async () => {
    const admin = await asAdmin();
    const ref = await referrerWithLogin(admin, uniq('Top '));
    const sub = await referrerWithLogin(admin, uniq('Sub '), ref.id);
    const other = await referrerWithLogin(admin, uniq('Other '));
    const own = await ownedCase(ref.id);
    const downline = await ownedCase(sub.id);
    const foreign = await ownedCase(other.id);

    const ownReq = (await clientCase(own.client.agent, own.case.id)).requirements.find((r) => r.stage === 'INITIAL' && r.required)!;
    for (const x of [downline, foreign]) {
      const req = (await clientCase(x.client.agent, x.case.id)).requirements.find((r) => r.stage === 'INITIAL' && r.required)!;
      expect(expectStatus(await ref.agent.get(`/api/partner/cases/${x.case.id}`), 404).body.error).toBe('CASE_NOT_FOUND');
      expect(expectStatus(await upload(ref.agent, x.case.id, req.id), 404).body.error).toBe('CASE_NOT_FOUND');
      expect(expectStatus(await ref.agent.post(`/api/partner/cases/${x.case.id}/submit`), 404).body.error).toBe('CASE_NOT_FOUND');
      expect(expectStatus(await ref.agent.get(`/api/partner/cases/${x.case.id}/received-documents`), 404).body.error).toBe('CASE_NOT_FOUND');
      expect(await prisma.document.count({ where: { caseId: x.case.id } })).toBe(0);
    }
    // A file of another case through the referrer's own case id: 404.
    const foreignDoc = expectStatus(await upload(other.agent, foreign.case.id, (await clientCase(foreign.client.agent, foreign.case.id)).requirements.find((r) => r.stage === 'INITIAL' && r.required)!.id), 201).body.document;
    expect(expectStatus(await ref.agent.get(`/api/partner/cases/${own.case.id}/documents/${foreignDoc.id}/file`), 404).body.error).toBe('DOCUMENT_NOT_FOUND');
    expect((await ref.agent.get(`/api/partner/cases/${foreign.case.id}/documents/${foreignDoc.id}/file`)).status).toBe(404);

    // A partner that is not a referrer, on the REFERRER template: no documents (unchanged), no cabinet.
    const plainUser = await createUser({ role: 'AGENT', firstName: 'Plain', lastName: 'Partner' });
    const plain = await prisma.referralPartner.create({ data: { name: uniq('Plain '), userId: plainUser.user.id } });
    await prisma.partnerAccess.create({ data: { partnerId: plain.id, template: 'REFERRER' } });
    const plainAgent = sessionAgent(plainUser.token);
    const plainCase = await ownedCase(plain.id);
    const plainReq = (await clientCase(plainCase.client.agent, plainCase.case.id)).requirements.find((r) => r.stage === 'INITIAL' && r.required)!;
    expect(expectStatus(await plainAgent.get('/api/partner/me'), 200).body.access.permissions.documents).toBe('none');
    expect(expectStatus(await plainAgent.get(`/api/partner/cases/${plainCase.case.id}`), 200).body.case).toMatchObject({ requirements: [], cabinet: null });
    expect(expectStatus(await upload(plainAgent, plainCase.case.id, plainReq.id), 403).body.error).toBe('PARTNER_PERMISSION_DENIED');
    expect(expectStatus(await plainAgent.post(`/api/partner/cases/${plainCase.case.id}/submit`), 403).body.error).toBe('NOT_A_REFERRER');
    expect(expectStatus(await plainAgent.get(`/api/partner/cases/${plainCase.case.id}/received-documents`), 403).body.error).toBe('NOT_A_REFERRER');

    // A team member of the referrer without the documents permission.
    const memberUser = await createUser({ role: 'AGENT', firstName: 'Member', lastName: 'Ref' });
    await prisma.partnerMember.create({
      data: { partnerId: ref.id, userId: memberUser.user.id, perms: { clientList: 'masked', caseStage: true, documents: 'none', payments: false, addClients: false, messaging: false, vacancies: false, drive: 'none' } },
    });
    const member = sessionAgent(memberUser.token);
    expect(expectStatus(await upload(member, own.case.id, ownReq.id), 403).body.error).toBe('PARTNER_PERMISSION_DENIED');
    expect(expectStatus(await member.post(`/api/partner/cases/${own.case.id}/submit`), 403).body.error).toBe('PARTNER_PERMISSION_DENIED');
    expect(expectStatus(await member.get(`/api/partner/cases/${own.case.id}/received-documents`), 403).body.error).toBe('PARTNER_PERMISSION_DENIED');

    // A pending sub-referrer: no portal at all.
    await prisma.referralPartner.update({ where: { id: sub.id }, data: { approvalStatus: 'PENDING' } });
    expect(expectStatus(await sub.agent.get(`/api/partner/cases/${downline.case.id}`), 403).body.error).toBe('PARTNER_NOT_APPROVED');

    // Clients never reach the partner routes, not even for their own case.
    for (const res of [
      await own.client.agent.get(`/api/partner/cases/${own.case.id}`),
      await own.client.agent.post(`/api/partner/cases/${own.case.id}/submit`),
      await own.client.agent.get(`/api/partner/cases/${own.case.id}/received-documents`),
      await upload(own.client.agent, own.case.id, ownReq.id),
    ])
      expect(res.status).toBe(403);
  });
});
