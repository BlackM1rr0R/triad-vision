import { prisma } from '../../db.js';

/**
 * Which contract files the CLIENT must not see (cabinet "Bizdən gələn sənədlər", the case's other documents and the
 * contract card). Staff keep seeing every file (history).
 *
 *   CONTRACT         (the unsigned copy a case-contract request files on send) — only the case's CURRENT contract file
 *                    while its request runs (SENT, not expired) or is signed; a request staff withdrew ("Geri qaytar"),
 *                    that was superseded by a new send, expired or declined hides its file. Older versions are hidden.
 *   CONTRACT_SIGNED  hidden when it was rejected or belongs to a request that was cancelled afterwards (sent back).
 */

export interface ContractRef {
  fileDocumentId: string;
  signedDocumentId?: string | null;
  signatureRequestId: string | null;
  signedAt?: Date | null;
}

export interface ContractReqRef {
  id: string;
  status: string;
  expiresAt: Date | null;
  finalDocumentId: string | null;
}

export interface ContractDocRef {
  id: string;
  stage: string;
  status?: string | null;
}

/** The request still stands for the client: running and not expired, or fully signed. */
export const requestStands = (r: Pick<ContractReqRef, 'status' | 'expiresAt'>, now = new Date()) =>
  r.status === 'COMPLETED' || (r.status === 'SENT' && !(r.expiresAt && r.expiresAt.getTime() <= now.getTime()));

/** Pure: ids of the contract documents hidden from the client. */
export const hiddenContractDocIds = (input: { docs: ContractDocRef[]; contract: ContractRef | null; requests: ContractReqRef[]; now?: Date }): Set<string> => {
  const now = input.now ?? new Date();
  const c = input.contract;
  const req = c?.signatureRequestId ? input.requests.find((r) => r.id === c.signatureRequestId) : undefined;
  // A legacy upload (no request) or a request that is gone keeps its file; a signed contract keeps it too.
  const currentVisible = !!c && (!c.signatureRequestId || !req || !!c.signedAt || requestStands(req, now));
  const cancelledFinals = new Set(input.requests.filter((r) => r.status === 'CANCELLED' && r.finalDocumentId).map((r) => r.finalDocumentId!));
  const out = new Set<string>();
  for (const d of input.docs) {
    if (d.stage === 'CONTRACT') {
      if (!(currentVisible && d.id === c!.fileDocumentId)) out.add(d.id);
    } else if (d.stage === 'CONTRACT_SIGNED') {
      if (d.status === 'REJECTED' || cancelledFinals.has(d.id)) out.add(d.id);
    }
  }
  return out;
};

/** Loads the case's contract + contract requests and returns the hidden ids among `docs`. */
export const clientHiddenContractDocs = async (caseId: string, docs: ContractDocRef[]) => {
  if (!docs.some((d) => d.stage === 'CONTRACT' || d.stage === 'CONTRACT_SIGNED')) return new Set<string>();
  const [contract, requests] = await Promise.all([
    prisma.contract.findUnique({ where: { caseId }, select: { fileDocumentId: true, signedDocumentId: true, signatureRequestId: true, signedAt: true } }),
    prisma.signatureRequest.findMany({
      where: { caseId, OR: [{ isCaseContract: true }, { contractKind: { not: null } }] },
      select: { id: true, status: true, expiresAt: true, finalDocumentId: true },
    }),
  ]);
  return hiddenContractDocIds({ docs, contract, requests });
};
