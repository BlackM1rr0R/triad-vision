import { describe, expect, it } from 'vitest';
import { applyStateOf, type ApplyInput } from './applyState';
import type { PublicVacancy } from './types';

const v = (over: Partial<PublicVacancy> = {}) => ({ id: 'v1', slug: 'x', positions: 2, free: 1, active: true, ...over }) as PublicVacancy;
const client = (data: Partial<NonNullable<NonNullable<ApplyInput['me']>['data']>> = {}, over: Partial<PublicVacancy> = {}) =>
  applyStateOf({ v: v(over), role: 'CLIENT', me: { loading: false, data: { application: null, emailVerified: true, ...data } } });

describe('applyStateOf (apply box and phone apply bar of a vacancy)', () => {
  it('a deactivated vacancy takes no application from anybody', () => {
    for (const role of [null, 'CLIENT', 'AGENT', 'COMPANY', 'STAFF'] as const) {
      expect(applyStateOf({ v: v({ active: false }), role, partner: { loading: false, canRegister: true }, me: { loading: false } })).toBe('deactivated');
    }
  });

  it('visitors sign in first; a full vacancy is only shown as full', () => {
    expect(applyStateOf({ v: v(), role: null })).toBe('signedOut');
    expect(applyStateOf({ v: v({ free: 0 }), role: null })).toBe('full');
    expect(applyStateOf({ v: v({ free: undefined }), role: null })).toBe('signedOut'); // older payloads: open
  });

  it('partners: only referrers who may add clients register one', () => {
    const agent = (partner: ApplyInput['partner'], over = {}) => applyStateOf({ v: v(over), role: 'AGENT', partner });
    expect(agent({ loading: true, canRegister: false })).toBe('loading');
    expect(agent({ loading: false, canRegister: true })).toBe('referrer');
    expect(agent({ loading: false, canRegister: true }, { free: 0 })).toBe('full');
    expect(agent({ loading: false, canRegister: false })).toBe('otherRole');
  });

  it('employers and staff cannot apply', () => {
    for (const role of ['COMPANY', 'STAFF', 'ADMIN', 'SUPER_ADMIN'] as const) expect(applyStateOf({ v: v(), role })).toBe('otherRole');
  });

  it('clients: applied, running application, full, e-mail, withdrawn, open', () => {
    expect(applyStateOf({ v: v(), role: 'CLIENT', me: { loading: true } })).toBe('loading');
    expect(client({ application: { status: 'NEW' } }, { free: 0 })).toBe('applied');
    expect(client({ activeCase: { id: 'c' } })).toBe('activeCase');
    expect(client({}, { free: 0 })).toBe('full');
    expect(client({ emailVerified: false })).toBe('verifyEmail');
    expect(client({ application: { status: 'WITHDRAWN' } })).toBe('reapply');
    expect(client()).toBe('apply');
    expect(applyStateOf({ v: v(), role: 'CLIENT', me: { loading: false } })).toBe('apply'); // the check failed: the server decides
  });
});
