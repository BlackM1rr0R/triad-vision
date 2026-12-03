import { describe, expect, it } from 'vitest';
import { actionsFor, situationKey } from './actionRules';

describe('«Status əməliyyatları»: V2-aware actions', () => {
  it('V2 contract in CONTRACT_SIGNED: no old "confirm / reject the signature" step', () => {
    expect(actionsFor({ status: 'CONTRACT_SIGNED', contractV2: true })).toEqual([]);
    expect(situationKey({ status: 'CONTRACT_SIGNED', contractV2: true })).toBe('CONTRACT_SIGNED_V2');
  });

  it('old-flow contract keeps the signature check', () => {
    expect(actionsFor({ status: 'CONTRACT_SIGNED', contractV2: false })).toEqual(['CONFIRM_CONTRACT', 'REJECT_SIGNATURE']);
    expect(situationKey({ status: 'CONTRACT_SIGNED' })).toBe('CONTRACT_SIGNED');
  });

  it('returned / expired contract in CONTRACT_SENT can be sent again', () => {
    expect(actionsFor({ status: 'CONTRACT_SENT', contractResend: true })).toEqual(['SEND_CONTRACT']);
    expect(situationKey({ status: 'CONTRACT_SENT', contractResend: true })).toBe('CONTRACT_RESEND');
    expect(actionsFor({ status: 'CONTRACT_SENT', contractResend: false })).toEqual([]);
  });
});
