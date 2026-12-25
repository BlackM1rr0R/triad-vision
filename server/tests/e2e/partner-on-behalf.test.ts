import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { TEST_UPLOADS_DIR } from '../helpers/testEnv';
import { asAdmin, asClient, sessionAgent } from '../helpers/api';
import { prisma, waitFor } from '../helpers/db';
import { createUser, uniq } from '../helpers/factories';
import { binaryParser, makePdf, PDF } from '../helpers/files';
import { TEMPLATE_PERMS } from '../../src/lib/partnerAccess/permissions';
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

// Partner on-behalf routes (lib/partnerPortal/onBehalfRoutes.ts): ownership scoping, passport view rule, permissions.
describe('partner on behalf: access', () => {
  it('another partner gets 404 on contract, paper upload and payment-visit routes; passport only for the own partner', async () => {
    const admin = await asAdmin();
    const own = await referrerWithLogin(admin, uniq('Ilqar Own '));
    const other = await referrerWithLogin(admin, uniq('Rauf Other '));
    const { client, case: c } = await ownedCase(own.id);
    await prisma.user.update({ where: { id: client.user.id }, data: { passportNumber: 'C01234567' } });

    expectStatus(await own.agent.get(`/api/partner/cases/${c.id}/contract`), 200);
    expectStatus(await other.agent.get(`/api/partner/cases/${c.id}/contract`), 404);
    expectStatus(await other.agent.get(`/api/partner/cases/${c.id}/contract/file`), 404);
    expectStatus(await other.agent.post(`/api/partner/cases/${c.id}/contract/paper`).attach('file', await makePdf('x'), { filename: 'x.pdf', ...PDF }), 404);
    expectStatus(await other.agent.post(`/api/partner/cases/${c.id}/payment-visit/confirm`), 404);
    // No payment-recording route exists for partners.
    expect((await own.agent.post(`/api/partner/cases/${c.id}/payment`).send({ amount: 1 })).status).toBeGreaterThanOrEqual(400);

    const ownDetail = expectStatus(await own.agent.get(`/api/partner/cases/${c.id}`), 200).body.case;
    expect(JSON.stringify(ownDetail)).toContain('C01234567');
    expectStatus(await other.agent.get(`/api/partner/cases/${c.id}`), 404);
  });

  it('keeps the passport masked when viewPassport is off and refuses the paper upload without contractPaper', async () => {
    const admin = await asAdmin();
    const p = await referrerWithLogin(admin, uniq('Elnur Perm '));
    const { client, case: c } = await ownedCase(p.id);
    await prisma.user.update({ where: { id: client.user.id }, data: { passportNumber: 'C01234567' } });
    const row = await prisma.partnerAccess.findUnique({ where: { partnerId: p.id } });
    const base = TEMPLATE_PERMS.FULL;
    const perms = { ...base, viewPassport: false, contractPaper: false };
    await prisma.partnerAccess.upsert({ where: { partnerId: p.id }, create: { partnerId: p.id, template: 'CUSTOM', perms: perms as never }, update: { template: 'CUSTOM', perms: perms as never } });
    const detail = expectStatus(await p.agent.get(`/api/partner/cases/${c.id}`), 200).body.case;
    expect(JSON.stringify(detail)).not.toContain('C01234567');
    expect((await p.agent.post(`/api/partner/cases/${c.id}/contract/paper`).attach('file', await makePdf('x'), { filename: 'x.pdf', ...PDF })).status).toBe(403);
  });
});
