import fs from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { asStaff, asSuperAdmin, type Agent } from '../helpers/api';
import { prisma } from '../helpers/db';
import { createCaseVia, expectStatus } from '../helpers/workflow';
import { asCandidate, asCompany, createVacancy } from './vacancies.fixtures';
import { cleanOps } from './ops.fixtures';
import { invalidateAccess } from '../../src/lib/access/store.js';
import { SKILL_VIDEO_DIR, skillVideoPath } from '../../src/lib/skillVideos/media.js';
import { INTRO_MAX_BYTES } from '../../src/lib/skillVideos/core.js';

/**
 * Employer candidate comparison, the 45-second self-introduction (a skill video tagged "intro") and the public
 * "Sizə uyğun iş" quiz. Compare + video rules: lib/employerCompare.ts, lib/skillVideos; quiz: lib/jobMatch.
 */

beforeEach(async () => {
  await cleanOps();
  for (const f of fs.readdirSync(SKILL_VIDEO_DIR)) fs.rmSync(skillVideoPath(f), { force: true });
});

const box = (type: string, body: Buffer) => {
  const h = Buffer.alloc(8);
  h.writeUInt32BE(8 + body.length, 0);
  h.write(type, 4, 'latin1');
  return Buffer.concat([h, body]);
};

/** A tiny well-formed MP4 with the given duration. */
const mp4 = (seconds = 30, pad = 4096) => {
  const ftyp = box('ftyp', Buffer.concat([Buffer.from('isom'), Buffer.from([0, 0, 2, 0]), Buffer.from('isomiso2')]));
  const mvhd = Buffer.alloc(100);
  mvhd.writeUInt32BE(1000, 12);
  mvhd.writeUInt32BE(seconds * 1000, 16);
  return Buffer.concat([ftyp, box('free', Buffer.alloc(pad, 1)), box('moov', box('mvhd', mvhd))]);
};

const uploadIntro = (agent: Agent, file: Buffer = mp4(30), consent = true) =>
  agent
    .post('/api/skill-videos')
    .field('title', 'Mənim təqdimatım')
    .field('skill', 'intro')
    .field('source', 'UPLOADED')
    .field('consent', String(consent))
    .attach('file', file, { filename: 'intro.mp4', contentType: 'video/mp4' });

const setup = async () => {
  const staff = await asStaff();
  const employer = await asCompany();
  const other = await asCompany();
  const vacancy = await createVacancy({ companyId: employer.company.id });
  const otherVacancy = await createVacancy({ companyId: other.company.id });
  const candidates = [await asCandidate({ profession: 'LKW-Fahrer' }), await asCandidate({ profession: 'Koch', germanLevel: 'A2' }), await asCandidate({ profession: 'Elektriker' })];
  const apps = [
    await prisma.vacancyApplication.create({ data: { vacancyId: vacancy.id, userId: candidates[0].user.id, status: 'PROPOSED' } }),
    await prisma.vacancyApplication.create({ data: { vacancyId: vacancy.id, userId: candidates[1].user.id, status: 'INTERVIEW' } }),
  ];
  // linked to ANOTHER employer only
  const foreign = await prisma.vacancyApplication.create({ data: { vacancyId: otherVacancy.id, userId: candidates[2].user.id, status: 'PROPOSED' } });
  return { staff, employer, other, vacancy, candidates, apps, foreign };
};

const approve = async (staff: Agent, id: string) => expectStatus(await staff.post(`/api/admin/skill-videos/${id}/approve`).send({}), 200);

describe('employer compare', () => {
  it('compares two linked candidates with list data only (no contact, passport or identity fields)', async () => {
    const { employer, apps, candidates } = await setup();
    await prisma.germanExam.create({ data: { userId: candidates[0].user.id, provider: 'GOETHE', level: 'B1', status: 'PASSED', passed: true } });
    const res = await employer.agent.get(`/api/company/candidates/compare?ids=${apps[0].id},${apps[1].id}`);
    expectStatus(res, 200);
    const items = res.body.items as Record<string, unknown>[];
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ applicationId: apps[0].id, name: 'Ali M.', profession: 'LKW-Fahrer', experienceYears: 5, germanLevel: 'B1', germanCertificate: true, drivingLicence: 'B, C, CE', applicationStatus: 'PROPOSED', introVideo: null });
    expect(items[1]).toMatchObject({ germanCertificate: false, applicationStatus: 'INTERVIEW' });
    const json = JSON.stringify(res.body);
    for (const bad of ['phone', 'email', 'passport', 'birthDate', 'address', 'lastName', 'userId', '+994501112233', 'Nizami', 'Məmmədov', candidates[0].user.email]) expect(json).not.toContain(bad);
  });

  it('refuses a candidate of another employer, a wrong number of ids and other roles', async () => {
    const { employer, other, apps, foreign, candidates } = await setup();
    const notMine = await employer.agent.get(`/api/company/candidates/compare?ids=${apps[0].id},${foreign.id}`);
    expect([403, 404]).toContain(notMine.status);
    expect(JSON.stringify(notMine.body)).not.toContain('Elektriker');
    expect((await employer.agent.get(`/api/company/candidates/compare?ids=${apps[0].id}`)).status).toBe(400);
    expect((await employer.agent.get(`/api/company/candidates/compare?ids=${apps[0].id},${apps[1].id},${foreign.id},${apps[0].id}x`)).status).toBe(400);
    // the other employer cannot read these two either
    expect([403, 404]).toContain((await other.agent.get(`/api/company/candidates/compare?ids=${apps[0].id},${apps[1].id}`)).status);
    // a candidate is not an employer
    expect([401, 403]).toContain((await candidates[0].agent.get(`/api/company/candidates/compare?ids=${apps[0].id},${apps[1].id}`)).status);
  });
});

describe('45-second self-introduction video', () => {
  it('has tighter limits than other skill videos', async () => {
    const { candidates } = await setup();
    const c = candidates[0];
    expect((await uploadIntro(c.agent, mp4(60))).body.error).toBe('VIDEO_TOO_LONG');
    const big = await uploadIntro(c.agent, mp4(30, INTRO_MAX_BYTES + 1024));
    expect(big.status).toBe(400);
    expect(big.body.error).toBe('VIDEO_TOO_LARGE');
    expect(fs.readdirSync(SKILL_VIDEO_DIR)).toEqual([]);
    const ok = await uploadIntro(c.agent, mp4(40));
    expect(ok.status).toBe(201);
    expect(ok.body.video).toMatchObject({ skill: 'intro', durationSec: 40, consent: true, status: 'PENDING' });
  }, 120_000);

  it('is visible to a linked employer only while approved and consented; withdrawing consent hides it at once', async () => {
    const { staff, employer, other, apps, candidates } = await setup();
    const up = await uploadIntro(candidates[0].agent);
    const id = up.body.video.id as string;
    const compareIntro = async () => (await employer.agent.get(`/api/company/candidates/compare?ids=${apps[0].id},${apps[1].id}`)).body.items[0].introVideo as { id: string } | null;

    // not approved yet
    expect(await compareIntro()).toBeNull();
    expect((await employer.agent.get(`/api/company/skill-videos/${id}/file`)).status).toBe(404);

    await approve(staff.agent, id);
    expect((await compareIntro())?.id).toBe(id);
    const file = await employer.agent.get(`/api/company/skill-videos/${id}/file`).set('Range', 'bytes=0-99');
    expect(file.status).toBe(206); // authenticated streaming with Range
    // no public URL, not for an unlinked employer
    expect((await other.agent.get(`/api/company/skill-videos/${id}/file`)).status).toBe(404);
    expect([401, 403, 404]).toContain((await (await import('../helpers/api')).anon().get(`/api/company/skill-videos/${id}/file`)).status);

    // consent withdrawn: gone everywhere for the employer, immediately
    expectStatus(await candidates[0].agent.patch(`/api/skill-videos/${id}`).send({ consent: false }), 200);
    expect(await compareIntro()).toBeNull();
    expect((await employer.agent.get(`/api/company/skill-videos/${id}/file`)).status).toBe(404);
    expect((await employer.agent.get('/api/company/skill-videos')).body.items).toEqual([]);
    // the candidate still owns it; consent again restores it
    expect((await candidates[0].agent.get(`/api/skill-videos/${id}/file`)).status).toBe(200);
    expectStatus(await candidates[0].agent.patch(`/api/skill-videos/${id}`).send({ consent: true }), 200);
    expect((await compareIntro())?.id).toBe(id);
  });
});

describe('staff case scope on candidate videos', () => {
  it('a scoped STAFF cannot view or delete an out-of-scope client video; in scope they can', async () => {
    const { employer: _e, candidates } = await setup();
    const sup = await asSuperAdmin();
    const scoped = await asStaff();
    expectStatus(await sup.agent.put(`/api/admin/access/scope/users/${scoped.user.id}`).send({ caseScope: 'ASSIGNED' }), 200);
    invalidateAccess(scoped.user.id);

    const mine = candidates[0];
    const theirs = candidates[1];
    const mineCase = await createCaseVia(mine.agent);
    await createCaseVia(theirs.agent);
    await prisma.case.update({ where: { id: mineCase.id }, data: { assignedStaffId: scoped.user.id } });
    const vMine = (await uploadIntro(mine.agent)).body.video.id as string;
    const vTheirs = (await uploadIntro(theirs.agent)).body.video.id as string;

    const denied = await scoped.agent.get(`/api/admin/skill-videos/${vTheirs}/file`);
    expect(denied.status).toBe(403);
    expect(denied.body.error).toBe('OUT_OF_SCOPE');
    expect((await scoped.agent.delete(`/api/admin/skill-videos/${vTheirs}`)).status).toBe(403);
    expect(await prisma.skillVideo.count({ where: { id: vTheirs } })).toBe(1);
    // the review queue only lists videos in scope
    const queue = expectStatus(await scoped.agent.get('/api/admin/skill-videos?status=ALL'), 200).body.items as { id: string }[];
    expect(queue.map((v) => v.id)).toEqual([vMine]);

    expect((await scoped.agent.get(`/api/admin/skill-videos/${vMine}/file`)).status).toBe(200);
    expectStatus(await scoped.agent.delete(`/api/admin/skill-videos/${vMine}`), 200);
    expect(await prisma.skillVideo.count({ where: { id: vMine } })).toBe(0);
    // the stored file goes with the row
    expect(fs.readdirSync(SKILL_VIDEO_DIR)).toHaveLength(1);
  });
});

describe('public job-match quiz', () => {
  const answers = { area: 'truck-driver', experience: 'y3_5', german: 'B1', family: 'alone', region: 'any', start: 'now' };

  it('returns only active vacancies and never an employer name', async () => {
    const { employer, vacancy } = await setup();
    const closed = await createVacancy({ companyId: employer.company.id, status: 'CLOSED', slug: 'closed-lkw' });
    const draft = await createVacancy({ companyId: employer.company.id, status: 'DRAFT', slug: 'draft-lkw' });
    const expired = await createVacancy({ companyId: employer.company.id, slug: 'expired-lkw', closesAt: new Date(Date.now() - 86_400_000) });
    const { anon } = await import('../helpers/api');
    const res = await anon().post('/api/job-match').send(answers);
    expect(res.status).toBe(200);
    const ids = (res.body.items as { vacancy: { id: string } }[]).map((i) => i.vacancy.id);
    expect(ids).toContain(vacancy.id);
    for (const v of [closed, draft, expired]) expect(ids).not.toContain(v.id);
    const json = JSON.stringify(res.body);
    expect(json).not.toContain(employer.company.name);
    expect(res.body.items[0].vacancy.companyName).toBeNull();
    expect(res.body.items[0].score).toBeGreaterThanOrEqual(40);
    // another profession area does not list the driver job
    const cook = await anon().post('/api/job-match').send({ ...answers, area: 'cook' });
    expect((cook.body.items as { vacancy: { id: string } }[]).map((i) => i.vacancy.id)).not.toContain(vacancy.id);
  });

  it('validates the answers and accepts nothing personal', async () => {
    const { anon } = await import('../helpers/api');
    expect((await anon().post('/api/job-match').send({ ...answers, area: 'astronaut' })).status).toBe(400);
    expect((await anon().post('/api/job-match').send({ ...answers, email: 'x@y.de' })).status).toBe(400);
    expect((await anon().post('/api/job-match').send({})).status).toBe(400);
  });
});
