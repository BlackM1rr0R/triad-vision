import type { Prisma } from '@prisma/client';
import { prisma } from '../../db.js';

/**
 * Truck driver cases (LKW / §19c Berufskraftfahrer): three OPTIONAL documents in the first document list and three
 * sub-folders in the client's drive folder. A case is a truck driver case by its visa category (slug) — the
 * document list and folders follow the category; the Cod 95 service (lib/code95/service.ts) also accepts the
 * profession ("LKW sürücüsü", "Truck driver" …).
 */

type L10n = { az: string; de: string; en: string; ru: string };

export const TRUCK_CATEGORY_SLUGS = ['lkw-fahrer', 'lkw', 'truck-drivers', 'berufskraftfahrer', 'busfahrer', 'bus-drivers'];

const OPTIONAL_HINT: L10n = {
  az: 'İstəyə görə: varsa yükləyin.',
  de: 'Optional: bitte hochladen, falls vorhanden.',
  en: 'Optional: upload it if you have one.',
  ru: 'По желанию: загрузите, если есть.',
};

/** Requirement key → drive sub-folder of the client folder. */
export const TRUCK_REQUIREMENT_FOLDER: Record<string, string> = { DRIVER_CARD: 'Fahrerkarte', CODE95: 'Code 95', ADR: 'ADR' };
export const TRUCK_FOLDERS = Object.values(TRUCK_REQUIREMENT_FOLDER);
export const CODE95_FOLDER = TRUCK_REQUIREMENT_FOLDER.CODE95;

export const TRUCK_DRIVER_REQUIREMENTS: { key: string; title: L10n; description: L10n; required: false }[] = [
  { key: 'DRIVER_CARD', required: false, title: { az: 'Taxo kartı (Fahrerkarte)', de: 'Fahrerkarte (Tachograph)', en: 'Driver card (tachograph)', ru: 'Карта водителя (тахограф)' }, description: OPTIONAL_HINT },
  { key: 'CODE95', required: false, title: { az: 'Cod 95 (Fahrerqualifizierung / Schlüsselzahl 95)', de: 'Code 95 (Fahrerqualifizierung / Schlüsselzahl 95)', en: 'Code 95 (driver qualification / key number 95)', ru: 'Код 95 (квалификация водителя / Schlüsselzahl 95)' }, description: OPTIONAL_HINT },
  { key: 'ADR', required: false, title: { az: 'ADR sertifikatı (ADR-Schein)', de: 'ADR-Schein (Gefahrgut)', en: 'ADR certificate (dangerous goods)', ru: 'Свидетельство ДОПОГ (ADR)' }, description: OPTIONAL_HINT },
];

/** Pure: the visa category is a truck driver category. */
export const isTruckCategory = (slug: string | null | undefined) => !!slug && TRUCK_CATEGORY_SLUGS.includes(slug.toLowerCase());

const TRUCK_PROFESSION = /(\blkw|kraftfahrer|\btruck|\btır\b|грузовик|фур[аы]|busfahrer|\bbus driver|avtobus|автобус)/i;

/** Pure: the profession names a professional driver ("LKW sürücüsü", "Truck driver", "Водитель грузовика", "Busfahrer", "Avtobus sürücüsü"). */
export const isTruckProfession = (profession: string | null | undefined) => !!profession && TRUCK_PROFESSION.test(profession);

/** Pure: a truck driver case (category or profession). */
export const isTruckCase = (c: { categorySlug?: string | null; profession?: string | null }) => isTruckCategory(c.categorySlug) || isTruckProfession(c.profession);

/** Visa category of a case is a truck category (drives the documents and folders). */
export const caseHasTruckCategory = async (caseId: string, db: Pick<Prisma.TransactionClient, 'case'> = prisma) => {
  const c = await db.case.findUnique({ where: { id: caseId }, select: { visaCategory: { select: { slug: true } } } });
  return isTruckCategory(c?.visaCategory?.slug);
};

/** The truck driver requirements a list is missing (by key), numbered after `startAt`. */
export const missingTruckRequirements = (have: (string | null | undefined)[], startAt: number) => {
  const keys = new Set(have.filter(Boolean));
  return TRUCK_DRIVER_REQUIREMENTS.filter((r) => !keys.has(r.key)).map((r, i) => ({ key: r.key, title: r.title, description: r.description, required: false, sortOrder: startAt + i }));
};
