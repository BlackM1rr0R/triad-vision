import type { CaseStatus } from '@prisma/client';
import { prisma } from '../../db.js';

/**
 * "Main contract sent" (owner's order after the Əmək müqaviləsi): the client pays → the case moves to the embassy
 * documents → staff prepare the German documents (Arbeitsvertrag …) in the drive workflow and send them from
 * "Fertig" (lib/clientFolders/readyDocs sendReadyDocs). That send is the main contract: no own column, the first
 * CaseReadyDocsSend record of the case is the fact. Until then the embassy appointment is blocked
 * (staffScheduleAppointment → 409 MAIN_CONTRACT_NOT_SENT) and the employer stays hidden from the client
 * (lib/caseContracts/employerVisibility). Only the database: safe to import anywhere.
 */

/** Statuses in which the main contract matters (it must be sent before the appointment is recorded). */
export const MAIN_CONTRACT_STAGES: CaseStatus[] = ['EMBASSY_DOCUMENTS', 'EMBASSY_REVIEW'];

/** case id → when the main contract was first sent (cases without a send are missing). */
export const loadMainContractSent = async (caseIds: string[]): Promise<Map<string, Date>> => {
  const ids = [...new Set(caseIds)];
  if (!ids.length) return new Map();
  const rows = await prisma.caseReadyDocsSend.groupBy({ by: ['caseId'], where: { caseId: { in: ids } }, _min: { createdAt: true } });
  return new Map(rows.filter((r) => r._min.createdAt).map((r) => [r.caseId, r._min.createdAt!]));
};

/** Single case: when the main contract was first sent (null = not yet). */
export const mainContractSentAt = async (caseId: string): Promise<Date | null> =>
  (await prisma.caseReadyDocsSend.findFirst({ where: { caseId }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }))?.createdAt ?? null;

/** Pure: the client may book the embassy appointment / staff may record it (main contract sent, or an old case already past it). */
export const mainContractState = (status: CaseStatus, sent: boolean): 'PENDING' | 'SENT' | null =>
  MAIN_CONTRACT_STAGES.includes(status) ? (sent ? 'SENT' : 'PENDING') : null;
