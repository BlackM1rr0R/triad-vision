import { z } from 'zod';

/**
 * The German address staff enter for a client (ArrivalPlan.housingAddress, Json): street, postal code, city,
 * contact person / phone, a note and an optional map link. Shown to the client in the arrival plan and the arrival card.
 */
export interface ArrivalAddress {
  street: string;
  postalCode: string;
  city: string;
  contactName: string | null;
  contactPhone: string | null;
  note: string | null;
  mapsUrl: string | null;
}

const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v ? v : null));

/** Only http(s) links (map links are opened by the client; no javascript: / data: URLs). */
const mapsUrl = z
  .string()
  .trim()
  .max(500)
  .nullable()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^https:\/\/[^\s]+$/i.test(v), 'INVALID_MAPS_URL');

export const addressSchema = z
  .object({
    street: z.string().trim().min(3).max(160),
    postalCode: z.string().trim().regex(/^\d{5}$/, 'INVALID_POSTAL_CODE'),
    city: z.string().trim().min(2).max(80),
    contactName: opt(120),
    contactPhone: opt(40),
    note: opt(1000),
    mapsUrl,
  })
  .strict();

/** Stored JSON → typed address (null when missing or malformed). */
export const readAddress = (v: unknown): ArrivalAddress | null => {
  if (!v || typeof v !== 'object') return null;
  const r = addressSchema.safeParse(v);
  return r.success ? r.data : null;
};

/** "Musterstraße 5, 10115 Berlin" */
export const addressLine = (a: Pick<ArrivalAddress, 'street' | 'postalCode' | 'city'>) => `${a.street}, ${a.postalCode} ${a.city}`;

/** Text used in notifications / the calendar entry. */
export const addressText = (a: ArrivalAddress) =>
  [addressLine(a), a.contactName || a.contactPhone ? [a.contactName, a.contactPhone].filter(Boolean).join(' · ') : null, a.note, a.mapsUrl].filter(Boolean).join('\n');
