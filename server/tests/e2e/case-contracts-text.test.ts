import { describe, expect, it } from 'vitest';
import { asAdmin, asClient, asStaff } from '../helpers/api';
import { prisma } from '../helpers/db';
import { uniq } from '../helpers/factories';
import { makePdf, PDF } from '../helpers/files';
import { expectStatus } from '../helpers/workflow';

/**
 * Əmək müqaviləsi (lib/caseContracts):
 *   - "Mətni yaz": staff write the text (prefilled from the LABOUR template), placeholders are filled and the text is
 *     rendered to a PDF with signature places for the client and Triad Vision; added PDFs join the same request (parts).
 *   - "Yenidən göndər": a running request is withdrawn with a reason (also after the client signed), then sent again.
 *   - A withdrawn request's files disappear from the client's received documents / case view (staff keep them).
 */

const BASE = '/api/admin/case-contracts/cases';
const BODY = '# Əmək müqaviləsi\n\n{{triad.name}} və {{client.fullName}} (pasport {{client.passportNumber}}), müraciət {{case.number}}.\n\n## 1. Predmet\n- bir\n- iki\n\nTarix: {{today}}';
const CLIENT_BOX = { role: 'CANDIDATE', page: 1, x: 60, y: 100, w: 200, h: 50 };
const TRIAD_BOX = { role: 'STAFF', page: 1, x: 320, y: 100, w: 200, h: 50 };

const setup = async () => {
  const client = await asClient({ firstName: 'Nigar', lastName: 'Əliyeva', locale: 'az' });
  await prisma.user.update({ where: { id: client.user.id }, data: { passportNumber: 'C7654321' } });
  const c = await prisma.case.create({ data: { clientId: client.user.id, number: `TV-2026-${uniq('tx')}`, profession: 'Pflegekraft', status: 'DOCUMENTS_REVIEW' } });
  const staff = await asStaff({ firstName: 'Kamran', lastName: 'Staff' });
  await prisma.case.update({ where: { id: c.id }, data: { assignedStaffId: staff.user.id } });
  return { client, c, staff };
};

type Agent = Awaited<ReturnType<typeof asStaff>>['agent'];
const send = async (agent: Agent, caseId: string, meta: Record<string, unknown>, files: string[] = []) => {
  let r = agent.post(`${BASE}/${caseId}/upload`).field('meta', JSON.stringify({ step: 'LABOUR', placements: files.map(() => []), ...meta }));
  for (const f of files) r = r.attach('files', await makePdf(f, 2), { filename: `${f}.pdf`, ...PDF });
  return r;
};
const receivedIds = async (agent: Agent, caseId: string) =>
  (expectStatus(await agent.get(`/api/cases/${caseId}/received-documents`), 200).body.groups as { kind: string; files: { id: string }[] }[]).flatMap((g) => g.files.map((f) => ({ kind: g.kind, id: f.id })));

describe('Əmək müqaviləsi: text mode, re-send, withdrawn files', () => {
  it('text draft + text-mode send with an added PDF creates ONE request with parts and both signature places', async () => {
    const { c, staff } = await setup();
    const draft = expectStatus(await staff.agent.get(`${BASE}/${c.id}/text-draft`), 200).body;
    expect(draft).toMatchObject({ canSaveTemplate: false });
    expect(typeof draft.body).toBe('string');

    // Staff may not save the template; ADMIN+ may.
    expectStatus(await send(staff.agent, c.id, { text: { body: BODY, saveAsTemplate: true } }), 403);

    const out = expectStatus(await send(staff.agent, c.id, { text: { body: BODY } }, ['elave']), 201).body;
    expect(out.signatureRequestIds).toHaveLength(1);
    expect(out.missing).toEqual([]);
    const r = await prisma.signatureRequest.findUniqueOrThrow({ where: { id: out.signatureRequestIds[0] } });
    expect(r).toMatchObject({ contractKind: 'LABOUR', contractFlow: 'V2', isCaseContract: true, status: 'SENT' });
    const parts = r.parts as { name: string; from: number; pages: number }[];
    expect(parts).toHaveLength(2);
    expect(parts[0]).toMatchObject({ from: 1 });
    expect(parts[1]).toMatchObject({ name: 'elave.pdf', pages: 2 });
    const roles = (r.placements as { role: string; page: number }[]).map((p) => p.role).sort();
    expect(roles).toEqual(['CANDIDATE', 'STAFF']);
    expect((await prisma.case.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('CONTRACT_SENT');

    // Text only (no files): one PDF with the places on its last page.
    const admin = await asAdmin();
    const only = expectStatus(await send(admin.agent, c.id, { text: { body: BODY, saveAsTemplate: true } }), 201).body;
    const r2 = await prisma.signatureRequest.findUniqueOrThrow({ where: { id: only.signatureRequestIds[0] } });
    expect(r2.parts).toBeNull();
    expect((r2.placements as unknown[]).length).toBe(2);
    expect(await prisma.contractTemplate.findFirst({ where: { kind: 'LABOUR', body: BODY } })).not.toBeNull();
    // Added PDFs without places are refused outside text mode.
    expectStatus(await send(staff.agent, c.id, {}, ['x']), 400);
  });

  it('re-send before the client signed and after the client signed (Triad Vision not yet); withdrawn files are hidden from the client', async () => {
    const { client, c, staff } = await setup();
    const upload = async () => {
      const r = staff.agent
        .post(`${BASE}/${c.id}/upload`)
        .field('meta', JSON.stringify({ step: 'LABOUR', placements: [[CLIENT_BOX, TRIAD_BOX]] }))
        .attach('files', await makePdf('emek', 1), { filename: 'emek.pdf', ...PDF });
      return expectStatus(await r, 201).body.signatureRequestIds[0] as string;
    };
    const first = await upload();
    expect(expectStatus(await staff.agent.get(`${BASE}/${c.id}`), 200).body.steps[0]).toMatchObject({ canReturn: true });
    const before = await receivedIds(client.agent, c.id);
    expect(before.filter((d) => d.kind === 'CONTRACT')).toHaveLength(1);
    const firstDoc = before.find((d) => d.kind === 'CONTRACT')!.id;

    // "Yenidən göndər" before the client signed: withdraw with a reason, then send again.
    expectStatus(await staff.agent.post(`${BASE}/${c.id}/return`).send({ step: 'LABOUR', reason: 'Səhvən göndərildi' }), 200);
    expect(await prisma.signatureRequest.findUniqueOrThrow({ where: { id: first } })).toMatchObject({ status: 'CANCELLED' });
    expect((await receivedIds(client.agent, c.id)).some((d) => d.kind === 'CONTRACT')).toBe(false);
    const caseView = expectStatus(await client.agent.get(`/api/cases/${c.id}`), 200).body;
    const view = caseView.case ?? caseView;
    expect(view.contract?.file ?? null).toBeNull();
    expect((view.otherDocuments as { id: string }[]).some((d) => d.id === firstDoc)).toBe(false);
    // Staff keep the file (history).
    expect(await prisma.document.findUnique({ where: { id: firstDoc } })).not.toBeNull();

    const second = await upload();
    const after = (await receivedIds(client.agent, c.id)).filter((d) => d.kind === 'CONTRACT');
    expect(after).toHaveLength(1);
    expect(after[0].id).not.toBe(firstDoc);

    // After the client signed, before Triad Vision: still withdrawable and sent again.
    const cand = await prisma.signatureSigner.findFirstOrThrow({ where: { requestId: second, role: 'CANDIDATE' } });
    expectStatus(await client.agent.post(`/api/signatures/my/${cand.id}/sign`).send({ mode: 'TYPE', typedName: 'Nigar Əliyeva', agree: true }), 200);
    expect(expectStatus(await staff.agent.get(`${BASE}/${c.id}`), 200).body.steps[0]).toMatchObject({ canReturn: true, state: 'TRIAD_TO_SIGN' });
    expectStatus(await staff.agent.post(`${BASE}/${c.id}/return`).send({ step: 'LABOUR', reason: 'Məbləğ dəyişdi' }), 200);
    expect((await receivedIds(client.agent, c.id)).some((d) => d.kind === 'CONTRACT')).toBe(false);
    const third = await upload();
    expect(await prisma.signatureRequest.findUniqueOrThrow({ where: { id: third } })).toMatchObject({ status: 'SENT', isCaseContract: true });
    expect((await receivedIds(client.agent, c.id)).filter((d) => d.kind === 'CONTRACT')).toHaveLength(1);
  });
});
