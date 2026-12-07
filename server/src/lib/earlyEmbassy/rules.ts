import type { CaseStatus } from '@prisma/client';

/**
 * Early embassy documents (owner decision 2026-11): while the client waits for the work contract they may already
 * upload the embassy documents. Pure rules (no database), shared by the upload checks (lib/clientUploadTarget.ts),
 * the process overview (lib/docProgress) and the creation of the EMBASSY requirement rows (./service.ts). The client
 * portal mirrors them in client/src/lib/docReplace.ts.
 *
 * "Waiting for the work contract" (the same state lib/docProgress/build.ts calls waitingForContract):
 *   - CONTRACT_SENT or CONTRACT_SIGNED, or
 *   - DOCUMENTS_REVIEW with every required INITIAL requirement accepted (at least one required requirement).
 * In that state the case gets its EMBASSY requirement rows (once) and the client may upload files for them; staff review
 * them as usual. Handing the embassy documents in ("submit") still opens only in EMBASSY_DOCUMENTS.
 */

export const EARLY_EMBASSY_STATUSES: CaseStatus[] = ['DOCUMENTS_REVIEW', 'CONTRACT_SENT', 'CONTRACT_SIGNED'];

type Req = { required: boolean; documents: readonly { status: string }[] };

/** Every required initial requirement has an accepted file (and there is at least one required requirement). */
export const initialDocsAccepted = (initial: readonly Req[]) => {
  const required = initial.filter((r) => r.required);
  return required.length > 0 && required.every((r) => r.documents.some((d) => d.status === 'ACCEPTED'));
};

/**
 * Owner decision 2026-12 (replaces the early uploads): the embassy documents stay locked for the client (and the referrer
 * cabinet) until staff press "Davam et — səfirlik sənədlərini aç" (EMBASSY_DOCUMENTS). So the early state is never open
 * any more; the signature stays for the callers.
 */
export const earlyEmbassyOpen = (_status: CaseStatus | string, _initial: readonly Req[]) => false;

/** Statuses before "Davam et — səfirlik sənədlərini aç": EMBASSY requirements are hidden from the client, uploads refused (409 EMBASSY_DOCS_LOCKED). */
export const EMBASSY_LOCKED_STATUSES: CaseStatus[] = ['DOCUMENTS_PENDING', 'DOCUMENTS_REVIEW', 'CONTRACT_SENT', 'CONTRACT_SIGNED'];
export const embassyDocsLocked = (status: CaseStatus | string) => (EMBASSY_LOCKED_STATUSES as string[]).includes(status);

/** Pure: the requirements a client / referrer may see (EMBASSY rows only after the unlock). */
export const clientVisibleRequirements = <R extends { stage: string }>(status: CaseStatus | string, requirements: R[]): R[] =>
  embassyDocsLocked(status) ? requirements.filter((r) => r.stage !== 'EMBASSY') : requirements;
