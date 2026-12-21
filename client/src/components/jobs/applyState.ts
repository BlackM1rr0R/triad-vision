import type { Role } from '@/lib/types';
import type { PublicVacancy } from './types';
import { isDeactivated } from '@/components/vacancyActive/state';
import { isFull } from '@/components/vacancyPlaces/api';

/**
 * What the visitor may do with a vacancy: the single answer behind the apply box and the phone apply bar of the
 * vacancy page (pure). Owner policy: clients apply only to active vacancies; the server refuses everything else
 * (409 VACANCY_CLOSED / VACANCY_FULL / ACTIVE_CASE_EXISTS).
 */
export type ApplyState =
  | 'loading'
  | 'deactivated'
  | 'full'
  | 'signedOut'
  /** Referrer who may add clients: registers a client for the vacancy. */
  | 'referrer'
  /** Employer, staff, other partner logins: nobody applies here. */
  | 'otherRole'
  | 'applied'
  | 'activeCase'
  | 'verifyEmail'
  | 'reapply'
  | 'apply';

export interface ApplyInput {
  v: PublicVacancy;
  role: Role | null;
  /** AGENT logins: the partner profile is still loading / may register clients. */
  partner?: { loading: boolean; canRegister: boolean };
  /** CLIENT logins: GET /vacancies/:slug/me. */
  me?: { loading: boolean; data?: { application: { status: string } | null; activeCase?: unknown; emailVerified: boolean } };
}

export const applyStateOf = ({ v, role, partner, me }: ApplyInput): ApplyState => {
  if (isDeactivated(v)) return 'deactivated';
  if (!role) return isFull(v) ? 'full' : 'signedOut';
  if (role === 'AGENT') {
    if (partner?.loading) return 'loading';
    if (partner?.canRegister) return isFull(v) ? 'full' : 'referrer';
  }
  if (role !== 'CLIENT') return 'otherRole';
  if (me?.loading) return 'loading';
  const data = me?.data;
  if (data?.application && data.application.status !== 'WITHDRAWN') return 'applied';
  if (data?.activeCase) return 'activeCase';
  if (isFull(v)) return 'full';
  if (data && !data.emailVerified) return 'verifyEmail';
  return data?.application ? 'reapply' : 'apply';
};
