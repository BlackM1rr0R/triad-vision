import { describe, expect, it } from 'vitest';
import type { CaseStatus } from '@prisma/client';
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { asClient, asStaff } from '../helpers/api';
import { prisma, waitFor } from '../helpers/db';
import { uniq } from '../helpers/factories';
import { binaryParser, makePdf, PDF, SIGNATURE_DATA_URL } from '../helpers/files';
import { expectStatus } from '../helpers/workflow';
import { asCandidate, createCompany, createVacancy } from './vacancies.fixtures';
import { staffConfirmContract } from '../../src/lib/caseFlow.js';
import { ballInCourtFor } from '../../src/lib/clientProcess/ballInCourt.js';

/**
 * Case contracts V2 (lib/caseContracts): staff upload their own PDF with marked signature places.
 *   Əmək müqaviləsi: the client signs first, then Triad Vision (which approves it); staff may return it with a reason.
 *   İş müqaviləsi: RETIRED — the Əmək müqaviləsi is the only contract. After it is approved the client pays, staff record
 *   it and open the embassy documents ("Davam et"); the German documents (main contract) are sent from "Fertig" only
 *   after the embassy documents are accepted.
 * Plus: applying to a vacancy starts the client's one active application (case).
 */

const BASE = '/api/admin/case-contracts/cases';
const CLIENT_BOX = { role: 'CANDIDATE', page: 1, x: 60, y: 100, w: 200, h: 50 };
const TRIAD_BOX = { role: 'STAFF', page: 1, x: 320, y: 100, w: 200, h: 50 };

const setup = async (status: CaseStatus = 'DOCUMENTS_REVIEW') => {
  const company = await prisma.company.create({ data: { name: `Spedition ${uniq('v2')} GmbH`, legalForm: 'GmbH', status: 'ACTIVE' } });
  const client = await asClient({ firstName: 'Rauf', lastName: 'Həsənov', locale: 'az' });
  const c = await prisma.case.create({ data: { clientId: client.user.id, number: `TV-2026-${uniq('v2')}`, profession: 'Berufskraftfahrer', status, companyId: company.id } });
  const staff = await asStaff({ firstName: 'Leyla', lastName: 'Staff' });
  await prisma.case.update({ where: { id: c.id }, data: { assignedStaffId: staff.user.id } });
  return { company, client, c, staff };
};

type Agent = Awaited<ReturnType<typeof asStaff>>['agent'];
const upload = async (agent: Agent, caseId: string, step: 'LABOUR' | 'WORK', files: { name: string; boxes: object[] }[], extra: Record<string, unknown> = {}) => {
  let r = agent.post(`${BASE}/${caseId}/upload`).field('meta', JSON.stringify({ step, placements: files.map((f) => f.boxes), ...extra }));
  for (const f of files) r = r.attach('files', await makePdf(f.name, 2), { filename: `${f.name}.pdf`, ...PDF });
  return r;
};
const candidateOf = (requestId: string) => prisma.signatureSigner.findFirstOrThrow({ where: { requestId, role: 'CANDIDATE' } });
const completed = (id: string) =>
  waitFor(async () => {
    const r = await prisma.signatureRequest.findUniqueOrThrow({ where: { id } });
    return r.status === 'COMPLETED' && r.driveNodeId ? r : null;
  });

describe('case contracts V2: own PDF, signature places, client first', () => {
  it('inspect lists the pages and form fields of a PDF', async () => {
    const { staff } = await setup();
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    doc.getForm().createTextField('Unterschrift_Arbeitnehmer').addToPage(page, { x: 50, y: 80, width: 180, height: 40 });
    const out = expectStatus(await staff.agent.post(`${BASE.replace('/cases', '')}/inspect`).attach('file', Buffer.from(await doc.save()), { filename: 'form.pdf', ...PDF }), 200).body;
    expect(out.pageCount).toBe(1);
    expect(out.fields).toEqual([expect.objectContaining({ name: 'Unterschrift_Arbeitnehmer', type: 'text', page: 1 })]);
  });

  it('Əmək müqaviləsi: places are required; client signs first, then Triad Vision → approved, signed PDF in the drive and on the case', async () => {
    const { client, c, staff } = await setup();
    // Places: client + Triad Vision are both required; the İş müqaviləsi is retired (no second contract).
    expect(expectStatus(await upload(staff.agent, c.id, 'LABOUR', [{ name: 'emek', boxes: [CLIENT_BOX] }]), 400).body.error).toBe('TRIAD_PLACE_REQUIRED');
    expect(expectStatus(await upload(staff.agent, c.id, 'LABOUR', [{ name: 'emek', boxes: [TRIAD_BOX] }]), 400).body.error).toBe('CLIENT_PLACE_REQUIRED');
    expect(expectStatus(await upload(staff.agent, c.id, 'WORK', [{ name: 'is', boxes: [CLIENT_BOX] }]), 409).body.error).toBe('WORK_CONTRACT_RETIRED');

    const sent = expectStatus(await upload(staff.agent, c.id, 'LABOUR', [{ name: 'emek', boxes: [CLIENT_BOX, TRIAD_BOX] }]), 201).body;
    expect(sent.caseContract).toBe(true);
    const [id] = sent.signatureRequestIds as string[];
    const r = await prisma.signatureRequest.findUniqueOrThrow({ where: { id }, include: { signers: { orderBy: { order: 'asc' } } } });
    expect(r).toMatchObject({ contractKind: 'LABOUR', contractFlow: 'V2', isCaseContract: true, companyId: null, status: 'SENT' });
    expect(r.signers.map((s) => [s.role, s.order])).toEqual([
      ['CANDIDATE', 1],
      ['STAFF', 2],
    ]);
    expect((await prisma.case.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('CONTRACT_SENT');

    // Triad Vision cannot sign before the client.
    expectStatus(await staff.agent.post(`${BASE}/${c.id}/triad-sign`).send({ step: 'LABOUR', mode: 'TYPE', typedName: 'Leyla Staff', agree: true }), 409);
    const portal = expectStatus(await client.agent.get(`/api/account/case-contracts/cases/${c.id}`), 200).body.steps[0];
    expect(portal).toMatchObject({ state: 'CLIENT_TO_SIGN', myTurn: true, flow: 'V2' });
    // The cabinet status line says what is required.
    expect(expectStatus(await client.agent.get('/api/account/next-step'), 200).body.statusLine).toMatchObject({ stage: 'SIGN_LABOUR', required: true });

    const cand = r.signers[0];
    expectStatus(await client.agent.post(`/api/signatures/my/${cand.id}/sign`).send({ mode: 'DRAW', signature: SIGNATURE_DATA_URL, agree: true }), 200);
    const mid = expectStatus(await staff.agent.get(`${BASE}/${c.id}`), 200).body.steps[0];
    expect(mid).toMatchObject({ state: 'TRIAD_TO_SIGN', canTriadSign: true, canReturn: true });
    expect(expectStatus(await client.agent.get('/api/account/next-step'), 200).body.statusLine).toMatchObject({ stage: 'LABOUR_TRIAD', required: false });

    // Triad Vision agrees and signs: completed + approved at once; the case waits for the İş müqaviləsi.
    expectStatus(await staff.agent.post(`${BASE}/${c.id}/triad-sign`).send({ step: 'LABOUR', mode: 'TYPE', typedName: 'Leyla Staff', agree: true }), 200);
    const done = await completed(id);
    await waitFor(async () => (await prisma.signatureRequest.findUniqueOrThrow({ where: { id } })).approvedAt);
    expect((await prisma.case.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('CONTRACT_SIGNED');
    // Signed copies per document for the client too: its own pages + the certificate of completion.
    const signed0 = expectStatus(await client.agent.get(`/api/signatures/my/${cand.id}/document?part=0`).buffer(true).parse(binaryParser), 200);
    expect(decodeURIComponent(String(signed0.headers['content-disposition']))).toContain('emek-signed.pdf');
    expect((await PDFDocument.load(signed0.body as Buffer)).getPageCount()).toBeGreaterThan(2);
    const file = await prisma.driveNode.findUniqueOrThrow({ where: { id: done.driveNodeId! }, include: { parent: true } });
    expect(file.parent?.name).toBe('Əmək müqaviləsi');
    // Signatures are stamped into the places: no signature page appended (only the certificate).
    const finalDoc = await prisma.document.findUniqueOrThrow({ where: { id: done.finalDocumentId! } });
    expect(finalDoc).toMatchObject({ caseId: c.id, stage: 'CONTRACT_SIGNED' });
    await waitFor(async () => prisma.notification.findFirst({ where: { userId: client.user.id, type: 'CASE_CONTRACT_APPROVED' } }));
    // Single contract: no İş müqaviləsi can be sent and the contracts panel lists it as retired.
    expect(expectStatus(await upload(staff.agent, c.id, 'WORK', [{ name: 'is', boxes: [CLIENT_BOX] }]), 409).body.error).toBe('WORK_CONTRACT_RETIRED');
    expect(expectStatus(await staff.agent.get(`${BASE}/${c.id}`), 200).body.steps[1]).toMatchObject({ step: 'WORK', state: 'NOT_SENT', blockedReason: 'WORK_CONTRACT_RETIRED' });
    // "Confirm contract" is not blocked any more: it moves the case on to the embassy documents.
    await staffConfirmContract(c.id, staff.user.id);
    expect((await prisma.case.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('EMBASSY_DOCUMENTS');
  });

  it('interim PDF: after the client signs, staff see the client signature before Triad Vision signs; the original stays untouched; next step / ball follow V2', async () => {
    const { client, c, staff } = await setup();
    const [id] = expectStatus(await upload(staff.agent, c.id, 'LABOUR', [{ name: 'emek', boxes: [CLIENT_BOX, TRIAD_BOX] }]), 201).body.signatureRequestIds as string[];
    const get = (url: string) => staff.agent.get(url).buffer(true).parse(binaryParser);
    const images = async (buf: Buffer) => {
      const page = (await PDFDocument.load(buf)).getPages()[0];
      return page.node.Resources()?.lookupMaybe(PDFName.of('XObject'), PDFDict)?.keys().length ?? 0;
    };
    const original = expectStatus(await get(`/api/admin/signatures/${id}/document?version=original`), 200).body as Buffer;
    // Nobody signed yet: "current" is the original.
    expect(Buffer.compare(expectStatus(await get(`/api/admin/signatures/${id}/document?version=current`), 200).body as Buffer, original)).toBe(0);

    const cand = await candidateOf(id);
    expectStatus(await client.agent.post(`/api/signatures/my/${cand.id}/sign`).send({ mode: 'DRAW', signature: SIGNATURE_DATA_URL, agree: true }), 200);
    const current = await get(`/api/admin/signatures/${id}/document?version=current`);
    expectStatus(current, 200);
    expect(current.headers['content-type']).toContain('application/pdf');
    const interim = current.body as Buffer;
    expect(Buffer.compare(interim, original)).not.toBe(0);
    expect(await images(interim)).toBeGreaterThan(await images(original));
    // The default while signing is the interim copy too; the original is unchanged.
    expect(Buffer.compare(expectStatus(await get(`/api/admin/signatures/${id}/document`), 200).body as Buffer, interim)).toBe(0);
    expect(Buffer.compare(expectStatus(await get(`/api/admin/signatures/${id}/document?version=original`), 200).body as Buffer, original)).toBe(0);
    // The client's own copy shows their signature as well.
    const mine = await client.agent.get(`/api/signatures/my/${cand.id}/document`).buffer(true).parse(binaryParser);
    expect(await images(expectStatus(mine, 200).body as Buffer)).toBeGreaterThan(await images(original));

    // Staff next step and ball: Triad Vision signs now (the client has signed) — not "client not invited yet".
    const next = expectStatus(await staff.agent.get(`/api/admin/cases/${c.id}/next-step`), 200).body.nextStep;
    expect(next.steps[0]).toMatchObject({ code: 'TRIAD_SIGN_AFTER_CLIENT' });
    expect(await ballInCourtFor(c.id)).toMatchObject({ side: 'TEAM', reason: 'TRIAD_SIGN_CONTRACT' });

    // Triad Vision signs → approved; the next step is the İş müqaviləsi, not "confirm the contract".
    expectStatus(await staff.agent.post(`${BASE}/${c.id}/triad-sign`).send({ step: 'LABOUR', mode: 'TYPE', typedName: 'Leyla Staff', agree: true }), 200);
    await completed(id);
    await waitFor(async () => (await prisma.signatureRequest.findUniqueOrThrow({ where: { id } })).approvedAt);
    const after = expectStatus(await staff.agent.get(`/api/admin/cases/${c.id}/next-step`), 200).body.nextStep;
    // Unpaid: the client pays in the office first (ball with the client); staff record it with "Ödəniş alındı".
    expect(after.steps[0]).toMatchObject({ code: 'AWAIT_PAYMENT' });
    expect(after.steps.map((x: { code: string }) => x.code)).not.toContain('CONFIRM_CONTRACT');
    expect(after.steps[0].actions.map((a: { id: string }) => a.id)).toEqual(['RECORD_PAYMENT']);
    expect(await ballInCourtFor(c.id)).toMatchObject({ side: 'CLIENT', reason: 'PAY_OFFICE' });
    // Unlock before the payment: refused (STAFF), an ADMIN+ override needs a reason.
    expect(expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/embassy-unlock`).send({}), 409).body.error).toBe('PAYMENT_NOT_RECORDED');
    expect(expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/embassy-unlock`).send({ force: true, reason: 'Sabah ödəyəcək' }), 403).body.error).toBe('OVERRIDE_NOT_ALLOWED');
    // Owner's order: recording the payment does NOT move the case; staff open the embassy documents explicitly.
    expect(expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/payment`).send({ amountCents: 200000, currency: 'AZN', plan: 'NOW' }), 201).body).toMatchObject({ movedOn: false, plan: 'NOW', paidCents: 200000 });
    expect((await prisma.case.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('CONTRACT_SIGNED');
    const note = await waitFor(() => prisma.notification.findFirst({ where: { userId: client.user.id, type: 'CASE_PAYMENT_RECEIVED' } }));
    expect(note.body).toContain('tezliklə səfirlik sənədlərini yükləmək üçün bölmə açılacaq');
    const paid = expectStatus(await staff.agent.get(`/api/admin/cases/${c.id}/next-step`), 200).body.nextStep;
    expect(paid.steps[0]).toMatchObject({ code: 'UNLOCK_EMBASSY_DOCS', actions: [{ id: 'GO_EMBASSY_DOCS', request: { path: `/admin/cases/${c.id}/embassy-unlock` } }] });
    expect(await ballInCourtFor(c.id)).toMatchObject({ side: 'TEAM', reason: 'SEND_WORK_CONTRACT' });
    // "Davam et — səfirlik sənədlərini aç" → EMBASSY_DOCUMENTS, the client is told to upload.
    expect(expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/embassy-unlock`).send({}), 201).body).toMatchObject({ movedOn: true, forced: false });
    expect((await prisma.case.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('EMBASSY_DOCUMENTS');
    expect(await prisma.documentRequirement.count({ where: { caseId: c.id, stage: 'EMBASSY' } })).toBeGreaterThan(0);
    const up = await waitFor(() => prisma.notification.findFirst({ where: { userId: client.user.id, type: 'EMBASSY_DOCS_REQUESTED' } }));
    expect(up.title).toBe('Səfirlik sənədlərinizi yükləyin');
    expect(await prisma.auditLog.count({ where: { action: 'CASE_EMBASSY_UNLOCKED', target: c.id } })).toBe(1);
    // While the client uploads: no main contract step yet (it comes after the embassy documents are accepted).
    const uploading = expectStatus(await staff.agent.get(`/api/admin/cases/${c.id}/next-step`), 200).body.nextStep;
    expect([...uploading.steps, ...uploading.rest].map((x: { code: string }) => x.code)).not.toContain('SEND_MAIN_CONTRACT');
    const ball = await ballInCourtFor(c.id);
    expect(ball).toMatchObject({ side: 'CLIENT' });
    expect(ball!.items.some((i) => i.side === 'TEAM' && i.reason === 'SEND_MAIN_CONTRACT')).toBe(false);
  });

  it('Əmək müqaviləsi returned with a reason: the client sees it, a new version can be uploaded', async () => {
    const { client, c, staff } = await setup();
    const [id] = expectStatus(await upload(staff.agent, c.id, 'LABOUR', [{ name: 'emek', boxes: [CLIENT_BOX, TRIAD_BOX] }]), 201).body.signatureRequestIds as string[];
    const cand = await candidateOf(id);
    expectStatus(await client.agent.post(`/api/signatures/my/${cand.id}/sign`).send({ mode: 'TYPE', typedName: 'Rauf Həsənov', agree: true }), 200);
    expectStatus(await staff.agent.post(`${BASE}/${c.id}/return`).send({ step: 'LABOUR', reason: 'Səhv tarix' }), 200);
    const r = await prisma.signatureRequest.findUniqueOrThrow({ where: { id } });
    expect(r).toMatchObject({ status: 'CANCELLED', returnReason: 'Səhv tarix' });
    const portal = expectStatus(await client.agent.get(`/api/account/case-contracts/cases/${c.id}`), 200).body.steps[0];
    expect(portal).toMatchObject({ state: 'RETURNED', returnReason: 'Səhv tarix' });
    await waitFor(async () => prisma.notification.findFirst({ where: { userId: client.user.id, type: 'CASE_CONTRACT_RETURNED' } }));
    // The case still waits in CONTRACT_SENT: «Status əməliyyatları» offers sending a new version (contractResend).
    expect(expectStatus(await staff.agent.get(`/api/admin/cases/${c.id}`), 200).body.case).toMatchObject({ status: 'CONTRACT_SENT', contractResend: true, contractV2: true });
    expect(expectStatus(await staff.agent.get(`${BASE}/${c.id}`), 200).body.steps[0]).toMatchObject({ state: 'RETURNED', blockedReason: null });
    const [next] = expectStatus(await upload(staff.agent, c.id, 'LABOUR', [{ name: 'emek-2', boxes: [CLIENT_BOX, TRIAD_BOX] }]), 201).body.signatureRequestIds as string[];
    // The new version is the case contract; the returned request stays cancelled (archived, with its reason).
    expect(await prisma.signatureRequest.findUniqueOrThrow({ where: { id: next } })).toMatchObject({ status: 'SENT', isCaseContract: true });
    expect(await prisma.signatureRequest.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: 'CANCELLED', returnReason: 'Səhv tarix' });
    expect((await prisma.contract.findUniqueOrThrow({ where: { caseId: c.id } })).signatureRequestId).toBe(next);
    expect(expectStatus(await staff.agent.get(`/api/admin/cases/${c.id}`), 200).body.case).toMatchObject({ status: 'CONTRACT_SENT', contractResend: false });
    expect(expectStatus(await client.agent.get(`/api/account/case-contracts/cases/${c.id}`), 200).body.steps[0]).toMatchObject({ state: 'CLIENT_TO_SIGN', myTurn: true });
    // It can be returned and sent again once more.
    expectStatus(await staff.agent.post(`${BASE}/${c.id}/return`).send({ step: 'LABOUR', reason: 'Yenə səhv' }), 200);
    expectStatus(await upload(staff.agent, c.id, 'LABOUR', [{ name: 'emek-3', boxes: [CLIENT_BOX, TRIAD_BOX] }]), 201);
  });

  it('Əmək müqaviləsi of several PDFs: one signing for the client, one Triad Vision signature approves the set, signed copies per file in the drive', async () => {
    const { client, c, staff } = await setup();
    // Every file needs a client place; Triad Vision needs at least one place in the set.
    expect(expectStatus(await upload(staff.agent, c.id, 'LABOUR', [{ name: 'emek', boxes: [CLIENT_BOX, TRIAD_BOX] }, { name: 'elave', boxes: [TRIAD_BOX] }]), 400).body.error).toBe('CLIENT_PLACE_REQUIRED');
    expect(expectStatus(await upload(staff.agent, c.id, 'LABOUR', [{ name: 'emek', boxes: [CLIENT_BOX] }, { name: 'elave', boxes: [CLIENT_BOX] }]), 400).body.error).toBe('TRIAD_PLACE_REQUIRED');

    const sent = expectStatus(await upload(staff.agent, c.id, 'LABOUR', [{ name: 'emek', boxes: [CLIENT_BOX, TRIAD_BOX] }, { name: 'elave', boxes: [{ ...CLIENT_BOX, page: 2 }] }]), 201).body;
    expect(sent.signatureRequestIds).toHaveLength(1);
    const [id] = sent.signatureRequestIds as string[];
    const r = await prisma.signatureRequest.findUniqueOrThrow({ where: { id } });
    expect(r).toMatchObject({ contractKind: 'LABOUR', contractFlow: 'V2', isCaseContract: true, status: 'SENT', originalPages: 4 });
    expect(r.parts).toEqual([
      { name: 'emek.pdf', from: 1, pages: 2 },
      { name: 'elave.pdf', from: 3, pages: 2 },
    ]);
    // The places of the second file moved to its pages in the merged PDF.
    expect((r.placements as { role: string; page: number }[]).map((p) => [p.role, p.page])).toEqual([
      ['CANDIDATE', 1],
      ['STAFF', 1],
      ['CANDIDATE', 4],
    ]);
    expect(expectStatus(await staff.agent.get(`${BASE}/${c.id}`), 200).body.steps[0].request.files).toEqual([
      { name: 'emek.pdf', pages: 2 },
      { name: 'elave.pdf', pages: 2 },
    ]);
    expect(expectStatus(await client.agent.get(`/api/account/case-contracts/cases/${c.id}`), 200).body.steps[0]).toMatchObject({ files: ['emek.pdf', 'elave.pdf'], myTurn: true });

    // The client signs once (both files), then Triad Vision → approved; the case moves to CONTRACT_SIGNED.
    const cand = await candidateOf(id);
    expect(expectStatus(await client.agent.get(`/api/signatures/my/${cand.id}`), 200).body.request).toMatchObject({ contractKind: 'LABOUR', files: [{ name: 'emek.pdf', pages: 2 }, { name: 'elave.pdf', pages: 2 }] });
    // Each document opens on its own (its own pages), while the client still signs once.
    const part0 = expectStatus(await client.agent.get(`/api/signatures/my/${cand.id}/document?part=0`).buffer(true).parse(binaryParser), 200);
    expect(part0.headers['content-type']).toContain('application/pdf');
    expect(decodeURIComponent(String(part0.headers['content-disposition']))).toContain('emek.pdf');
    expect((await PDFDocument.load(part0.body as Buffer)).getPageCount()).toBe(2);
    const part1 = expectStatus(await client.agent.get(`/api/signatures/my/${cand.id}/document?part=1`).buffer(true).parse(binaryParser), 200);
    expect(decodeURIComponent(String(part1.headers['content-disposition']))).toContain('elave.pdf');
    expectStatus(await client.agent.get(`/api/signatures/my/${cand.id}/document?part=5`), 404);
    expectStatus(await client.agent.post(`/api/signatures/my/${cand.id}/sign`).send({ mode: 'DRAW', signature: SIGNATURE_DATA_URL, agree: true }), 200);
    expectStatus(await staff.agent.post(`${BASE}/${c.id}/triad-sign`).send({ step: 'LABOUR', mode: 'TYPE', typedName: 'Leyla Staff', agree: true }), 200);
    await completed(id);
    await waitFor(async () => (await prisma.signatureRequest.findUniqueOrThrow({ where: { id } })).approvedAt);
    expect((await prisma.case.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('CONTRACT_SIGNED');
    // Signed copies per document for the client too: its own pages + the certificate of completion.
    const signed0 = expectStatus(await client.agent.get(`/api/signatures/my/${cand.id}/document?part=0`).buffer(true).parse(binaryParser), 200);
    expect(decodeURIComponent(String(signed0.headers['content-disposition']))).toContain('emek-signed.pdf');
    expect((await PDFDocument.load(signed0.body as Buffer)).getPageCount()).toBeGreaterThan(2);

    // One signed copy per file in "<client folder>/Əmək müqaviləsi" (each: its own pages + the certificate).
    const parts = (await prisma.signatureRequest.findUniqueOrThrow({ where: { id } })).parts as { name: string; driveNodeId: string }[];
    expect(parts.every((p) => !!p.driveNodeId)).toBe(true);
    const nodes = await prisma.driveNode.findMany({ where: { id: { in: parts.map((p) => p.driveNodeId) } }, include: { parent: true } });
    expect(nodes).toHaveLength(2);
    expect(nodes.every((n) => n.parent?.name === 'Əmək müqaviləsi')).toBe(true);
    expect(nodes.map((n) => n.name).sort()).toEqual([expect.stringContaining('elave'), expect.stringContaining('emek')]);
    // V2: the case page shows no old "check the signature" step.
    expect(expectStatus(await staff.agent.get(`/api/admin/cases/${c.id}`), 200).body.case).toMatchObject({ contractV2: true });
    expect(await ballInCourtFor(c.id)).not.toMatchObject({ reason: 'CHECK_SIGNATURE' });
  });

  it('single contract: after the Əmək müqaviləsi the case waits in CONTRACT_SIGNED; the employer stays hidden until the main contract was sent', async () => {
    const { client, c, staff, company } = await setup();
    const [lab] = expectStatus(await upload(staff.agent, c.id, 'LABOUR', [{ name: 'emek', boxes: [CLIENT_BOX, TRIAD_BOX] }]), 201).body.signatureRequestIds as string[];
    expectStatus(await client.agent.post(`/api/signatures/my/${(await candidateOf(lab)).id}/sign`).send({ mode: 'TYPE', typedName: 'Rauf Həsənov', agree: true }), 200);
    expectStatus(await staff.agent.post(`${BASE}/${c.id}/triad-sign`).send({ step: 'LABOUR', mode: 'TYPE', typedName: 'Leyla Staff', agree: true }), 200);
    await waitFor(async () => (await prisma.signatureRequest.findUniqueOrThrow({ where: { id: lab } })).approvedAt);
    expect((await prisma.case.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('CONTRACT_SIGNED');

    // No second contract can be sent; the employer is still hidden from the client.
    expect(expectStatus(await upload(staff.agent, c.id, 'WORK', [{ name: 'Arbeitsvertrag', boxes: [CLIENT_BOX] }]), 409).body.error).toBe('WORK_CONTRACT_RETIRED');
    expect(JSON.stringify(expectStatus(await client.agent.get(`/api/cases/${c.id}`), 200).body.case)).not.toContain(company.name);

    // Staff move the case on (sending the Fertig documents does the same); the client's portal lists the one contract only.
    await staffConfirmContract(c.id, staff.user.id);
    expect((await prisma.case.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('EMBASSY_DOCUMENTS');
    const portal = expectStatus(await client.agent.get(`/api/account/case-contracts/cases/${c.id}`), 200).body.steps;
    expect(portal[0]).toMatchObject({ step: 'LABOUR', state: 'APPROVED' });
    expect(portal[1]).toMatchObject({ step: 'WORK', state: 'NOT_SENT' });

    // Embassy documents alone do not reveal the employer; the main contract (a Fertig send) does.
    const { revealedCompanyIdsForClient } = await import('../../src/lib/caseContracts/employerVisibility.js');
    expect((await revealedCompanyIdsForClient(client.user.id)).has(company.id)).toBe(false);
    await prisma.case.update({ where: { id: c.id }, data: { status: 'EMBASSY_REVIEW' } });
    const blocked = await staff.agent.post(`/api/admin/cases/${c.id}/actions`).send({ action: 'SCHEDULE_APPOINTMENT', at: '2026-12-20T09:00:00+04:00', place: 'Embassy Baku' });
    expect([blocked.status, blocked.body.error]).toEqual([409, 'MAIN_CONTRACT_NOT_SENT']);
    await prisma.caseReadyDocsSend.create({ data: { caseId: c.id, fileCount: 1, newCount: 1, files: [] } });
    expect((await revealedCompanyIdsForClient(client.user.id)).has(company.id)).toBe(true);
  });
});

describe('one active application per client', () => {
  it('applying to a vacancy starts the case; a second application is refused while it runs', async () => {
    const company = await createCompany();
    const v1 = await createVacancy({ companyId: company.id });
    const v2 = await createVacancy({ companyId: company.id });
    const cand = await asCandidate();
    const res = expectStatus(await cand.agent.post(`/api/vacancies/${v1.slug}/apply`).send({}), 201).body;
    expect(res.caseId).toBeTruthy();
    const kase = await prisma.case.findUniqueOrThrow({ where: { id: res.caseId } });
    expect(kase).toMatchObject({ clientId: cand.user.id, vacancyId: v1.id, status: 'DOCUMENTS_PENDING' });

    const again = expectStatus(await cand.agent.post(`/api/vacancies/${v2.slug}/apply`).send({}), 409).body;
    expect(again).toMatchObject({ error: 'ACTIVE_CASE_EXISTS', caseId: kase.id });
    expect(expectStatus(await cand.agent.get(`/api/vacancies/${v2.slug}/me`), 200).body.activeCase).toMatchObject({ id: kase.id });
    expect(expectStatus(await cand.agent.post('/api/cases').send({ vacancyId: v2.id }), 409).body).toMatchObject({ error: 'ACTIVE_CASE_EXISTS', caseId: kase.id });

    // After the case ended a new one can be opened.
    await prisma.case.update({ where: { id: kase.id }, data: { status: 'CANCELLED' } });
    expect(expectStatus(await cand.agent.post(`/api/vacancies/${v2.slug}/apply`).send({}), 201).body.caseId).not.toBe(kase.id);
  });
});
