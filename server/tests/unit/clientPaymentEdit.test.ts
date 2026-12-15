import { describe, expect, it } from 'vitest';
import { invoicePlanItems, newInvoiceInput } from '../../src/lib/billing/plans.js';
import { issuedEditInput, paymentEditInput } from '../../src/lib/billing/service.js';
import { classifyRoute } from '../../src/lib/access/routeMap.js';

describe('"Yeni hesab-faktura" payment plans', () => {
  it('splits like the case dialog: now (DATE today) / after the visa (APPROVED)', () => {
    expect(invoicePlanItems(200001, 'HALF', '2026-12-15', 'Xidmət haqqı')).toEqual([
      { label: 'Xidmət haqqı (indi)', trigger: 'DATE', dueDate: '2026-12-15', amountCents: 100001 },
      { label: 'Xidmət haqqı (vizadan sonra)', trigger: 'CASE_STATUS:APPROVED', dueDate: null, amountCents: 100000 },
    ]);
    expect(invoicePlanItems(5000, 'NOW', '2026-12-15', 'X').map((i) => i.trigger)).toEqual(['DATE']);
    expect(invoicePlanItems(5000, 'AFTER_VISA', '2026-12-15', 'X')).toEqual([{ label: 'X (vizadan sonra)', trigger: 'CASE_STATUS:APPROVED', dueDate: null, amountCents: 5000 }]);
    expect(invoicePlanItems(1, 'HALF', '2026-12-15', 'X')).toHaveLength(1); // a zero part is dropped
  });

  it('accepts only the dialog methods (Nağd / Bank / Kart) and plans', () => {
    const base = { clientId: 'c1', items: [{ description: 'X', quantity: 1, unitPriceCents: 100 }] };
    expect(newInvoiceInput.safeParse({ ...base, plan: 'HALF', method: 'CARD', markPaid: true }).success).toBe(true);
    expect(newInvoiceInput.safeParse({ ...base, method: 'OTHER' }).success).toBe(false);
    expect(newInvoiceInput.safeParse({ ...base, plan: 'LATER' }).success).toBe(false);
  });
});

describe('payment / issued invoice edits', () => {
  it('need at least one field; amounts stay positive', () => {
    expect(paymentEditInput.safeParse({}).success).toBe(false);
    expect(paymentEditInput.safeParse({ amountCents: 0 }).success).toBe(false);
    expect(paymentEditInput.safeParse({ note: 'səhv' }).success).toBe(true);
    expect(paymentEditInput.safeParse({ method: 'CARD', paidAt: '2026-12-01' }).success).toBe(true);
    expect(issuedEditInput.safeParse({}).success).toBe(false);
    expect(issuedEditInput.safeParse({ dueDate: '2026-12-31' }).success).toBe(true);
  });

  it('route map: correcting / voiding a payment and the ledger sync are finance:edit', () => {
    expect(classifyRoute('PATCH', '/admin/client-billing/payments/p1')).toEqual({ area: 'finance', action: 'edit' });
    expect(classifyRoute('POST', '/admin/client-billing/payments/p1/void')).toEqual({ area: 'finance', action: 'edit' });
    expect(classifyRoute('PATCH', '/admin/client-billing/invoices/i1')).toEqual({ area: 'finance', action: 'edit' });
    expect(classifyRoute('POST', '/admin/settlements/sync-billing')).toEqual({ area: 'finance', action: 'edit' });
    expect(classifyRoute('DELETE', '/admin/client-billing/payments/p1')).toEqual({ area: 'finance', action: 'delete' });
  });
});
