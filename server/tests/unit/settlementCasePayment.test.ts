import { describe, expect, it } from 'vitest';
import { computePaymentTotals } from '../../src/lib/settlement/casePayment.js';

describe('computePaymentTotals', () => {
  it('half now + half after visa', () => {
    const t = computePaymentTotals({
      invoices: [{ grossCents: 50000, planId: 'p', status: 'PAID', currency: 'AZN' }],
      installments: [
        { amountCents: 50000, status: 'PAID', trigger: 'DATE', currency: 'AZN' },
        { amountCents: 50000, status: 'PENDING', trigger: 'CASE_STATUS:APPROVED', currency: 'AZN' },
      ],
      payments: [{ amountCents: 50000, currency: 'AZN' }],
    });
    expect(t).toEqual({ amountCents: 100000, paidCents: 50000, currency: 'AZN', payAfterVisa: true });
  });
  it('only payments, no invoices', () => {
    expect(computePaymentTotals({ invoices: [], installments: [], payments: [{ amountCents: 700, currency: 'EUR' }] })).toEqual({ amountCents: 700, paidCents: 700, currency: 'EUR', payAfterVisa: false });
  });
  it('waived: zero', () => {
    expect(computePaymentTotals({ invoices: [], installments: [], payments: [] })).toEqual({ amountCents: 0, paidCents: 0, currency: 'AZN', payAfterVisa: false });
  });
});
