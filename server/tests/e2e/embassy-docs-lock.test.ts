import { describe, expect, it } from 'vitest';
import { asAdmin, asClient } from '../helpers/api';
import { prisma } from '../helpers/db';
import { act, adminCase, clientCase, createCaseVia, expectStatus, reviewAll, sendContract, signContract, uploadDoc, uploadRequired } from '../helpers/workflow';

/**
 * Embassy documents locked until "Davam et — səfirlik sənədlərini aç" (owner QA 2026-12; replaces the early embassy
 * uploads): before EMBASSY_DOCUMENTS the case gets no EMBASSY rows, rows that exist (older cases) are hidden from the
 * client and uploads to them are refused with 409 EMBASSY_DOCS_LOCKED. After the unlock they appear and are uploadable.
 */

const embassyCount = (caseId: string) => prisma.documentRequirement.count({ where: { caseId, stage: 'EMBASSY' } });

describe('embassy documents locked before the unlock', () => {
  it('no rows while waiting for the contract; existing rows hidden and refused; open after the step', async () => {
    const client = await asClient();
    const admin = await asAdmin();
    const c = await createCaseVia(client.agent);

    // A (hand-made, like an older case) embassy row while the initial documents are still open: refused.
    const row = await prisma.documentRequirement.create({ data: { caseId: c.id, stage: 'EMBASSY', key: 'VIDEX', title: { az: 'V', de: 'V', en: 'V', ru: 'V' }, required: true } });
    const early = await uploadDoc(client.agent, c.id, row.id);
    expect(early.status).toBe(409);
    expect(early.body.error).toBe('EMBASSY_DOCS_LOCKED');
    await prisma.documentRequirement.delete({ where: { id: row.id } });

    // Initial documents accepted and the contract sent: no embassy rows are created any more.
    await uploadRequired(client.agent, c.id, 'INITIAL');
    expectStatus(await client.agent.post(`/api/cases/${c.id}/submit`), 200);
    await reviewAll(admin.agent, c.id, 'INITIAL');
    expectStatus(await sendContract(admin.agent, c.id), 201);
    await clientCase(client.agent, c.id);
    expect(await embassyCount(c.id)).toBe(0);

    // An older case that got its rows early: hidden from the client (case page, overview), refused on upload; staff see them.
    const old = await prisma.documentRequirement.create({ data: { caseId: c.id, stage: 'EMBASSY', key: 'VIDEX', title: { az: 'V', de: 'V', en: 'V', ru: 'V' }, required: true } });
    let detail = await clientCase(client.agent, c.id);
    expect(detail.requirements.some((r) => r.stage === 'EMBASSY')).toBe(false);
    const overview = expectStatus(await client.agent.get(`/api/doc-progress/cases/${c.id}`), 200).body.overview;
    expect(JSON.stringify(overview.requirements ?? [])).not.toContain(old.id);
    const refused = await uploadDoc(client.agent, c.id, old.id);
    expect(refused.status).toBe(409);
    expect(refused.body.error).toBe('EMBASSY_DOCS_LOCKED');
    expect((await adminCase(admin.agent, c.id)).requirements.some((r) => r.id === old.id)).toBe(true);

    // Signed and confirmed → EMBASSY_DOCUMENTS: the rows appear and can be uploaded.
    expectStatus(await signContract(client.agent, c.id), 200);
    const confirmed = expectStatus(await act(admin.agent, c.id, { action: 'CONFIRM_CONTRACT' }), 200);
    expect(confirmed.body.case.status).toBe('EMBASSY_DOCUMENTS');
    detail = await clientCase(client.agent, c.id);
    expect(detail.requirements.some((r) => r.id === old.id)).toBe(true);
    expectStatus(await uploadDoc(client.agent, c.id, old.id, 'videx.pdf'), 201);
  });
});
