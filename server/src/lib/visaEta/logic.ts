/**
 * Visa ETA ("Vizanız təxminən nə vaxt hazır olar?") — pure logic. From the status history of cases that reached
 * APPROVED in the last 18 months: per status, how many days passed between entering it and APPROVED (median and the
 * 25th–75th percentile range). A status needs at least MIN_SAMPLES cases, otherwise there is no estimate.
 */
export const MIN_SAMPLES = 5;
export const WINDOW_MONTHS = 18;
const DAY = 86_400_000;

/** No estimate for these (already decided). */
export const FINAL_STATUSES = ['APPROVED', 'REJECTED', 'CANCELLED'] as const;

export interface EtaEvent {
  toStatus: string | null;
  createdAt: Date;
}
export interface ApprovedCase {
  approvedAt: Date;
  events: EtaEvent[];
}
export interface EtaRow {
  n: number;
  p25: number;
  median: number;
  p75: number;
}
export type EtaTable = Record<string, EtaRow>;

/** Linear-interpolated percentile of a sorted list (p in 0..1). */
export const percentile = (sorted: number[], p: number): number => {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
};

export const windowStart = (now: Date) => {
  const d = new Date(now);
  d.setMonth(d.getMonth() - WINDOW_MONTHS);
  return d;
};

/** Per status: days from (the last) entry into the status before approval until approval. Approved outside the window are ignored. */
export const computeEtaTable = (cases: ApprovedCase[], now = new Date()): EtaTable => {
  const from = windowStart(now).getTime();
  const samples = new Map<string, number[]>();
  for (const c of cases) {
    const end = c.approvedAt.getTime();
    if (end < from || end > now.getTime()) continue;
    const entered = new Map<string, number>();
    for (const e of [...c.events].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
      const t = e.createdAt.getTime();
      if (!e.toStatus || t > end || (FINAL_STATUSES as readonly string[]).includes(e.toStatus)) continue;
      entered.set(e.toStatus, t); // the last entry wins (a case may go back)
    }
    for (const [status, t] of entered) {
      const list = samples.get(status) ?? [];
      list.push((end - t) / DAY);
      samples.set(status, list);
    }
  }
  const table: EtaTable = {};
  for (const [status, list] of samples) {
    if (list.length < MIN_SAMPLES) continue;
    const s = [...list].sort((a, b) => a - b);
    table[status] = { n: s.length, p25: percentile(s, 0.25), median: percentile(s, 0.5), p75: percentile(s, 0.75) };
  }
  return table;
};

export interface EtaEstimate {
  from: string;
  to: string;
  median: string;
  basedOn: number;
}

/** Dates counted from when the case entered its current status; null when final, thin data, or the case is already slower than 75 % of the others. */
export const estimateFor = (table: EtaTable, status: string, enteredAt: Date, now = new Date()): EtaEstimate | null => {
  if ((FINAL_STATUSES as readonly string[]).includes(status)) return null;
  const row = table[status];
  if (!row || row.n < MIN_SAMPLES) return null;
  const at = (days: number) => new Date(enteredAt.getTime() + days * DAY);
  const to = at(row.p75);
  if (to.getTime() < now.getTime()) return null;
  const clamp = (d: Date) => (d.getTime() < now.getTime() ? now : d);
  return { from: clamp(at(row.p25)).toISOString(), to: to.toISOString(), median: clamp(at(row.median)).toISOString(), basedOn: row.n };
};
