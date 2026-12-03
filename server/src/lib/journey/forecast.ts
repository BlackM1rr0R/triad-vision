import type { CaseStatus, VisaType } from '@prisma/client';
import { prisma } from '../../db.js';

/**
 * Expected dates ("forecast") for the remaining steps of a case.
 *
 * Each step's duration is the historical median for the case's visa category (with the 25th–75th
 * percentile as the range), falling back to all cases, then to fixed defaults; an admin override
 * on VisaCategory.forecast wins over everything. Dates are projected from the moment the case
 * entered its current step. The historical ranges are cached per visa category for 10 minutes.
 */

export const STEP_KEYS = ['DOCUMENTS', 'CONTRACT', 'APPOINTMENT', 'DECISION'] as const;
export type StepKey = (typeof STEP_KEYS)[number];

export const STEP_STATUSES: Record<StepKey, CaseStatus[]> = {
  DOCUMENTS: ['DOCUMENTS_PENDING', 'DOCUMENTS_REVIEW'],
  // Embassy documents now come inside the contract phase (before the main contract is sent).
  CONTRACT: ['CONTRACT_SENT', 'CONTRACT_SIGNED', 'EMBASSY_DOCUMENTS', 'EMBASSY_REVIEW'],
  APPOINTMENT: ['APPOINTMENT_SCHEDULED'],
  DECISION: ['DECISION_PENDING'],
};

/** Fallback when there is no usable history (days). */
export const DEFAULT_RANGES: Record<StepKey, [number, number]> = {
  DOCUMENTS: [10, 20],
  CONTRACT: [17, 35],
  APPOINTMENT: [21, 45],
  DECISION: [14, 42],
};

/**
 * Fallback durations per kind of application (days), used until enough history exists. A Schengen
 * visitor visa takes weeks, a family reunion months; work and Ausbildung visas sit in between.
 */
export const DEFAULTS_BY_TYPE: Record<VisaType, Record<StepKey, [number, number]>> = {
  WORK: DEFAULT_RANGES,
  AUSBILDUNG: { DOCUMENTS: [10, 21], CONTRACT: [21, 49], APPOINTMENT: [21, 60], DECISION: [21, 56] },
  WEITERBILDUNG: { DOCUMENTS: [10, 21], CONTRACT: [21, 42], APPOINTMENT: [21, 60], DECISION: [21, 56] },
  JOB_SEEKER: { DOCUMENTS: [7, 14], CONTRACT: [9, 26], APPOINTMENT: [21, 60], DECISION: [14, 42] },
  STUDY: { DOCUMENTS: [14, 28], CONTRACT: [17, 35], APPOINTMENT: [21, 60], DECISION: [21, 56] },
  FAMILY: { DOCUMENTS: [10, 21], CONTRACT: [17, 35], APPOINTMENT: [30, 90], DECISION: [30, 90] },
  TOURIST: { DOCUMENTS: [3, 7], CONTRACT: [4, 10], APPOINTMENT: [7, 21], DECISION: [7, 15] },
};

/** Fewer samples than this and the history is not trusted for a step. */
export const MIN_SAMPLE = 3;
export const CACHE_TTL_MS = 10 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;
/** Only the most recent cases feed the statistics (older practice is less representative). */
const HISTORY_CASES = 500;

export type BasedOn = 'history' | 'default' | 'override';

export interface StepRange {
  minDays: number;
  maxDays: number;
  basedOn: BasedOn;
  sample: number;
}
export type Ranges = Record<StepKey, StepRange>;

export interface ForecastStep extends StepRange {
  key: StepKey;
  status: 'done' | 'current' | 'upcoming';
  /** When the case entered / left the step (done and current steps). */
  enteredAt: Date | null;
  leftAt: Date | null;
  expectedFrom: Date | null;
  expectedTo: Date | null;
}

export interface Forecast {
  status: CaseStatus;
  /** Kind of application: the client names the contract step after it (work / Ausbildung contract). */
  visaType?: VisaType;
  currentStep: StepKey | null;
  currentSince: Date | null;
  steps: ForecastStep[];
  estimatedDecision: { from: Date; to: Date } | null;
}

export type ForecastOverride = Partial<Record<StepKey, [number, number] | null>>;

/** Largest value an admin may enter for a step (days). */
export const MAX_OVERRIDE_DAYS = 730;
/** An override range: whole days, min >= 0, max >= min (0-0 is allowed: the step takes no time). */
export const isValidRange = (min: unknown, max: unknown): boolean =>
  typeof min === 'number' && typeof max === 'number' && Number.isInteger(min) && Number.isInteger(max) && min >= 0 && max >= min && max <= MAX_OVERRIDE_DAYS;

export const stepOf = (status: CaseStatus): StepKey | null =>
  STEP_KEYS.find((k) => STEP_STATUSES[k].includes(status)) ?? null;

// ─── Pure math ─────────────────────────────────────────────────────────

export const median = (values: number[]) => {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

/** Linear-interpolated quantile (0..1) of a sample. */
export const quantile = (values: number[], q: number) => {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
};

/** Range [min, max] in whole days from a sample of step durations: p25–p75 around the median, at least 1 day. */
export const rangeFromSample = (days: number[]): [number, number] => {
  const med = median(days);
  const min = Math.max(1, Math.round(Math.min(med, quantile(days, 0.25))));
  const max = Math.max(min, Math.round(Math.max(med, quantile(days, 0.75))));
  return [min, max];
};

export interface StatusPoint {
  status: CaseStatus;
  at: Date;
}

/**
 * Durations (days) per step for one case, from its status history (oldest → newest). A step counts
 * once the case left it for a different step or a final status; the current step is not included.
 */
export const stepDurations = (history: StatusPoint[]): Partial<Record<StepKey, number>> => {
  const out: Partial<Record<StepKey, number>> = {};
  let runStep: StepKey | null = null;
  let runStart: Date | null = null;
  for (const p of history) {
    const step = stepOf(p.status);
    if (step === runStep) continue;
    if (runStep && runStart && out[runStep] === undefined) {
      out[runStep] = Math.max(0, (p.at.getTime() - runStart.getTime()) / DAY);
    }
    runStep = step;
    runStart = step ? p.at : null;
  }
  return out;
};

/** Per-step ranges from historical samples (category first, then all cases), defaults and overrides. */
export const resolveRanges = (
  samples: { category: Partial<Record<StepKey, number[]>>; all: Partial<Record<StepKey, number[]>> },
  override: ForecastOverride | null | undefined,
  defaults: Record<StepKey, [number, number]> = DEFAULT_RANGES,
): Ranges => {
  const out = {} as Ranges;
  for (const key of STEP_KEYS) {
    const o = override?.[key];
    if (o && Array.isArray(o) && o.length === 2 && isValidRange(o[0], o[1])) {
      out[key] = { minDays: o[0], maxDays: o[1], basedOn: 'override', sample: 0 };
      continue;
    }
    const cat = samples.category[key] ?? [];
    const all = samples.all[key] ?? [];
    const use = cat.length >= MIN_SAMPLE ? cat : all.length >= MIN_SAMPLE ? all : null;
    if (use) {
      const [minDays, maxDays] = rangeFromSample(use);
      out[key] = { minDays, maxDays, basedOn: 'history', sample: use.length };
    } else {
      const [minDays, maxDays] = defaults[key];
      out[key] = { minDays, maxDays, basedOn: 'default', sample: 0 };
    }
  }
  return out;
};

const addDays = (d: Date, days: number) => new Date(d.getTime() + days * DAY);

/**
 * Projects the steps of a case: done steps carry their actual dates, the current step a window
 * from its entry time, and later steps chain from the previous window.
 */
export const computeForecast = (input: { status: CaseStatus; history: StatusPoint[]; ranges: Ranges; now?: Date }): Forecast => {
  const { status, ranges } = input;
  const now = input.now ?? new Date();
  const history = [...input.history].sort((a, b) => a.at.getTime() - b.at.getTime());
  const currentStep = stepOf(status);
  const final = status === 'APPROVED' || status === 'REJECTED' || status === 'CANCELLED';
  const cancelled = status === 'CANCELLED';

  // Entry/exit of every step: first entry, and the first later point that belongs to another step.
  const entered: Partial<Record<StepKey, Date>> = {};
  const left: Partial<Record<StepKey, Date>> = {};
  let run: StepKey | null = null;
  for (const p of history) {
    const s = stepOf(p.status);
    if (s === run) continue;
    if (run && !left[run]) left[run] = p.at;
    run = s;
    if (s && !entered[s]) entered[s] = p.at;
    // Re-entering a step (reopen / rollback) restarts its clock.
    if (s && left[s]) {
      entered[s] = p.at;
      delete left[s];
    }
  }
  const currentIndex = currentStep ? STEP_KEYS.indexOf(currentStep) : final ? STEP_KEYS.length : -1;
  const currentSince = currentStep ? entered[currentStep] ?? history.at(-1)?.at ?? now : null;

  let chainFrom: Date | null = null;
  let chainTo: Date | null = null;
  const steps: ForecastStep[] = STEP_KEYS.map((key, i) => {
    const r = ranges[key];
    const base = { key, ...r, enteredAt: entered[key] ?? null, leftAt: left[key] ?? null };
    if (cancelled) return { ...base, status: 'upcoming' as const, expectedFrom: null, expectedTo: null };
    if (i < currentIndex) return { ...base, status: 'done' as const, expectedFrom: null, expectedTo: null };
    if (i === currentIndex && currentStep) {
      const start = currentSince ?? now;
      chainFrom = addDays(start, r.minDays);
      chainTo = addDays(start, r.maxDays);
      // A step that already overran its window still ends "soon", never in the past.
      if (chainTo < now) chainTo = addDays(now, Math.max(1, Math.round((r.maxDays - r.minDays) / 2)));
      if (chainFrom < now) chainFrom = now;
      return { ...base, status: 'current' as const, expectedFrom: chainFrom, expectedTo: chainTo };
    }
    if (!chainFrom || !chainTo) return { ...base, status: 'upcoming' as const, expectedFrom: null, expectedTo: null };
    chainFrom = addDays(chainFrom, r.minDays);
    chainTo = addDays(chainTo, r.maxDays);
    return { ...base, status: 'upcoming' as const, expectedFrom: chainFrom, expectedTo: chainTo };
  });

  const decision = steps[steps.length - 1];
  return {
    status,
    currentStep,
    currentSince,
    steps,
    estimatedDecision: decision.expectedFrom && decision.expectedTo ? { from: decision.expectedFrom, to: decision.expectedTo } : null,
  };
};

// ─── Data access + cache ───────────────────────────────────────────────

type Samples = Partial<Record<StepKey, number[]>>;
const cache = new Map<string, { at: number; samples: Samples }>();
const inflight = new Map<string, Promise<Samples>>();

export const clearForecastCache = () => {
  cache.clear();
};

const sampleKey = (visaCategoryId: string | null) => (visaCategoryId ? `visa:${visaCategoryId}` : 'all');

/** Step duration samples over the most recent cases (of one visa category, or all). */
const loadSamples = async (visaCategoryId: string | null): Promise<Samples> => {
  const key = sampleKey(visaCategoryId);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.samples;
  const pending = inflight.get(key);
  if (pending) return pending;
  const p = (async () => {
    const cases = await prisma.case.findMany({
      where: visaCategoryId ? { visaCategoryId } : {},
      select: { id: true },
      orderBy: { createdAt: 'desc' },
      take: HISTORY_CASES,
    });
    const events = cases.length
      ? await prisma.caseEvent.findMany({
          where: { caseId: { in: cases.map((c) => c.id) }, toStatus: { not: null } },
          select: { caseId: true, toStatus: true, createdAt: true },
          orderBy: { createdAt: 'asc' },
        })
      : [];
    const byCase = new Map<string, StatusPoint[]>();
    for (const e of events) {
      const list = byCase.get(e.caseId) ?? [];
      list.push({ status: e.toStatus as CaseStatus, at: e.createdAt });
      byCase.set(e.caseId, list);
    }
    const samples: Samples = {};
    for (const history of byCase.values()) {
      const d = stepDurations(history);
      for (const k of STEP_KEYS) {
        if (d[k] !== undefined) (samples[k] ??= []).push(d[k]!);
      }
    }
    cache.set(key, { at: Date.now(), samples });
    return samples;
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
};

export const parseOverride = (raw: unknown): ForecastOverride | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: ForecastOverride = {};
  for (const k of STEP_KEYS) {
    const v = (raw as Record<string, unknown>)[k];
    if (Array.isArray(v) && v.length === 2 && typeof v[0] === 'number' && typeof v[1] === 'number') out[k] = [v[0], v[1]]; // keys of removed steps (EMBASSY) are ignored
  }
  return out;
};

/** Unit the admin enters a step in on the forecast page; the stored values are always days (week × 7). */
export const FORECAST_UNITS = ['day', 'week'] as const;
export type ForecastUnit = (typeof FORECAST_UNITS)[number];

/** Per-step display units stored next to the override (`VisaCategory.forecast.units`); missing = days. */
export const parseUnits = (raw: unknown): Partial<Record<StepKey, ForecastUnit>> => {
  const units = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>).units : null;
  if (!units || typeof units !== 'object' || Array.isArray(units)) return {};
  return Object.fromEntries(STEP_KEYS.filter((k) => (units as Record<string, unknown>)[k] === 'week').map((k) => [k, 'week' as const]));
};

/** Ranges for a visa category (null = cases without a category): history → defaults, overridden by the admin. */
export const rangesFor = async (visaCategoryId: string | null, visaType: VisaType = 'WORK'): Promise<Ranges> => {
  const [category, all, visa] = await Promise.all([
    visaCategoryId ? loadSamples(visaCategoryId) : Promise.resolve({} as Samples),
    // The history of all cases is mostly work visas, so it only stands in for work applications.
    visaType === 'WORK' ? loadSamples(null) : Promise.resolve({} as Samples),
    visaCategoryId ? prisma.visaCategory.findUnique({ where: { id: visaCategoryId }, select: { forecast: true } }) : null,
  ]);
  return resolveRanges({ category, all }, parseOverride(visa?.forecast), DEFAULTS_BY_TYPE[visaType]);
};

/**
 * Pure: the status the steps are projected from. Documents under review with nothing left to check and at least
 * one accepted (all accepted, none pending) already wait for the Əmək müqaviləsi — the status line says
 * "Əmək müqaviləsi hazırlanır" (lib/account/statusLine) and the current-step card "Sənədləriniz qəbul edildi",
 * so the contract step is the current one (from the last upload / status change on).
 */
export const projectedStatus = (
  status: CaseStatus,
  history: StatusPoint[],
  docs: { pending: number; accepted: number; lastAt: Date | null },
): { status: CaseStatus; history: StatusPoint[] } => {
  if (status !== 'DOCUMENTS_REVIEW' || docs.pending > 0 || docs.accepted === 0) return { status, history };
  const last = history.reduce<Date | null>((m, p) => (!m || p.at > m ? p.at : m), null);
  const at = docs.lastAt && (!last || docs.lastAt > last) ? docs.lastAt : (last ?? new Date());
  return { status: 'CONTRACT_SENT', history: [...history, { status: 'CONTRACT_SENT', at }] };
};

/** Forecast of one case from its stored status events. */
export const forecastForCase = async (caseId: string): Promise<Forecast> => {
  const c = await prisma.case.findUniqueOrThrow({
    where: { id: caseId },
    select: {
      status: true,
      visaCategoryId: true,
      visaType: true,
      createdAt: true,
      events: { where: { toStatus: { not: null } }, select: { toStatus: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
    },
  });
  const ranges = await rangesFor(c.visaCategoryId, c.visaType);
  const history: StatusPoint[] = c.events.map((e) => ({ status: e.toStatus as CaseStatus, at: e.createdAt }));
  if (!history.length) history.push({ status: 'DOCUMENTS_PENDING', at: c.createdAt });
  let projected = { status: c.status, history };
  if (c.status === 'DOCUMENTS_REVIEW') {
    // Same rule as the status line: the requirement documents of the first stage, none left to check.
    const where = { caseId, stage: 'INITIAL' as const, requirementId: { not: null } };
    const [pending, accepted, last] = await Promise.all([
      prisma.document.count({ where: { ...where, status: 'PENDING' } }),
      prisma.document.count({ where: { ...where, status: 'ACCEPTED' } }),
      prisma.document.findFirst({ where, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }),
    ]);
    projected = projectedStatus(c.status, history, { pending, accepted, lastAt: last?.createdAt ?? null });
  }
  // The real status stays on the result; only the steps follow the projected one.
  return { ...computeForecast({ status: projected.status, history: projected.history, ranges }), status: c.status, visaType: c.visaType };
};

// ─── Travel after the visa ─────────────────────────────────────────────

/** Days from the visa decision to arrival in Germany when there is no usable history. */
export const DEFAULT_TRAVEL_RANGE: [number, number] = [14, 42];
let travelCache: { at: number; range: StepRange } | null = null;

/**
 * Decision → arrival (days) over the most recent approved cases with a recorded arrival: p25–p75 around
 * the median like the steps, else DEFAULT_TRAVEL_RANGE. Cached for CACHE_TTL_MS.
 */
export const travelRange = async (): Promise<StepRange> => {
  if (travelCache && Date.now() - travelCache.at < CACHE_TTL_MS) return travelCache.range;
  const rows = await prisma.arrivalFollowUp.findMany({
    where: { case: { status: 'APPROVED', decisionAt: { not: null } } },
    select: { arrivedAt: true, case: { select: { decisionAt: true } } },
    orderBy: { arrivedAt: 'desc' },
    take: HISTORY_CASES,
  });
  const days = rows
    .map((r) => (r.arrivedAt.getTime() - r.case.decisionAt!.getTime()) / DAY)
    .filter((d) => d >= 0 && d <= 365);
  let range: StepRange;
  if (days.length >= MIN_SAMPLE) {
    const [minDays, maxDays] = rangeFromSample(days);
    range = { minDays, maxDays, basedOn: 'history', sample: days.length };
  } else {
    range = { minDays: DEFAULT_TRAVEL_RANGE[0], maxDays: DEFAULT_TRAVEL_RANGE[1], basedOn: 'default', sample: 0 };
  }
  travelCache = { at: Date.now(), range };
  return range;
};

/**
 * Expected travel / arrival window: from the decision (approved, nothing booked yet) or from the
 * forecast decision window (open case). Null once travel is booked or done, or the window is past.
 */
export const travelWindow = (input: {
  outcome: 'APPROVED' | 'REJECTED' | 'CANCELLED' | null;
  decisionAt: Date | null;
  estimatedDecision: { from: Date; to: Date } | null;
  range: Pick<StepRange, 'minDays' | 'maxDays'>;
  booked: boolean;
  now: Date;
}): { from: Date; to: Date } | null => {
  const { outcome, range, now } = input;
  if (input.booked || outcome === 'REJECTED' || outcome === 'CANCELLED') return null;
  let from: Date;
  let to: Date;
  if (outcome === 'APPROVED') {
    const base = input.decisionAt ?? now;
    from = addDays(base, range.minDays);
    to = addDays(base, range.maxDays);
  } else if (input.estimatedDecision) {
    from = addDays(input.estimatedDecision.from, range.minDays);
    to = addDays(input.estimatedDecision.to, range.maxDays);
  } else return null;
  if (to < now) return null;
  return { from: from < now ? now : from, to };
};
