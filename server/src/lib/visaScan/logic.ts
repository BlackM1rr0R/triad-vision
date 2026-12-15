import path from 'node:path';
import type { Prisma } from '@prisma/client';
import { casesOfPartner } from '../partners/caseLink.js';

/**
 * The visa scan of an approved case ("Viza") and the admin list "Vizalar": pure rules (no database here;
 * ./service.ts stores the files, routes/admin/visas.ts lists them).
 *
 *  - the scan is a case document of stage VISA stored by staff, named "Viza — <case number>.<ext>" (a second one:
 *    "… (2).<ext>"); that name is the marker that finds it again (no schema change);
 *  - stage VISA staff files reach the client in "Bizdən gələn sənədlər" (group "Viza", lib/receivedDocs);
 *  - a copy goes into the client's drive folder, subfolder "Visum".
 */
export const VISA_DOC_TITLE = 'Viza';
export const VISA_DRIVE_FOLDER = 'Visum';
export const MAX_VISA_FILES = 5;
/** "Expiring soon" in the Vizalar list: valid-to within this many days from today. */
export const VISA_SOON_DAYS = 30;

const prefixOf = (caseNumber: string) => `${VISA_DOC_TITLE} — ${caseNumber}`;

/** The marker every visa scan name starts with ("Viza — "). */
export const VISA_NAME_PREFIX = `${VISA_DOC_TITLE} — `;

export const isVisaDocName = (name: string) => name.startsWith(VISA_NAME_PREFIX);

/** "Viza — TV-2026-0001.pdf", then "… (2).pdf" – the first name not in `taken` (lower-case compare). */
export const visaDocName = (caseNumber: string, originalName: string, taken: Iterable<string>) => {
  const used = new Set([...taken].map((n) => n.toLocaleLowerCase('az')));
  const ext = path.extname(originalName).toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 8);
  const base = prefixOf(caseNumber);
  let name = `${base}${ext}`;
  for (let i = 2; used.has(name.toLocaleLowerCase('az')); i++) name = `${base} (${i})${ext}`;
  return name;
};

/** Visa validity at `now`: expired (valid-to passed), soon (within VISA_SOON_DAYS), valid, or unknown (no date). */
export type VisaValidity = 'expired' | 'soon' | 'valid' | 'unknown';

const DAY_MS = 24 * 60 * 60 * 1000;

export const visaValidity = (validTo: Date | null | undefined, now = new Date()): VisaValidity => {
  if (!validTo) return 'unknown';
  if (validTo.getTime() < now.getTime()) return 'expired';
  return validTo.getTime() - now.getTime() <= VISA_SOON_DAYS * DAY_MS ? 'soon' : 'valid';
};

/** valid-from must not be after valid-to (both optional). */
export const validRangeOk = (from?: Date | null, to?: Date | null) => !from || !to || from.getTime() <= to.getTime();

/** Azerbaijan has no daylight saving time: UTC+4 all year. */
const BAKU_OFFSET_MS = 4 * 60 * 60 * 1000;
const bakuDayStart = (day: string) => new Date(Date.parse(`${day}T00:00:00.000Z`) - BAKU_OFFSET_MS);

export interface VisaListFilter {
  search?: string;
  /** Valid-to range, YYYY-MM-DD Baku days, inclusive. */
  validFrom?: string;
  validTo?: string;
  /** soon = valid-to within VISA_SOON_DAYS, expired = valid-to passed, valid = still valid. */
  expiry?: 'soon' | 'expired' | 'valid';
  /** Partner or referrer of the case ('none' = neither). */
  partnerId?: string;
  hasFile?: boolean;
}

/** Where a visa scan document lies (stage VISA, the "Viza — " marker). */
export const visaDocWhere: Prisma.DocumentWhereInput = { stage: 'VISA', originalName: { startsWith: VISA_NAME_PREFIX } };

/** Prisma filter of the Vizalar list: approved cases (the visa was issued) matching the filters. */
export const visaListWhere = (f: VisaListFilter, now = new Date()): Prisma.CaseWhereInput => {
  const and: Prisma.CaseWhereInput[] = [{ status: 'APPROVED' }];
  if (f.search) {
    for (const w of f.search.split(/\s+/).filter(Boolean).slice(0, 5)) {
      and.push({
        OR: [
          { number: { contains: w } },
          { client: { firstName: { contains: w } } },
          { client: { lastName: { contains: w } } },
          { client: { email: { contains: w } } },
        ],
      });
    }
  }
  if (f.validFrom || f.validTo) {
    and.push({
      visaValidTo: {
        ...(f.validFrom ? { gte: bakuDayStart(f.validFrom) } : {}),
        ...(f.validTo ? { lt: new Date(bakuDayStart(f.validTo).getTime() + DAY_MS) } : {}),
      },
    });
  }
  if (f.expiry === 'soon') and.push({ visaValidTo: { gte: now, lte: new Date(now.getTime() + VISA_SOON_DAYS * DAY_MS) } });
  if (f.expiry === 'expired') and.push({ visaValidTo: { lt: now } });
  if (f.expiry === 'valid') and.push({ visaValidTo: { gte: now } });
  if (f.partnerId === 'none') and.push({ partnerId: null, referrerId: null });
  else if (f.partnerId) and.push(casesOfPartner(f.partnerId));
  if (f.hasFile === true) and.push({ documents: { some: visaDocWhere } });
  if (f.hasFile === false) and.push({ documents: { none: visaDocWhere } });
  return { AND: and };
};

/** One row of the list / export. */
export interface VisaRow {
  caseId: string;
  number: string;
  clientName: string;
  visaType: string;
  visaLabel: string | null;
  validFrom: Date | null;
  validTo: Date | null;
  decidedAt: Date | null;
  partnerName: string | null;
  referrerName: string | null;
  files: { id: string; name: string }[];
}

const day = (d: Date | null) => (d ? new Date(d.getTime() + BAKU_OFFSET_MS).toISOString().slice(0, 10) : '');

export const VISA_EXPORT_HEADERS = ['Müraciət', 'Müştəri', 'Viza növü', 'Viza kateqoriyası', 'Etibarlıdır (başlanğıc)', 'Etibarlıdır (son)', 'Qərar tarixi', 'Partnyor', 'Müştəri gətirən', 'Viza faylı'];

/** Export table (CSV / Excel): one line per case; dates as Baku days. Cells are made formula-safe by the writers. */
export const visaExportRows = (rows: VisaRow[]): unknown[][] =>
  rows.map((r) => [
    r.number,
    r.clientName,
    r.visaType,
    r.visaLabel ?? '',
    day(r.validFrom),
    day(r.validTo),
    day(r.decidedAt),
    r.partnerName ?? '',
    r.referrerName ?? '',
    r.files.length ? 'bəli' : 'xeyr',
  ]);
