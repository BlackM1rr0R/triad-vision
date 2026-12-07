import { describe, expect, it } from 'vitest';
import { asStaff, asClient } from '../helpers/api';
import { prisma } from '../helpers/db';
import { createCaseVia, expectStatus } from '../helpers/workflow';
import { syncCasePaymentSettlement } from '../../src/lib/settlement/casePayment.js';

/** A payment recorded on a case ("Ödəniş alındı") shows up once in the settlement ledger (Hesablaşmalar). */
describe('settlement ledger: case payment', () => {
  it('HALF plan → one row (amount, paid, currency, pay after visa); the sync is idempotent', async () => {
    const staff = await asStaff();
    const client = await asClient({ locale: 'az' });
    const c = await createCaseVia(client.agent);
    await prisma.case.update({ where: { id: c.id }, data: { status: 'CONTRACT_SIGNED' } });
    expect(await syncCasePaymentSettlement(c.id)).toBeNull(); // nothing recorded yet
    expectStatus(await staff.agent.post(`/api/admin/cases/${c.id}/payment`).send({ amountCents: 100000, currency: 'AZN', plan: 'HALF' }), 201);

    const first = await syncCasePaymentSettlement(c.id, staff.user.id);
    expect(first?.entryId).toBeTruthy();
    const second = await syncCasePaymentSettlement(c.id);
    expect(second?.created).toBe(false);
    expect(second?.entryId).toBe(first?.entryId);
    const rows = await prisma.settlementEntry.findMany({ where: { caseId: c.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ amountCents: 100000, paidCents: 50000, currency: 'AZN', payAfterVisa: true });
  });
});
