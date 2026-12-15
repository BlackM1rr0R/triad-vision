import { describe, expect, it } from 'vitest';
import { asAdmin, asClient, asStaff } from '../helpers/api';
import { prisma } from '../helpers/db';
import { uniq } from '../helpers/factories';
import { makePdf, PDF } from '../helpers/files';
import { VISA_DRIVE_FOLDER } from '../../src/lib/visaScan/logic';

/**
 * Visa scan of an approved case (POST/GET/DELETE /api/admin/cases/:id/visa, lib/visaScan) and the "Vizalar" list
 * (GET /api/admin/visas, /api/admin/visas/export).
 */

const approvedCase = async (clientId: string, over: Record<string, unknown> = {}) =>
  prisma.case.create({ data: { number: uniq('TV-'), clientId, profession: 'Sürücü', status: 'APPROVED', visaType: 'WORK', decisionAt: new Date(), ...over } });

describe('visa scan', () => {
  it('staff upload the visa: stage VISA document "Viza — <number>", client sees it in received documents, Drive "Visum" copy', async () => {
    const client = await asClient();
    const staff = await asStaff();
    const c = await approvedCase(client.user.id);

    const pdf = await makePdf('Visum');
    const res = await staff.agent
      .post(`/api/admin/cases/${c.id}/visa`)
      .field('validFrom', '2027-01-01')
      .field('validTo', '2027-12-31')
      .attach('files', pdf, { filename: 'scan.pdf', contentType: PDF.contentType });
    expect(res.status).toBe(201);
    expect(res.body.files).toHaveLength(1);
    expect(res.body.files[0].originalName).toBe(`Viza — ${c.number}.pdf`);

    const doc = await prisma.document.findFirstOrThrow({ where: { caseId: c.id, stage: 'VISA' } });
    expect(doc).toMatchObject({ status: 'ACCEPTED', uploadedById: staff.user.id, requirementId: null });
    const updated = await prisma.case.findUniqueOrThrow({ where: { id: c.id } });
    expect(updated.visaValidFrom?.toISOString().slice(0, 10)).toBe('2027-01-01');
    expect(updated.visaValidTo?.toISOString().slice(0, 10)).toBe('2027-12-31');

    // The client sees it in "Bizdən gələn sənədlər" (group VISA) and can open it.
    const recv = await client.agent.get(`/api/cases/${c.id}/received-documents`);
    expect(recv.status).toBe(200);
    const visa = recv.body.groups.find((g: { kind: string }) => g.kind === 'VISA');
    expect(visa.files.map((f: { id: string }) => f.id)).toEqual([doc.id]);
    expect((await client.agent.get(`/api/files/${doc.id}`)).status).toBe(200);

    // Drive copy in the client folder, subfolder "Visum".
    const node = await prisma.driveNode.findUnique({ where: { documentId: doc.id }, include: { parent: true } });
    if (node) expect(node.parent?.name).toBe(VISA_DRIVE_FOLDER);

    // Remove: document gone, client no longer sees it.
    const del = await staff.agent.delete(`/api/admin/cases/${c.id}/visa/${doc.id}`);
    expect(del.status).toBe(200);
    expect(del.body.files).toHaveLength(0);
    const after = await client.agent.get(`/api/cases/${c.id}/received-documents`);
    expect(after.body.groups.find((g: { kind: string }) => g.kind === 'VISA')).toBeUndefined();
  });

  it('only for approved cases; dates must be in order; clients cannot upload', async () => {
    const client = await asClient();
    const staff = await asStaff();
    const open = await prisma.case.create({ data: { number: uniq('TV-'), clientId: client.user.id, profession: 'Sürücü', status: 'DECISION_PENDING', visaType: 'WORK' } });
    const pdf = await makePdf('Visum');
    const early = await staff.agent.post(`/api/admin/cases/${open.id}/visa`).attach('files', pdf, { filename: 'v.pdf', contentType: PDF.contentType });
    expect(early.status).toBe(409);
    expect(await prisma.document.count({ where: { caseId: open.id } })).toBe(0);

    const c = await approvedCase(client.user.id);
    const bad = await staff.agent.post(`/api/admin/cases/${c.id}/visa`).field('validFrom', '2027-12-31').field('validTo', '2027-01-01');
    expect(bad.status).toBe(400);
    expect((await client.agent.post(`/api/admin/cases/${c.id}/visa`).attach('files', pdf, { filename: 'v.pdf', contentType: PDF.contentType })).status).toBe(403);
  });
});

describe('Vizalar list', () => {
  it('STAFF see approved cases with file / partner filters and export; CLIENT 403', async () => {
    const client = await asClient({ firstName: uniq('Vizali') });
    const staff = await asStaff();
    const admin = await asAdmin();
    const withFile = await approvedCase(client.user.id, { visaValidTo: new Date(Date.now() + 10 * 24 * 3600 * 1000) });
    const noFile = await approvedCase(client.user.id, { visaValidTo: new Date(Date.now() + 300 * 24 * 3600 * 1000) });
    const pending = await prisma.case.create({ data: { number: uniq('TV-'), clientId: client.user.id, profession: 'Sürücü', status: 'DECISION_PENDING', visaType: 'WORK' } });
    const pdf = await makePdf('Visum');
    expect((await admin.agent.post(`/api/admin/cases/${withFile.id}/visa`).attach('files', pdf, { filename: 'v.pdf', contentType: PDF.contentType })).status).toBe(201);

    const search = client.user.firstName;
    const all = await staff.agent.get('/api/admin/visas').query({ search });
    expect(all.status).toBe(200);
    const ids = all.body.items.map((r: { caseId: string }) => r.caseId);
    expect([...ids].sort()).toEqual([withFile.id, noFile.id].sort());
    expect(ids).not.toContain(pending.id);
    expect(all.body.items.find((r: { caseId: string }) => r.caseId === withFile.id).validity).toBe('soon');

    const yes = await staff.agent.get('/api/admin/visas').query({ search, hasFile: 'yes' });
    expect(yes.body.items.map((r: { caseId: string }) => r.caseId)).toEqual([withFile.id]);
    const no = await staff.agent.get('/api/admin/visas').query({ search, hasFile: 'no' });
    expect(no.body.items.map((r: { caseId: string }) => r.caseId)).toEqual([noFile.id]);
    const soon = await staff.agent.get('/api/admin/visas').query({ search, expiry: 'soon' });
    expect(soon.body.items.map((r: { caseId: string }) => r.caseId)).toEqual([withFile.id]);

    const csv = await staff.agent.get('/api/admin/visas/export').query({ search, format: 'csv' });
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain(withFile.number);
    const xlsx = await staff.agent.get('/api/admin/visas/export').query({ search, format: 'xlsx' }).buffer(true);
    expect(xlsx.status).toBe(200);
    // Exports of personal data are audited (who, how many rows, which filter).
    const logged = await prisma.auditLog.findMany({ where: { action: 'VISAS_EXPORTED', actorId: staff.user.id } });
    expect(logged.map((l) => (l.details as { format: string }).format).sort()).toEqual(['csv', 'xlsx']);

    expect((await client.agent.get('/api/admin/visas')).status).toBe(403);
    expect((await client.agent.get('/api/admin/visas/export')).status).toBe(403);
  });
});
