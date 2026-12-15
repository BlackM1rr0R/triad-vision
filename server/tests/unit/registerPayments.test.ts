import { describe, expect, it } from 'vitest';
import { summarizePayments, emptyPaymentInputs } from '../../src/lib/register/payments.js';
import { personalOf } from '../../src/lib/register/personal.js';
import type { RegisterRow } from '../../src/lib/register/rows.js';
import type { MaskGroup } from '../../src/lib/privacy/mask.js';

const now = new Date('2026-06-01T00:00:00Z');
const inv = (o: Partial<ReturnType<typeof emptyPaymentInputs>['invoices'][number]> = {}) => ({ grossCents: 100_00, paidCents: 0, currency: 'EUR', status: 'SENT', dueDate: new Date('2026-07-01'), ...o });

describe('summarizePayments', () => {
  it('is "none" without billing', () => {
    expect(summarizePayments(emptyPaymentInputs(), now)).toMatchObject({ state: 'none', totalCents: 0 });
  });

  it('skips DRAFT and CANCELLED invoices', () => {
    const s = summarizePayments({ ...emptyPaymentInputs(), invoices: [inv({ status: 'DRAFT' }), inv({ status: 'CANCELLED' })] }, now);
    expect(s.state).toBe('none');
  });

  it('open / partly / paid', () => {
    expect(summarizePayments({ ...emptyPaymentInputs(), invoices: [inv()] }, now)).toMatchObject({ state: 'open', outstandingCents: 100_00, overdue: false });
    expect(summarizePayments({ ...emptyPaymentInputs(), invoices: [inv({ paidCents: 40_00, status: 'PARTIALLY_PAID' })] }, now)).toMatchObject({ state: 'partly', paidCents: 40_00, outstandingCents: 60_00 });
    expect(summarizePayments({ ...emptyPaymentInputs(), invoices: [inv({ paidCents: 100_00, status: 'PAID' })] }, now)).toMatchObject({ state: 'paid', outstandingCents: 0 });
  });

  it('flags overdue invoices and instalments', () => {
    expect(summarizePayments({ ...emptyPaymentInputs(), invoices: [inv({ dueDate: new Date('2026-05-01') })] }, now).overdue).toBe(true);
    const s = summarizePayments({ ...emptyPaymentInputs(), installments: [{ amountCents: 50_00, currency: 'EUR', status: 'OVERDUE', dueDate: null }] }, now);
    expect(s).toMatchObject({ state: 'open', totalCents: 50_00, overdue: true });
  });

  it('adds payments without invoice (paid) and pending instalments (outstanding)', () => {
    const s = summarizePayments(
      { invoices: [], payments: [{ amountCents: 200_00, currency: 'EUR' }], installments: [{ amountCents: 200_00, currency: 'EUR', status: 'PENDING', dueDate: new Date('2026-09-01') }] },
      now,
    );
    expect(s).toMatchObject({ totalCents: 400_00, paidCents: 200_00, outstandingCents: 200_00, state: 'partly', overdue: false });
  });

  it('shows the main currency when mixed', () => {
    const s = summarizePayments({ ...emptyPaymentInputs(), invoices: [inv({ grossCents: 900_00, currency: 'AZN' }), inv({ grossCents: 100_00 })] }, now);
    expect(s).toMatchObject({ currency: 'AZN', totalCents: 900_00, mixed: true });
  });
});

describe('personalOf', () => {
  const row = (o: Partial<RegisterRow> = {}) =>
    ({ id: 'c1', number: 'TV-1', kind: 'main', clientId: 'u1', firstName: 'Aysel', lastName: 'M', passportNumber: 'C01234567', birthDate: '1995-04-12', phone: '+994501112233', email: 'a@b.az', ...o }) as RegisterRow;

  it('shows everything without masks', () => {
    expect(personalOf(row(), new Set())).toMatchObject({ passportNumber: 'C01234567', clientId: 'u1', phone: '+994501112233' });
  });

  it('masks the passport for the PASSPORT group', () => {
    const p = personalOf(row(), new Set<MaskGroup>(['PASSPORT']));
    expect(p.passportNumber).toContain('•');
    expect(p.email).toBe('a@b.az');
  });

  it('masks a family member under FAMILY and hides the client id', () => {
    const p = personalOf(row({ kind: 'member', passportNumber: null }), new Set<MaskGroup>(['FAMILY']));
    expect(p.clientId).toBeNull();
    expect(p.firstName).toContain('•');
    expect(p.email).toContain('•');
  });
});
