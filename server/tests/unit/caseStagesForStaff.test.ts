import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The admin case page shows the client's eight stages (lib/docProgress/service.ts caseStagesForStaff): same facts and
 * same builder as the client's page, and a pure read (no embassy rows are created by opening the case in the admin panel).
 */

const D = new Date('2026-11-01T09:00:00Z');
const embassy = (status: string) => ({ id: 'e1', stage: 'EMBASSY', key: 'PASSPORT', title: { az: 'Pasport' }, required: true, sortOrder: 1, documents: [{ status, createdAt: D }] });
const base = { id: 'c1', clientId: 'u1', number: 'TV-2026-0001', visaType: 'WORK', visaCategoryId: null, closedAt: null, decisionAt: null, processingStage: 'IN_PROGRESS', processingStageAt: D };
const db = vi.hoisted(() => ({ row: {} as Record<string, unknown> | null, approved: 0, sentAt: null as Date | null, paid: false }));
const ensure = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock('../../src/db.js', () => ({ prisma: { case: { findUnique: vi.fn(async () => db.row) }, signatureRequest: { count: vi.fn(async () => db.approved) } } }));
vi.mock('../../src/lib/journey/forecast.js', () => ({ forecastForCase: vi.fn(async () => ({ steps: [] })) }));
vi.mock('../../src/lib/docsIntel/requirementTemplates.js', () => ({ requirementsFor: vi.fn(async () => []) }));
vi.mock('../../src/lib/family/requirements.js', () => ({ familyRequirementsFor: vi.fn(async () => null) }));
vi.mock('../../src/lib/earlyEmbassy/service.js', () => ({ ensureEarlyEmbassyRequirements: ensure }));
vi.mock('../../src/lib/casePayment/index.js', () => ({ loadCasePayments: vi.fn(async () => new Map([['c1', { paid: db.paid }]])) }));
vi.mock('../../src/lib/caseContracts/mainContract.js', () => ({ mainContractSentAt: vi.fn(async () => db.sentAt) }));

const { caseStagesForStaff, docProgressForClient } = await import('../../src/lib/docProgress/service.js');
const current = (s: { steps: { key: string; state: string }[] }) => s.steps.find((x) => x.state === 'current')?.key ?? null;

beforeEach(() => {
  ensure.mockClear();
  Object.assign(db, { row: null, approved: 0, sentAt: null, paid: false });
});

describe('caseStagesForStaff', () => {
  it('returns the same stages as the client page, without the lazy embassy write', async () => {
    for (const [status, docs, facts, stage] of [
      ['DOCUMENTS_REVIEW', [], {}, 'documents'],
      ['CONTRACT_SIGNED', [], {}, 'contract'],
      ['CONTRACT_SIGNED', [embassy('ACCEPTED')], { approved: 1 }, 'payment'],
      ['EMBASSY_REVIEW', [embassy('PENDING')], { approved: 1, paid: true }, 'embassyDocs'],
      ['EMBASSY_REVIEW', [embassy('ACCEPTED')], { approved: 1, paid: true }, 'mainContract'],
      ['APPOINTMENT_SCHEDULED', [], {}, 'appointment'],
      ['DECISION_PENDING', [], {}, 'decision'],
      ['REJECTED', [], {}, null],
      ['CANCELLED', [], {}, null],
    ] as const) {
      Object.assign(db, { approved: 0, sentAt: null, paid: false }, facts, { row: { ...base, status, requirements: docs } });
      ensure.mockClear();
      const staff = await caseStagesForStaff('c1');
      expect(ensure, status).not.toHaveBeenCalled();
      expect(current(staff), status).toBe(stage);
      expect(staff.steps).toHaveLength(8);
      const client = await docProgressForClient('c1', 'u1');
      expect(staff).toEqual({ percent: client.percent, steps: client.steps });
    }
  });

  it('hands out only the steps, and the client loader still checks the owner', async () => {
    db.row = { ...base, status: 'DOCUMENTS_REVIEW', requirements: [] };
    expect(Object.keys(await caseStagesForStaff('c1')).sort()).toEqual(['percent', 'steps']);
    await expect(docProgressForClient('c1', 'someone-else')).rejects.toMatchObject({ status: 404 });
  });
});
