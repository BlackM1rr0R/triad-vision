import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaseStatus } from '@prisma/client';
import { anon, asAdmin, asClient, asStaff, asSuperAdmin } from '../helpers/api';
import { prisma, settle, waitFor } from '../helpers/db';
import { uniq } from '../helpers/factories';
import { expectStatus } from '../helpers/workflow';
import { createPulseForCase } from '../../src/lib/stagePulse/service.js';
import { runPipelineDigests } from '../../src/lib/employerPipeline/digest.js';
import { asCandidate, asCompany, cleanJobs } from './vacancies.fixtures';

const mails = vi.hoisted(() => [] as { to: string; subject: string; html: string }[]);
vi.mock('../../src/lib/mailer.js', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../../src/lib/mailer.js')>();
  return {
    ...mod,
    sendMail: async (to: string, subject: string, html: string) => {
      mails.push({ to, subject, html });
      return mod.sendMail(to, subject, html);
    },
  };
});

beforeEach(async () => {
  mails.length = 0;
  await cleanJobs();
});

const makeCase = async (status: CaseStatus, opts: { client?: Awaited<ReturnType<typeof asClient>>; staffId?: string | null } = {}) => {
  const client = opts.client ?? (await asClient({ locale: 'de' }));
  const c = await prisma.case.create({ data: { clientId: client.user.id, number: `TV-2026-${uniq('p')}`, profession: 'Pflegefachkraft', status, assignedStaffId: opts.staffId ?? null } });
  return { client, c };
};

describe('stage pulse', () => {
  it('creates one in-app pulse per case and milestone, no e-mail, then enforces the 7-day cooldown', async () => {
    const { client, c } = await makeCase('CONTRACT_SIGNED');
    const p = await createPulseForCase(c.id, 'CONTRACT_SIGNED');
    expect(p).toMatchObject({ milestone: 'CONTRACT_SIGNED', answeredAt: null });
    expect(await createPulseForCase(c.id, 'CONTRACT_SIGNED')).toBeNull();
    await settle();
    expect(await prisma.notification.count({ where: { userId: client.user.id, type: 'PULSE' } })).toBe(1);
    expect(mails.filter((m) => m.to === client.user.email)).toHaveLength(0);

    await prisma.case.update({ where: { id: c.id }, data: { status: 'EMBASSY_REVIEW' } });
    expect(await createPulseForCase(c.id, 'EMBASSY_REVIEW')).toBeNull(); // pulse of 0 days ago
    await prisma.stagePulse.updateMany({ where: { caseId: c.id }, data: { sentAt: new Date(Date.now() - 8 * 86_400_000) } });
    expect(await createPulseForCase(c.id, 'EMBASSY_REVIEW')).toMatchObject({ milestone: 'EMBASSY_REVIEW' });
  });

  it('the setting switches it off', async () => {
    await prisma.setting.upsert({ where: { key: 'stagePulse' }, create: { key: 'stagePulse', value: { enabled: false } }, update: { value: { enabled: false } } });
    const { c } = await makeCase('CONTRACT_SIGNED');
    expect(await createPulseForCase(c.id, 'CONTRACT_SIGNED')).toBeNull();
    await prisma.setting.delete({ where: { key: 'stagePulse' } });
  });

  it('the client answers own pulse once; another client gets 404, anonymous 401', async () => {
    const { client, c } = await makeCase('APPOINTMENT_SCHEDULED');
    const p = (await createPulseForCase(c.id, 'APPOINTMENT_SCHEDULED'))!;
    const other = await asClient();
    expectStatus(await other.agent.post(`/api/pulse/${p.id}/answer`).send({ score: 5 }), 404);
    expectStatus(await anon().post(`/api/pulse/${p.id}/answer`).send({ score: 5 }), 401);
    expect((await other.agent.get('/api/pulse/open')).body.pulse).toBeNull();
    expect((await client.agent.get('/api/pulse/open')).body.pulse).toMatchObject({ id: p.id, milestone: 'APPOINTMENT_SCHEDULED' });
    expectStatus(await client.agent.post(`/api/pulse/${p.id}/answer`).send({ score: 9 }), 400);
    expectStatus(await client.agent.post(`/api/pulse/${p.id}/answer`).send({ score: 4, comment: 'x'.repeat(1001) }), 400);
    expectStatus(await client.agent.post(`/api/pulse/${p.id}/answer`).send({ score: 4, comment: 'Termin dauerte lange' }), 200);
    expectStatus(await client.agent.post(`/api/pulse/${p.id}/answer`).send({ score: 5 }), 409);
    expect((await client.agent.get('/api/pulse/open')).body.pulse).toBeNull();
  });

  it('a scoped STAFF does not see comments of out-of-scope cases; admin sees all', async () => {
    const sup = await asSuperAdmin();
    const staff = await asStaff();
    const mine = await makeCase('CONTRACT_SIGNED', { staffId: staff.user.id });
    const foreign = await makeCase('CONTRACT_SIGNED');
    for (const [x, text] of [[mine, 'in-scope-comment'], [foreign, 'out-of-scope-comment']] as const) {
      const p = (await createPulseForCase(x.c.id, 'CONTRACT_SIGNED'))!;
      expectStatus(await x.client.agent.post(`/api/pulse/${p.id}/answer`).send({ score: 3, comment: text }), 200);
    }
    expectStatus(await sup.agent.put(`/api/admin/access/scope/users/${staff.user.id}`).send({ caseScope: 'ASSIGNED' }), 200);
    const res = await staff.agent.get('/api/admin/surveys/pulse');
    expectStatus(res, 200);
    expect(JSON.stringify(res.body)).toContain('in-scope-comment');
    expect(JSON.stringify(res.body)).not.toContain('out-of-scope-comment');
    expect(res.body.answered).toBe(1);

    const admin = await asAdmin();
    const all = await admin.agent.get('/api/admin/surveys/pulse');
    expect(JSON.stringify(all.body)).toContain('out-of-scope-comment');
    expectStatus(await staff.agent.put('/api/admin/surveys/pulse/settings').send({ enabled: false }), 403);
  });

  it('is deleted with the client account data (cascade)', async () => {
    const { client, c } = await makeCase('CONTRACT_SIGNED');
    await createPulseForCase(c.id, 'CONTRACT_SIGNED');
    await prisma.user.delete({ where: { id: client.user.id } });
    expect(await prisma.stagePulse.count({ where: { caseId: c.id } })).toBe(0);
  });
});

describe('weekly employer e-mail', () => {
  it('lists candidates as first name + last initial, once per week, nothing personal', async () => {
    const employer = await asCompany();
    const cand = await asCandidate({ firstName: 'Orxan', lastName: 'Həsənov', passportNumber: 'C7654321' });
    await prisma.case.create({ data: { number: uniq('TV-'), clientId: cand.user.id, profession: 'LKW-Fahrer', companyId: employer.company.id, status: 'CONTRACT_SENT' } });
    const stranger = await asCandidate({ firstName: 'Fremd', lastName: 'Person' });
    await prisma.case.create({ data: { number: uniq('TV-'), clientId: stranger.user.id, profession: 'LKW-Fahrer', status: 'CONTRACT_SENT' } });

    await employer.agent.put('/api/company/pipeline/preferences').send({ weeklyDigest: true }).expect(200);
    const monday = new Date('2026-11-16T06:00:00Z');
    expect(await runPipelineDigests(monday)).toMatchObject({ sent: 1 });
    expect(await runPipelineDigests(monday)).toMatchObject({ sent: 0 });
    const mail = await waitFor(async () => mails.find((m) => m.to === employer.user.email));
    expect(mail.html).toContain('Orxan H.');
    for (const bad of ['Həsənov', 'C7654321', cand.user.email, 'Fremd']) expect(mail.html).not.toContain(bad);
    expect(mail.html).toContain('/company/pipeline');
  });
});
