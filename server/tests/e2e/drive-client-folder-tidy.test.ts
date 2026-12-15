import { describe, expect, it } from 'vitest';
import { asAdmin, asClient, asStaff, asSuperAdmin } from '../helpers/api';
import { prisma } from '../helpers/db';
import { expectStatus } from '../helpers/workflow';
import { ensureCaseFolder, syncCaseFolder } from '../../src/lib/drive/caseFolders.js';
import { ensureSection } from '../../src/lib/drive/roots.js';
import { ensureVacancyRoot } from '../../src/lib/drive/vacancyFolders.js';
import { keepSentInMainContractFolder } from '../../src/lib/drive/clientTidy.js';
import fs from 'node:fs/promises';
import { newStorageKey, storagePath } from '../../src/lib/drive/storage.js';

const newCase = async (firstName: string, lastName: string) => {
  const client = await asClient({ firstName, lastName });
  return expectStatus(await client.agent.post('/api/cases').send({ visaType: 'WORK', profession: 'Aşpaz' }), 201).body.case as { id: string; number: string };
};

const folder = (parentId: string, name: string) => prisma.driveNode.create({ data: { space: 'SHARED', kind: 'FOLDER', name, parentId }, select: { id: true } });
const file = (parentId: string, name: string, extra: Record<string, unknown> = {}) =>
  prisma.driveNode.create({ data: { space: 'SHARED', kind: 'FILE', name, parentId, storageKey: `k-${Math.random().toString(16).slice(2)}`, mimeType: 'application/pdf', size: 3, ...extra }, select: { id: true } });
const live = (parentId: string, name: string) => prisma.driveNode.findFirst({ where: { parentId, name, deletedAt: null }, select: { id: true, parentId: true } });

describe('client folder tidy (Botschaft merge, Əmək müqaviləsi routing)', () => {
  it('merges "Botschaftsunterlagen" into "Botschaft" and moves the signed Əmək müqaviləsi out of "Arbeitsvertrag"', async () => {
    const c = await newCase('Tidy', 'Merge');
    const root = (await ensureCaseFolder(c.id))!;
    const botschaft = await live(root, 'Botschaft');
    const legacy = await folder(root, 'Botschaftsunterlagen');
    const moved = await file(legacy.id, 'Antrag.pdf');
    const av = (await live(root, 'Arbeitsvertrag')) ?? (await folder(root, 'Arbeitsvertrag'));
    const signed = await file(av.id, `Əmək müqaviləsi – ${c.number} (imzalanmış).pdf`);
    const german = await file(av.id, 'Arbeitsvertrag Entwurf.pdf');
    const invoice = await file(av.id, 'Rechnung RE-1.pdf');

    await syncCaseFolder(c.id);

    expect(await prisma.driveNode.count({ where: { parentId: root, deletedAt: null, name: 'Botschaftsunterlagen' } })).toBe(0);
    expect(await prisma.driveNode.count({ where: { parentId: root, deletedAt: null, name: 'Botschaft' } })).toBe(1);
    const botschaftId = botschaft?.id ?? (await live(root, 'Botschaft'))!.id;
    expect((await prisma.driveNode.findUniqueOrThrow({ where: { id: moved.id } })).parentId).toBe(botschaftId);
    const emek = (await live(root, 'Əmək müqaviləsi'))!;
    expect((await prisma.driveNode.findUniqueOrThrow({ where: { id: signed.id } })).parentId).toBe(emek.id);
    expect((await prisma.driveNode.findUniqueOrThrow({ where: { id: german.id } })).parentId).toBe(av.id);
    const pay = (await live(emek.id, 'Ödəniş'))!;
    expect((await prisma.driveNode.findUniqueOrThrow({ where: { id: invoice.id } })).parentId).toBe(pay.id);
  });

  it('sent ready documents are also kept in "Arbeitsvertrag" (once)', async () => {
    const c = await newCase('Sent', 'Keep');
    const root = (await ensureCaseFolder(c.id))!;
    const elsewhere = await folder(root, 'Anderes');
    const outside = await prisma.driveNode.create({ data: { space: 'SHARED', kind: 'FOLDER', name: 'Fertig-Kopie', parentId: (await ensureSection('cases')) }, select: { id: true } });
    // A real stored file: the copy reads it from the store.
    const key = newStorageKey();
    await fs.writeFile(storagePath(key), Buffer.from('%PDF'));
    const out = await file(outside.id, 'Arbeitsvertrag-final.pdf', { storageKey: key, size: 4 });
    const inside = await file(elsewhere.id, 'Schon da.pdf');
    expect(await keepSentInMainContractFolder(root, [out.id, inside.id])).toBe(1); // the one inside the client folder is already there
    const av = (await live(root, 'Arbeitsvertrag'))!;
    expect(await prisma.driveNode.count({ where: { parentId: av.id, deletedAt: null, name: 'Arbeitsvertrag-final.pdf' } })).toBe(1);
  });
});

describe('deleting folders with final files', () => {
  it('only a super admin may delete a folder with final files, after confirming; others learn which file blocks', async () => {
    const su = await asSuperAdmin();
    const staff = await asStaff();
    const parent = await folder((await ensureSection('cases')), `Final-Test ${Date.now()}`);
    const f = await file(parent.id, 'Vertrag-final.pdf', { finalAt: new Date() });

    const blocked = expectStatus(await su.agent.post('/api/drive/bulk/delete').send({ ids: [parent.id] }), 200).body.results[0];
    expect(blocked).toMatchObject({ ok: false, error: 'FILE_FINAL', blocking: 'Vertrag-final.pdf' });
    // Staff / admins cannot override, even when they ask for it.
    const admin = await asAdmin();
    for (const a of [staff, admin]) {
      const r = expectStatus(await a.agent.post('/api/drive/bulk/delete').send({ ids: [parent.id], includeFinal: true }), 200).body.results[0];
      expect(r.ok).toBe(false);
    }
    const done = expectStatus(await su.agent.post('/api/drive/bulk/delete').send({ ids: [parent.id], includeFinal: true }), 200).body.results[0];
    expect(done.ok).toBe(true);
    expect((await prisma.driveNode.findUniqueOrThrow({ where: { id: f.id } })).deletedAt).not.toBeNull();
    expect(await prisma.auditLog.count({ where: { action: 'DRIVE_BULK_TRASHED', details: { path: '$.includeFinal', equals: true } } })).toBeGreaterThan(0);
  });
});

describe('deleting a partner cleans Stellenangebote', () => {
  it('the company folder named like the partner goes to the bin; the impact is listed first', async () => {
    const admin = await asAdmin();
    const created = expectStatus(await admin.agent.post('/api/admin/partners').send({ name: 'Firma Stelle GmbH', email: 'stelle@example.com' }), 201).body;
    const partnerId = created.partner.id as string;
    const stellen = await ensureVacancyRoot();
    const company = await folder(stellen, 'Firma Stelle GmbH');
    const other = await folder(stellen, 'Andere GmbH');

    const impact = expectStatus(await admin.agent.get(`/api/admin/partners/${partnerId}/delete-impact`), 200).body;
    expect(impact.stellenFolders.map((x: { name: string }) => x.name)).toEqual(['Firma Stelle GmbH']);
    expect(impact.partnerFolder).toMatchObject({ name: 'Firma Stelle GmbH' });

    const res = expectStatus(await admin.agent.delete(`/api/admin/partners/${partnerId}?force=1`), 200).body;
    expect(res.stellenFolders).toEqual(['Firma Stelle GmbH']);
    expect((await prisma.driveNode.findUniqueOrThrow({ where: { id: company.id } })).deletedAt).not.toBeNull();
    expect((await prisma.driveNode.findUniqueOrThrow({ where: { id: other.id } })).deletedAt).toBeNull();
  });
});
