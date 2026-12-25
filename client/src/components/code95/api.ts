import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { api, errorCode } from '@/lib/api';

/** Server: lib/code95 (routes/code95.ts). */
export type Code95Status = 'REQUESTED' | 'PAYMENT_DUE' | 'PAID' | 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';

export interface Code95Application {
  id: string;
  status: Code95Status;
  requestedAt: string;
  /** Opened by the system after the visa: the client cannot withdraw it. */
  mandatory?: boolean;
  amountCents: number | null;
  currency: string | null;
  paidAt: string | null;
  appointmentAt: string | null;
  appointmentPlace: string | null;
  /** IANA zone of the place (Europe/Vilnius): the time is shown in it (lib/appointmentTz). */
  appointmentTz?: string | null;
  appointmentNote: string | null;
  daysLeft: number | null;
  passed: boolean;
  completedAt: string | null;
  certificateDocumentId: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
}

export interface Code95View {
  caseId: string;
  eligible: boolean;
  visible: boolean;
  application: Code95Application | null;
  /** confirmed = staff confirmed the time (else "Gözləyir"). */
  visit: { id: string; startsAt: string; endsAt: string; location: string | null; confirmed?: boolean } | null;
  files: { id: string; name: string; mimeType: string; size: number; createdAt: string }[];
  /** Order after the visa (server lib/code95/gate): CODE95 → TRUCK_DOCS → ARRIVAL. */
  step?: 'CODE95' | 'TRUCK_DOCS' | 'ARRIVAL';
  skipped?: boolean;
  truckDocsOk?: boolean;
  /** ADR / Taxo kartı (optional) after the visa. */
  truckDocs?: TruckDoc[];
}

export type TruckDocStatus = 'MISSING' | 'PENDING' | 'ACCEPTED' | 'REJECTED';
export interface TruckDoc {
  key: 'ADR' | 'DRIVER_CARD';
  title: { az: string; de: string; en: string; ru: string };
  status: TruckDocStatus;
  files: { id: string; name: string; status: string; createdAt: string }[];
}

export const code95Keys = {
  client: (caseId: string) => ['code95', 'client', caseId] as const,
  admin: (caseId: string) => ['admin', 'code95', caseId] as const,
  partner: (caseId: string) => ['partner', 'code95', caseId] as const,
};

export const useClientCode95 = (caseId: string, enabled = true) =>
  useQuery({
    queryKey: code95Keys.client(caseId),
    queryFn: async () => (await api.get<{ code95: Code95View }>(`/code95/cases/${caseId}`)).data.code95,
    enabled: enabled && !!caseId,
    staleTime: 20_000,
  });

export const useAdminCode95 = (caseId: string, enabled = true) =>
  useQuery({
    queryKey: code95Keys.admin(caseId),
    queryFn: async () => (await api.get<{ code95: Code95View }>(`/admin/cases/${caseId}/code95`)).data.code95,
    enabled: enabled && !!caseId,
    staleTime: 15_000,
  });

/** Toast with the Cod 95 text of the error code (`code95.errors.*` / `adminCode95.errors.*`), else the generic one. */
export const useCode95Error = (area: 'code95' | 'adminCode95') => {
  const { t, i18n } = useTranslation();
  return useCallback(
    (err: unknown) => {
      const code = errorCode(err);
      const keys = [`${area}.errors.${code}`, `cp.errors.${code}`];
      const key = keys.find((k) => i18n.exists(k));
      toast.error(key ? t(key) : t('common.error'));
    },
    [t, i18n, area],
  );
};

export const fmtMoney = (cents: number | null, currency: string | null, lng: string) =>
  cents == null ? '' : new Intl.NumberFormat(lng, { style: 'currency', currency: currency || 'AZN' }).format(cents / 100);
