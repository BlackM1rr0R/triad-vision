import { describe, expect, it } from 'vitest';
import { afterVisaStep, code95StepDone } from '../../src/lib/code95/gate.js';

describe('after the visa: Cod 95 → ADR / Taxo kartı → arrival plan (lib/code95/gate)', () => {
  const base = { truck: true, code95Status: null, code95Skipped: false, truckDocsOk: false } as const;

  it('non-truck cases plan the arrival right away', () => {
    expect(afterVisaStep({ ...base, truck: false })).toBe('ARRIVAL');
  });

  it('truck drivers: Cod 95 first, then ADR / Taxo kartı, then the arrival plan', () => {
    expect(afterVisaStep(base)).toBe('CODE95');
    expect(afterVisaStep({ ...base, code95Status: 'REQUESTED' })).toBe('CODE95');
    expect(afterVisaStep({ ...base, code95Status: 'SCHEDULED', truckDocsOk: true })).toBe('CODE95');
    expect(afterVisaStep({ ...base, code95Status: 'COMPLETED' })).toBe('TRUCK_DOCS');
    expect(afterVisaStep({ ...base, code95Status: 'COMPLETED', truckDocsOk: true })).toBe('ARRIVAL');
  });

  it('staff skip / a withdrawn application no longer hold the order', () => {
    expect(code95StepDone({ code95Status: null, code95Skipped: true })).toBe(true);
    expect(code95StepDone({ code95Status: 'CANCELLED', code95Skipped: false })).toBe(true);
    expect(afterVisaStep({ ...base, code95Skipped: true })).toBe('TRUCK_DOCS');
    expect(afterVisaStep({ ...base, code95Skipped: true, truckDocsOk: true })).toBe('ARRIVAL');
  });
});
