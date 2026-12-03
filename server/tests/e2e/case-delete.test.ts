import { describe, expect, it } from 'vitest';
import { asAdmin, asClient, asStaff, asSuperAdmin } from '../helpers/api';
import { prisma, settle } from '../helpers/db';
import { createCaseVia, expectStatus } from '../helpers/workflow';
import { createCompany, createVacancy } from './vacancies.fixtures';
import { occupyingCounts } from '../../src/lib/vacancyPlaces/service.js';

/**
 * «Müraciəti sil» (SUPER_ADMIN only): soft delete (lib/caseArchive). The case disappears from the admin list, counts and
 * the client's cabinet; the client may start a new application; the row and an audit entry stay.
 */
describe('DELETE /api/admin/cases/:id (soft delete)', () => {
  it('super admin only; the case is hidden everywhere and the client can apply again', async () => {
    const client = await asClient();
    const c = await createCaseVia(client.agent);
    const admin = await asAdmin();
    const staff = await asStaff();
    const sa = await asSuperAdmin();

    // ADMIN / STAFF may not delete.
    expectStatus(await admin.agent.delete(`/api/admin/cases/${c.id}`), 403);
    expectStatus(await staff.agent.delete(`/api/admin/cases/${c.id}`), 403);
    expectStatus(await admin.agent.post('/api/admin/bulk/cases/delete').send({ selection: { ids: [c.id] } }), 403);
    expect((await prisma.case.findUniqueOrThrow({ where: { id: c.id } })).deletedAt).toBeNull();

    // Still one active application: a second one is refused.
    expect(expectStatus(await client.agent.post('/api/cases').send({ profession: 'Aşpaz' }), 409).body.error).toBe('ACTIVE_CASE_EXISTS');

    expect(expectStatus(await sa.agent.delete(`/api/admin/cases/${c.id}`), 200).body).toMatchObject({ ok: true, id: c.id, number: c.number });
    await settle();
    const row = await prisma.case.findFirst({ where: { id: c.id, deletedAt: { not: null } } });
    expect(row).toMatchObject({ deletedById: sa.user.id });
    expect(await prisma.auditLog.findFirst({ where: { action: 'CASE_DELETED', target: c.id } })).toBeTruthy();
    // Reads leave it out; a second delete is a 404.
    expect(await prisma.case.findUnique({ where: { id: c.id } })).toBeNull();
    expectStatus(await sa.agent.delete(`/api/admin/cases/${c.id}`), 404);

    // Hidden from the admin list / detail and from the client's cabinet.
    const list = expectStatus(await sa.agent.get('/api/admin/cases'), 200).body;
    expect(list.items.map((i: { id: string }) => i.id)).not.toContain(c.id);
    expectStatus(await sa.agent.get(`/api/admin/cases/${c.id}`), 404);
    expect(expectStatus(await client.agent.get('/api/cases'), 200).body.cases).toEqual([]);
    expectStatus(await client.agent.get(`/api/cases/${c.id}`), 404);

    // The client can start a new application.
    const again = expectStatus(await client.agent.post('/api/cases').send({ profession: 'Aşpaz' }), 201).body.case;
    expect(again.id).not.toBe(c.id);
    expect(expectStatus(await client.agent.get('/api/cases'), 200).body.cases.map((x: { id: string }) => x.id)).toEqual([again.id]);
  });

  it('frees the vacancy place; bulk delete is super admin only', async () => {
    const company = await createCompany();
    const vacancy = await createVacancy({ companyId: company.id, positions: 1 });
    const client = await asClient();
    const c = await prisma.case.create({ data: { clientId: client.user.id, number: `TV-2026-D${Date.now() % 100000}`, profession: 'LKW', status: 'CONTRACT_SIGNED', vacancyId: vacancy.id } });
    await prisma.vacancyApplication.create({ data: { vacancyId: vacancy.id, userId: client.user.id, status: 'ACCEPTED' } });
    expect((await occupyingCounts([vacancy.id])).get(vacancy.id)).toBe(1);

    const sa = await asSuperAdmin();
    const res = expectStatus(await sa.agent.post('/api/admin/bulk/cases/delete').send({ selection: { ids: [c.id] } }), 200).body;
    expect(res).toMatchObject({ ok: 1, failed: 0 });
    expect((await occupyingCounts([vacancy.id])).get(vacancy.id) ?? 0).toBe(0);
    expect((await prisma.vacancyApplication.findFirstOrThrow({ where: { vacancyId: vacancy.id, userId: client.user.id } })).status).toBe('WITHDRAWN');
  });
});
