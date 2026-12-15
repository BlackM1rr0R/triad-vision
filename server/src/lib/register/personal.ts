import { maskAnyWith, maskWith, type MaskGroup } from '../privacy/mask.js';
import type { RegisterRow } from './rows.js';

/** Personal data shown in the register's side panel. */
export interface RegisterPerson {
  caseId: string;
  number: string;
  kind: 'main' | 'member';
  /** Owner of the passport number (for the reveal flow); null for family members. */
  clientId: string | null;
  firstName: string;
  lastName: string;
  birthDate: string | null;
  passportNumber: string | null;
  email: string | null;
  phone: string | null;
}

/**
 * The panel's data of one row, masked for the viewer: the passport number follows the PASSPORT group, a family
 * member's personal data the FAMILY group (Access Center). `mask` = groups masked for the viewer.
 */
export const personalOf = (r: RegisterRow, mask: Set<MaskGroup>): RegisterPerson => {
  const family = <T>(field: string, v: T): T | string => (r.kind === 'member' ? maskAnyWith(mask, field, v, 'FAMILY') : v);
  return {
    caseId: r.id,
    number: r.number,
    kind: r.kind,
    clientId: r.kind === 'main' ? r.clientId : null,
    firstName: family('firstName', r.firstName) as string,
    lastName: family('lastName', r.lastName) as string,
    birthDate: family('birthDate', r.birthDate) as string | null,
    passportNumber: (maskWith(mask, 'passportNumber', r.passportNumber) ?? null) as string | null,
    email: family('email', r.email) as string | null,
    phone: family('phone', r.phone) as string | null,
  };
};
