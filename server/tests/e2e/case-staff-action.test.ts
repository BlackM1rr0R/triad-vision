import { describe, expect, it } from 'vitest';
import { asAdmin, asClient, asStaff, asSuperAdmin } from '../helpers/api';
import { prisma } from '../helpers/db';
import { createClient, uniq } from '../helpers/factories';
import { expectStatus } from '../helpers/workflow';
import { runCaseNeedsStaff } from '../../src/lib/caseNext/needsStaff.js';
import { resetStaffActionCache } from '../../src/lib/caseNext/waiting.js';

/**
 * "Sizdən gözlənilir" / "Mənim etməli olduqlarım" on the cases list, and the "a case needs you" notification:
 * a staff member (case scope ASSIGNED) only sees their own cases waiting for staff action.
 */

const makeCase = async (opts: { staffId?: string | null; status?: string; pendingDoc?: boolean } = {}) => {
  const { user: client } = await createClient({ firstName: 'Aysel', lastName: 'Mammadova' });
  const c = await prisma.case.create({
    data: { number: uniq('TV-'), clientId: client.id, profession: 'Driver', assignedStaffId: opts.staffId ?? null, status: (opts.status ?? 'DOCUMENTS_REVIEW') as never },
  });
  if (opts.pendingDoc !== false && (opts.status ?? 'DOCUMENTS_REVIEW') !== 'APPROVED') {
    await prisma.document.create({ data: { caseId: c.id, stage: 'INITIAL', originalName: 'passport.pdf', storedName: uniq('f-') + '.pdf', mimeType: 'application/pdf', size: 10, uploadedById: client.id } });
  }
  return c;
};

const needsMe = async (agent: Awaited<ReturnType<typeof asStaff>>['agent']) => {
  resetStaffActionCache();
  const body = expectStatus(await agent.get('/api/admin/cases').query({ needsMe: '1' }), 200).body as { items: { id: string; nextStep: { waiting: string; tab: string } | null }[]; total: number };
  return { ids: body.items.map((c) => c.id).sort(), items: body.items, total: body.total };
};

describe('cases waiting for staff action', () => {
  it('"Mənim etməli olduqlarım": only my own waiting cases, inside the case scope; the count matches the list', async () => {
    const sup = await asSuperAdmin();
    const me = await asStaff();
    const other = await asStaff();
    expectStatus(await sup.agent.put(`/api/admin/access/scope/users/${me.user.id}`).send({ caseScope: 'ASSIGNED' }), 200);
    const mine = await makeCase({ staffId: me.user.id });
    const theirs = await makeCase({ staffId: other.user.id });
    const unassigned = await makeCase({ staffId: null });
    // Waiting for the client, not for staff: an empty case at the very start with no pending upload.
    const clientTurn = await makeCase({ staffId: me.user.id, status: 'DOCUMENTS_PENDING', pendingDoc: false });

    const r = await needsMe(me.agent);
    expect(r.ids).toContain(mine.id);
    expect(r.ids).not.toContain(theirs.id);
    expect(r.ids).not.toContain(unassigned.id);
    expect(r.ids).not.toContain(clientTurn.id);
    const row = r.items.find((c) => c.id === mine.id)!;
    expect(row.nextStep).toMatchObject({ waiting: 'staff', tab: 'documents' });

    resetStaffActionCache();
    const summary = expectStatus(await me.agent.get('/api/admin/cases/summary'), 200).body as { tiles: { myAction: { count: number; params: Record<string, string> } } };
    expect(summary.tiles.myAction.params).toEqual({ needsMe: '1' });
    expect(summary.tiles.myAction.count).toBe(r.total);

    // The unscoped list still shows the client-turn case, flagged for the client (muted), not for staff.
    const all = expectStatus(await me.agent.get('/api/admin/cases').query({ assignee: 'me' }), 200).body as { items: { id: string; nextStep: { waiting: string } | null }[] };
    expect(all.items.find((c) => c.id === clientTurn.id)?.nextStep?.waiting).not.toBe('staff');
  });

  it('an admin also sees the unassigned cases waiting for staff; an approved visa stays "yours" until the arrival is planned', async () => {
    const admin = await asAdmin();
    const staff = await asStaff();
    const unassigned = await makeCase({ staffId: null });
    const approved = await makeCase({ staffId: staff.user.id, status: 'APPROVED', pendingDoc: false });
    const ids = (await needsMe(admin.agent)).ids;
    expect(ids).toContain(unassigned.id);
    const mine = await needsMe(staff.agent);
    expect(mine.ids).toContain(approved.id);
    await prisma.arrivalPlan.create({ data: { caseId: approved.id, clientId: approved.clientId, status: 'CONFIRMED' } });
    expect((await needsMe(staff.agent)).ids).not.toContain(approved.id);
  });

  it('notifies the assigned staff member once per case, step and status; the first scan is a silent baseline', async () => {
    const staff = await asStaff();
    const old = await makeCase({ staffId: staff.user.id });
    expect(await runCaseNeedsStaff()).toBe(0); // baseline: records what already waits, notifies nobody
    expect(await prisma.notification.count({ where: { userId: staff.user.id, type: 'CASE_NEEDS_STAFF' } })).toBe(0);

    const fresh = await makeCase({ staffId: staff.user.id });
    expect(await runCaseNeedsStaff()).toBeGreaterThanOrEqual(1);
    const rows = await prisma.notification.findMany({ where: { userId: staff.user.id, type: 'CASE_NEEDS_STAFF' } });
    expect(rows.map((n) => n.caseId)).toEqual([fresh.id]);
    expect(rows[0]!.link).toBe(`/admin/cases/${fresh.id}?tab=documents`);
    expect(old.id).not.toBe(fresh.id);

    // Same state again: nothing new.
    await runCaseNeedsStaff();
    expect(await prisma.notification.count({ where: { userId: staff.user.id, type: 'CASE_NEEDS_STAFF' } })).toBe(1);
  });

  it('unassigned cases notify the admins', async () => {
    const sup = await asSuperAdmin();
    await runCaseNeedsStaff();
    const c = await makeCase({ staffId: null });
    await runCaseNeedsStaff();
    const n = await prisma.notification.findFirst({ where: { userId: sup.user.id, type: 'CASE_NEEDS_STAFF', caseId: c.id } });
    expect(n).toBeTruthy();
    expect((await asClient()).user.id).toBeTruthy();
  });
});
