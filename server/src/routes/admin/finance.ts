import { Router, type Request } from 'express';
import { z } from 'zod';
import { requireMinRole } from '../../middleware/auth.js';
import { badRequest, forbidden, notFound, parse } from '../../lib/http.js';
import { audit } from '../../lib/audit.js';
import { prisma } from '../../db.js';
import { isImpersonating } from '../../lib/privacy/impersonationContext.js';
import { listClientDebts, remindClientInvoice } from '../../lib/billing/debts.js';
import { assertCaseInScope, assertUserInScope, caseScopeWhere } from '../../lib/access/api.js'; // staff case scope: figures over in-scope cases only ({} = all)
import { PeriodError, resolvePeriod } from '../../lib/finance/period.js';
import {
  byTypeReport,
  commissionsReport,
  financeWorkbook,
  monthlyReport,
  receivablesReport,
  staffReport,
  summaryReport,
} from '../../lib/finance/report.js';

/**
 * Admin: financial reports — mounted at /api/admin/finance. ADMIN and above only (revenue figures
 * and per-employee results). Every endpoint takes `from` / `to` (YYYY-MM-DD, UTC days, default:
 * the current calendar year); monthly figures are always grouped by UTC calendar month.
 */
export const adminFinanceRouter = Router();
adminFinanceRouter.use(requireMinRole('ADMIN'));

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const query = z.object({ from: day.optional(), to: day.optional(), groupBy: z.enum(['month']).optional() });

const period = (req: Request) => {
  const q = parse(query, req.query);
  try {
    return resolvePeriod(q);
  } catch (err) {
    if (err instanceof PeriodError) throw badRequest(err.code);
    throw err;
  }
};

const range = (p: ReturnType<typeof resolvePeriod>) => ({ from: p.from, to: p.to });

adminFinanceRouter.get('/summary', async (req, res) => {
  const p = period(req);
  res.json({ range: range(p), summary: await summaryReport(p, undefined, await caseScopeWhere(req.user)) });
});

adminFinanceRouter.get('/monthly', async (req, res) => {
  const p = period(req);
  res.json({ range: { ...range(p), groupBy: 'month' }, months: await monthlyReport(p, undefined, await caseScopeWhere(req.user)) });
});

adminFinanceRouter.get('/receivables', async (req, res) => {
  const p = period(req);
  res.json({ range: range(p), ...(await receivablesReport(p, undefined, await caseScopeWhere(req.user))) });
});

/** Client debts (open client invoices; after-visa instalments flagged) with the «Xatırlat» button. */
adminFinanceRouter.get('/client-debts', async (req, res) => {
  res.json(await listClientDebts(await caseScopeWhere(req.user)));
});

adminFinanceRouter.post('/client-debts/:invoiceId/remind', async (req, res) => {
  if (isImpersonating()) throw forbidden('IMPERSONATION_READ_ONLY');
  const inv = await prisma.clientInvoice.findUnique({ where: { id: String(req.params.invoiceId) }, select: { id: true, clientId: true, caseId: true } });
  if (!inv) throw notFound('INVOICE_NOT_FOUND');
  if (inv.caseId) await assertCaseInScope(req.user!, inv.caseId);
  await assertUserInScope(req.user!, inv.clientId);
  const r = await remindClientInvoice(inv.id);
  await audit(req, 'CLIENT_INVOICE_REMIND', inv.id, { number: r.invoice.number, clientId: inv.clientId, kind: r.kind, emailed: r.emailed });
  res.json({ ok: true, remindedAt: r.remindedAt, emailed: r.emailed });
});

adminFinanceRouter.get('/commissions', async (req, res) => {
  const p = period(req);
  res.json({ range: range(p), ...(await commissionsReport(p, await caseScopeWhere(req.user))) });
});

adminFinanceRouter.get('/staff', async (req, res) => {
  const p = period(req);
  res.json({ range: range(p), staff: await staffReport(p, await caseScopeWhere(req.user)) });
});

adminFinanceRouter.get('/by-type', async (req, res) => {
  const p = period(req);
  res.json({ range: range(p), ...(await byTypeReport(p, await caseScopeWhere(req.user))) });
});

adminFinanceRouter.get('/export.xlsx', async (req, res) => {
  const p = period(req);
  const { buffer, filename, rows } = await financeWorkbook(p, undefined, await caseScopeWhere(req.user));
  await audit(req, 'FINANCE_EXPORT', undefined, { from: p.from, to: p.to, ...rows });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(buffer);
});
