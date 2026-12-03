import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { TEST_UPLOADS_DIR } from '../helpers/testEnv';
import { asAdmin, asStaff, sessionAgent } from '../helpers/api';
import { prisma } from '../helpers/db';
import { createUser, uniq } from '../helpers/factories';
import { makePdf, PDF } from '../helpers/files';
import { expectStatus } from '../helpers/workflow';

// Referrer vs partner firm (lib/partners/caseLink.ts): Case.referrerId and Case.partnerId are separate links; a client
// opened by a referrer only gets the e-mail verification link and the referrer uploads after it; /admin/referrers
// edit / delete and referral codes (lib/referrers/code.ts).

beforeEach(() => {
  fs.mkdirSync(path.join(TEST_UPLOADS_DIR, 'private'), { recursive: true });
  fs.mkdirSync(path.join(TEST_UPLOADS_DIR, 'public'), { recursive: true });
});

type Admin = Awaited<ReturnType<typeof asAdmin>>;
const text = { az: 'x', de: 'x', en: 'x', ru: 'x' };
const vacancy = () => prisma.vacancy.create({ data: { slug: uniq('job-'), title: text, description: text, city: 'Berlin', status: 'OPEN', positions: 5, publishedAt: new Date() } });

const referrerWithLogin = async (admin: Admin, name: string, extra: Record<string, unknown> = {}) => {
  const res = expectStatus(await admin.agent.post('/api/admin/referrers').send({ name, ...extra }), 201).body.referrer as { id: string };
  const login = await createUser({ role: 'AGENT', firstName: name, lastName: 'Ref', locale: 'az' });
  await prisma.referralPartner.update({ where: { id: res.id }, data: { userId: login.user.id } });
  return { id: res.id, name, agent: sessionAgent(login.token) };
};

let n = 0;
/** The referrer opens a client account and the application for a vacancy in one go. */
const referredClient = async (agent: ReturnType<typeof sessionAgent>) => {
  n++;
  const email = `refl${Date.now()}${n}@test.local`;
  const v = await vacancy();
  const body = expectStatus(
    await agent.post('/api/partner/clients').send({
      firstName: 'Aysel',
      lastName: `Məmmədova${n}`,
      email,
      phone: `+994 50 ${String(500 + n).padStart(3, '0')} 11 22`,
      passportNumber: `C${String(20000000 + n)}`,
      clientAgreed: true,
      vacancyId: v.id,
    }),
    201,
  ).body as { client: { id: string }; caseId: string };
  return { userId: body.client.id, caseId: body.caseId, email };
};

describe('referrer and partner firm are separate links', () => {
  it('assigning a firm in the Drive keeps the referrer link, ownership and the portal view; workflow return detaches the firm only', async () => {
    const admin = await asAdmin();
    const ref = await referrerWithLogin(admin, uniq('Rəşad Ref '));
    const { userId, caseId } = await referredClient(ref.agent);
    expect(await prisma.case.findUniqueOrThrow({ where: { id: caseId } })).toMatchObject({ referrerId: ref.id, partnerId: null });

    const firm = await prisma.referralPartner.create({ data: { name: uniq('Firma GmbH '), partnerType: 'COMPANY' } });
    const r = expectStatus(await admin.agent.post('/api/admin/client-folders/partner').send({ cases: [caseId], partnerId: firm.id }), 200).body;
    expect(r.results[0]).toMatchObject({ caseId, ok: true });

    expect(await prisma.case.findUniqueOrThrow({ where: { id: caseId } })).toMatchObject({ referrerId: ref.id, partnerId: firm.id });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: userId } })).ownerPartnerId).toBe(ref.id);
    // The referrer still sees the client and the case.
    const items = expectStatus(await ref.agent.get('/api/partner/cases'), 200).body.items as { id: string }[];
    expect(items.map((c) => c.id)).toContain(caseId);
    // The admin list names both.
    const list = expectStatus(await admin.agent.get('/api/admin/cases').query({ partnerId: ref.id }), 200).body;
    const row = (list.cases ?? list.items).find((x: { id: string }) => x.id === caseId);
    expect(row.referrer).toMatchObject({ id: ref.id });
    expect(row.partner).toMatchObject({ id: firm.id });

    // Removing the firm leaves the referrer.
    expectStatus(await admin.agent.post('/api/admin/client-folders/partner').send({ cases: [caseId], partnerId: null }), 200);
    expect(await prisma.case.findUniqueOrThrow({ where: { id: caseId } })).toMatchObject({ referrerId: ref.id, partnerId: null });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: userId } })).ownerPartnerId).toBe(ref.id);
  });
});

describe('client opened by a referrer', () => {
  it('gets only the verification e-mail; uploads and submit wait for it (409), resend is offered', async () => {
    const admin = await asAdmin();
    const ref = await referrerWithLogin(admin, uniq('Nərmin Ref '));
    const { userId, caseId } = await referredClient(ref.agent);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user).toMatchObject({ isActive: true, emailVerifiedAt: null });
    expect(await prisma.emailVerificationToken.count({ where: { userId, usedAt: null } })).toBe(1);

    const detail = expectStatus(await ref.agent.get(`/api/partner/cases/${caseId}`), 200).body.case;
    expect(detail.cabinet).toMatchObject({ clientEmailVerified: false, canUpload: false, submit: false });
    const reqId = (detail.requirements as { id: string; stage: string }[]).find((x) => x.stage === 'INITIAL')!.id;
    const up = async (name: string) => ref.agent.post(`/api/partner/cases/${caseId}/documents`).field('requirementId', reqId).attach('file', await makePdf(name), { filename: `${name}.pdf`, ...PDF });
    expect(expectStatus(await up('pasport'), 409).body.error).toBe('CLIENT_EMAIL_NOT_VERIFIED');
    expect(expectStatus(await ref.agent.post(`/api/partner/cases/${caseId}/submit`), 409).body.error).toBe('CLIENT_EMAIL_NOT_VERIFIED');

    expectStatus(await ref.agent.post(`/api/partner/cases/${caseId}/verification`), 200);
    expect(await prisma.auditLog.count({ where: { action: 'PARTNER_CLIENT_VERIFICATION_SENT', target: `user:${userId}` } })).toBe(1);

    await prisma.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
    expectStatus(await up('pasport2'), 201);
    expect(expectStatus(await ref.agent.post(`/api/partner/cases/${caseId}/verification`), 409).body.error).toBe('CLIENT_ALREADY_VERIFIED');
    // Nothing to sign yet: the reminder is refused; the referrer never signs.
    expect(expectStatus(await ref.agent.post(`/api/partner/cases/${caseId}/remind-sign`), 409).body.error).toBe('NOTHING_TO_SIGN');
  });
});

describe('/admin/referrers: edit, delete, referral code', () => {
  it('codes are REF-NNNN or custom and unique; ADMIN edits (audited), staff may not; delete soft-falls back to deactivate', async () => {
    const admin = await asAdmin();
    const staff = await asStaff();
    const auto = await referrerWithLogin(admin, uniq('Auto Ref '));
    expect((await prisma.referralPartner.findUniqueOrThrow({ where: { id: auto.id } })).code).toMatch(/^REF-\d{4,}$/);
    const code = uniq('VIP').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
    const custom = await referrerWithLogin(admin, uniq('Custom Ref '), { code });
    expect((await prisma.referralPartner.findUniqueOrThrow({ where: { id: custom.id } })).code).toBe(code);
    expect(expectStatus(await admin.agent.post('/api/admin/referrers').send({ name: uniq('Dup Ref '), code }), 409).body.error).toBe('PARTNER_CODE_TAKEN');
    const tree = expectStatus(await admin.agent.get('/api/admin/referrers'), 200).body.items as { id: string; code: string | null }[];
    expect(tree.find((x) => x.id === custom.id)?.code).toBe(code);
    // The sign-up code is shown in the portal profile.
    expect(expectStatus(await custom.agent.get('/api/partner/me'), 200).body.partner.code).toBe(code);

    expectStatus(await staff.agent.patch(`/api/admin/referrers/${auto.id}`).send({ note: 'x' }), 403);
    expectStatus(await staff.agent.delete(`/api/admin/referrers/${auto.id}`), 403);
    const newName = uniq('Renamed Ref ');
    expect(expectStatus(await admin.agent.patch(`/api/admin/referrers/${auto.id}`).send({ name: newName, phone: '+994 50 111 22 33', note: 'VIP' }), 200).body.changed).toEqual(
      expect.arrayContaining(['name', 'phone', 'note']),
    );
    expect(await prisma.auditLog.count({ where: { action: 'REFERRER_UPDATED', target: auto.id } })).toBe(1);
    expect(expectStatus(await admin.agent.patch(`/api/admin/referrers/${auto.id}`).send({ code }), 409).body.error).toBe('PARTNER_CODE_TAKEN');

    // With a client: only deactivated.
    await referredClient(custom.agent);
    const soft = expectStatus(await admin.agent.delete(`/api/admin/referrers/${custom.id}`), 200).body;
    expect(soft).toMatchObject({ deleted: false, deactivated: true });
    expect((await prisma.referralPartner.findUniqueOrThrow({ where: { id: custom.id } })).active).toBe(false);
    // Without clients: deleted.
    expect(expectStatus(await admin.agent.delete(`/api/admin/referrers/${auto.id}`), 200).body).toMatchObject({ deleted: true });
    expect(await prisma.referralPartner.findUnique({ where: { id: auto.id } })).toBeNull();
    expect(await prisma.auditLog.count({ where: { action: 'REFERRER_DELETED', target: auto.id } })).toBe(1);
  });
});
