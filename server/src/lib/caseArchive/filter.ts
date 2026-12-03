import { Prisma } from '@prisma/client';

/**
 * Soft-deleted cases (Case.deletedAt, SUPER_ADMIN «Müraciəti sil», lib/caseArchive/service.ts) are hidden everywhere:
 * this query hook adds `deletedAt: null` to every top-level read of the Case model (lists, queues, counts, the
 * portal, the "one active application" check, vacancy places …). Kept free of database imports: db.ts installs it.
 *
 * A query that names `deletedAt` in its top-level where (e.g. `{ deletedAt: { not: null } }`, or
 * `{ deletedAt: undefined }` = deleted and live ones) is left alone. Nested relation filters / includes
 * (`user.cases`, `_count.cases`) and raw SQL are not rewritten.
 */
export const CASE_READ_OPERATIONS: ReadonlySet<string> = new Set([
  'findMany',
  'findFirst',
  'findFirstOrThrow',
  'findUnique',
  'findUniqueOrThrow',
  'count',
  'groupBy',
  'aggregate',
]);

/** Pure (unit-tested): the args with the soft-delete filter added, or the same args when nothing changes. */
export const withoutDeletedCases = (operation: string, args: unknown): unknown => {
  if (!CASE_READ_OPERATIONS.has(operation)) return args;
  const a = (args && typeof args === 'object' ? args : {}) as { where?: Record<string, unknown> };
  if (a.where && Object.prototype.hasOwnProperty.call(a.where, 'deletedAt')) return args;
  return { ...a, where: { ...(a.where ?? {}), deletedAt: null } };
};

export const caseSoftDeleteFilter = Prisma.defineExtension({
  name: 'case-soft-delete',
  query: {
    case: {
      $allOperations({ operation, args, query }) {
        return query(withoutDeletedCases(operation, args) as typeof args);
      },
    },
  },
});
