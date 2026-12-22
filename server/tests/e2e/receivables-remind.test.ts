import { describe, expect, it } from 'vitest';
import { asAdmin, asClient, asSuperAdmin } from '../helpers/api';
import { prisma } from '../helpers/db';
import { createUser, uniq } from '../helpers/factories';

/** Finance → debts: the «Xatırlat» button (at most once per 24 h, audited, scoped) and the missing-documents segment. */

const DAY = 24 * 60 * 60 * 1000;
let seq = 0;

const clientWithInvoice = async (o: { assignedStaffId?: string; afterVisa?: boolean } = {}) => {
  const client = await createUser({ role: 'CLIENT' });
  const kase = await prisma.case.create({
    data: { number: `TV-RM-${uniq('c')}`, clientId: client.user.id, profession: 'Driver', status: 'APPROVED', closedAt: new Date(), assignedStaffId: o.assignedStaffId ?? null },
  });
  let installmentId: string | null = null;
  let planId: string | null = null;
  if (o.afterVisa) {
    const plan = await prisma.paymentPlan.create({ data: { clientId: client.user.id, caseId: kase.id, title: 'Plan', totalCents: 119000 } });
    const inst = await prisma.paymentInstallment.create({ data: { planId: plan.id, seq: 1, label: 'Vizadan sonra', trigger: 'CASE_STATUS:APPROVED', amountCents: 119000, status: 'INVOICED' } });
    planId = plan.id;
    installmentId = inst.id;
  }
  const inv = await prisma.clientInvoice.create({
    data: {
      number: `TV-KR-2026-${String(9000 + ++seq)}`,
      clientId: client.user.id,
      caseId: kase.id,
      issueDate: new Date(Date.now() - 20 * DAY),
      dueDate: new Date(Date.now() - 5 * DAY),
      items: [{ description: 'Service', quantity: 1, unitPriceCents: 100000 }],
      netCents: 100000,
      vatCents: 19000,
      grossCents: 119000,
      status: 'OVERDUE',
      sentAt: new Date(Date.now() - 20 * DAY),
      planId,
      installmentId,
    },
  });
  return { client, kase, inv };
};

describe('client debts: remind', () => {
  it('lists open invoices with the after-visa flag and reminds once per 24 hours (audited)', async () => {
    const admin = await asAdmin();
    const { inv, client } = await clientWithInvoice({ afterVisa: true });

    const list = (await admin.agent.get('/api/admin/finance/client-debts')).body as { rows: { id: string; afterVisa: boolean; remindedAt: string | null }[] };
    const row = list.rows.find((r) => r.id === inv.id);
    expect(row).toMatchObject({ afterVisa: true, remindedAt: null });

    const first = await admin.agent.post(`/api/admin/finance/client-debts/${inv.id}/remind`);
    expect(first.status).toBe(200);
    const after = await prisma.clientInvoice.findUniqueOrThrow({ where: { id: inv.id } });
    expect(after.remindedAt).not.toBeNull();
    expect(await prisma.notification.count({ where: { userId: client.user.id, type: 'CLIENT_INVOICE_REMINDER1' } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { action: 'CLIENT_INVOICE_REMIND', target: inv.id } })).toBe(1);

    const second = await admin.agent.post(`/api/admin/finance/client-debts/${inv.id}/remind`);
    expect(second.status).toBe(409);
    expect(second.body.error).toBe('REMINDER_TOO_SOON');

    // After the cooldown it works again.
    await prisma.clientInvoice.update({ where: { id: inv.id }, data: { remindedAt: new Date(Date.now() - 25 * 60 * 60 * 1000) } });
    expect((await admin.agent.post(`/api/admin/finance/client-debts/${inv.id}/remind`)).status).toBe(200);
  });

  it('a scoped admin cannot remind an out-of-scope client; clients get 403', async () => {
    const sup = await asSuperAdmin();
    const scoped = await asAdmin();
    expect((await sup.agent.put(`/api/admin/access/scope/users/${scoped.user.id}`).send({ caseScope: 'ASSIGNED' })).status).toBe(200);
    const mine = await clientWithInvoice({ assignedStaffId: scoped.user.id });
    const other = await clientWithInvoice();

    const ok = await scoped.agent.post(`/api/admin/finance/client-debts/${mine.inv.id}/remind`);
    expect(ok.status).toBe(200);
    const denied = await scoped.agent.post(`/api/admin/finance/client-debts/${other.inv.id}/remind`);
    expect([403, 404]).toContain(denied.status);
    expect((await prisma.clientInvoice.findUniqueOrThrow({ where: { id: other.inv.id } })).remindedAt).toBeNull();

    const ids = ((await scoped.agent.get('/api/admin/finance/client-debts')).body as { rows: { id: string }[] }).rows.map((r) => r.id);
    expect(ids).toContain(mine.inv.id);
    expect(ids).not.toContain(other.inv.id);

    const client = await asClient();
    expect((await client.agent.post(`/api/admin/finance/client-debts/${mine.inv.id}/remind`)).status).toBe(403);
    expect((await client.agent.get('/api/admin/finance/client-debts')).status).toBe(403);
  });
});

describe('campaign segment: missing documents', () => {
  it('counts a client with a missing required document and not one whose documents are in', async () => {
    const admin = await asAdmin();
    const missing = await createUser({ role: 'CLIENT' });
    const complete = await createUser({ role: 'CLIENT' });
    const mk = async (clientId: string) => {
      const c = await prisma.case.create({ data: { number: `TV-MD-${uniq('c')}`, clientId, profession: 'Driver', status: 'DOCUMENTS_PENDING' } });
      const req = await prisma.documentRequirement.create({ data: { caseId: c.id, stage: 'INITIAL', title: { az: 'Pasport' }, required: true } });
      return { c, req };
    };
    const a = await mk(missing.user.id);
    const b = await mk(complete.user.id);
    await prisma.document.create({
      data: { caseId: b.c.id, requirementId: b.req.id, stage: 'INITIAL', originalName: 'p.pdf', storedName: uniq('s'), mimeType: 'application/pdf', size: 10, status: 'PENDING', uploadedById: complete.user.id },
    });

    const res = await admin.agent.post('/api/admin/campaigns/segments/preview').send({ definition: { groups: [{ conditions: [{ field: 'missingDocuments' }] }] } });
    expect(res.status).toBe(200);
    const ids = (res.body.sample as { id: string }[]).map((s) => s.id);
    expect(ids).toContain(missing.user.id);
    expect(ids).not.toContain(complete.user.id);

    // A rejected upload counts as missing again.
    await prisma.document.updateMany({ where: { caseId: b.c.id }, data: { status: 'REJECTED' } });
    const again = await admin.agent.post('/api/admin/campaigns/segments/preview').send({ definition: { groups: [{ conditions: [{ field: 'missingDocuments' }] }] } });
    expect((again.body.sample as { id: string }[]).map((s) => s.id)).toContain(complete.user.id);
    expect(a.req.id).toBeTruthy();
  });
});
