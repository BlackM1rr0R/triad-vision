import { describe, expect, it } from 'vitest';
import { asAdmin, asClient, asStaff, asSuperAdmin } from '../helpers/api';
import { emailsTo, prisma, settle } from '../helpers/db';
import { createClient } from '../helpers/factories';
import { expectStatus } from '../helpers/workflow';

const unverified = (over: Record<string, unknown> = {}) => createClient({ emailVerified: false, ...over });

describe('admin verification reminders', () => {
  it('staff without settings access and clients get 403', async () => {
    const target = await unverified();
    // A legacy staff account has full access (defaults reproduce the old rights): restrict it to the accountant template.
    const sup = await asSuperAdmin();
    const staff = await asStaff();
    const tpl = (expectStatus(await sup.agent.get('/api/admin/access/staff/templates'), 200).body.templates as { id: string; key: string | null }[]).find((x) => x.key === 'accountant')!;
    expectStatus(await sup.agent.put(`/api/admin/access/staff/users/${staff.user.id}`).send({ templateId: tpl.id }), 200);
    for (const actor of [staff, await asClient()]) {
      expectStatus(await actor.agent.post(`/api/admin/users/${target.user.id}/verification-reminder`), 403);
      expectStatus(await actor.agent.post('/api/admin/users/verification-reminders').send({}), 403);
    }
    expect(await prisma.emailVerificationToken.count({ where: { userId: target.user.id } })).toBe(0);
  });

  it('sends one reminder, audits it and refuses a second within 24 h (429)', async () => {
    const sup = await asSuperAdmin();
    const target = await unverified();
    expectStatus(await sup.agent.post(`/api/admin/users/${target.user.id}/verification-reminder`), 200);
    expect((await emailsTo(target.user.email))[0]).toBeTruthy();
    expect(await prisma.auditLog.count({ where: { action: 'VERIFICATION_REMINDER_SENT', target: `user:${target.user.id}` } })).toBe(1);
    const again = expectStatus(await sup.agent.post(`/api/admin/users/${target.user.id}/verification-reminder`), 429);
    expect(again.body.error).toBe('REMINDER_TOO_SOON');
    // after the cooldown a new one goes out
    await prisma.emailVerificationToken.updateMany({ where: { userId: target.user.id }, data: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) } });
    expectStatus(await sup.agent.post(`/api/admin/users/${target.user.id}/verification-reminder`), 200);
  });

  it('single reminder rejects verified clients, inactive clients and staff', async () => {
    const sup = await asSuperAdmin();
    const verified = await asClient();
    const inactive = await unverified({ isActive: false });
    const staff = await asStaff();
    for (const id of [verified.user.id, inactive.user.id, staff.user.id]) {
      expectStatus(await sup.agent.post(`/api/admin/users/${id}/verification-reminder`), 400);
    }
    expectStatus(await sup.agent.post('/api/admin/users/nope/verification-reminder'), 404);
  });

  it('bulk: counts sent / cooldown / skipped and only touches unverified active clients', async () => {
    const admin = await asAdmin();
    const sup = await asSuperAdmin();
    const fresh = await unverified({ lastName: 'Bulkfresh' });
    const recent = await unverified({ lastName: 'Bulkfresh' });
    const verified = await createClient({ lastName: 'Bulkfresh' });
    const inactive = await unverified({ lastName: 'Bulkfresh', isActive: false });
    expectStatus(await sup.agent.post(`/api/admin/users/${recent.user.id}/verification-reminder`), 200);
    await settle();
    const res = expectStatus(await sup.agent.post('/api/admin/users/verification-reminders').send({ search: 'Bulkfresh' }), 200);
    expect(res.body).toMatchObject({ ok: true, sent: 1, cooldown: 1, skipped: 0 });
    expect(await prisma.emailVerificationToken.count({ where: { userId: fresh.user.id } })).toBe(1);
    expect(await prisma.emailVerificationToken.count({ where: { userId: { in: [verified.user.id, inactive.user.id] } } })).toBe(0);
    expect(await prisma.auditLog.count({ where: { action: 'VERIFICATION_REMINDERS_SENT' } })).toBe(1);
    // the list reports how many are still unverified in the filter
    const list = expectStatus(await admin.agent.get('/api/admin/users?search=Bulkfresh'), 200);
    expect(list.body.unverifiedCount).toBe(2);
  });
});
