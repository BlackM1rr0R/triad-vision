import type { Code95Status } from '@prisma/client';

/**
 * Order after the visa (case APPROVED), owner's rule (pure):
 *
 *   truck driver:  Cod 95 (apply → pay → Lithuania → done)  →  ADR / Taxo kartı (optional uploads, staff mark OK)  →  arrival plan
 *   other cases:   arrival plan right away
 *
 * Staff may skip the Cod 95 step (Case.code95SkippedAt) and mark the ADR / Taxo kartı step OK (Case.truckDocsOkAt) at
 * any time; a Cod 95 application the client withdrew (CANCELLED) or finished (COMPLETED) no longer holds the order.
 */

export type AfterVisaStep = 'CODE95' | 'TRUCK_DOCS' | 'ARRIVAL';

/** Requirement keys of the optional truck documents asked after the visa (lib/code95/truck TRUCK_DRIVER_REQUIREMENTS). */
export const TRUCK_DOC_KEYS = ['ADR', 'DRIVER_CARD'] as const;
export type TruckDocKey = (typeof TRUCK_DOC_KEYS)[number];

export interface AfterVisaFacts {
  truck: boolean;
  code95Status: Code95Status | null;
  code95Skipped: boolean;
  truckDocsOk: boolean;
}

/** Pure: the Cod 95 step no longer holds the order (done, withdrawn or skipped by staff). */
export const code95StepDone = (f: Pick<AfterVisaFacts, 'code95Status' | 'code95Skipped'>) =>
  f.code95Skipped || f.code95Status === 'COMPLETED' || f.code95Status === 'CANCELLED';

/** Pure: the step the client is on after the visa. */
export const afterVisaStep = (f: AfterVisaFacts): AfterVisaStep => {
  if (!f.truck) return 'ARRIVAL';
  if (!code95StepDone(f)) return 'CODE95';
  if (!f.truckDocsOk) return 'TRUCK_DOCS';
  return 'ARRIVAL';
};
