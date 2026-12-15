import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ExternalLink, Stamp, Trash2, Upload } from 'lucide-react';
import { api, errorCode, fileUrl } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { pagesAdminVisas } from '@/i18n/pagesAdminVisas';
import { confirmDialog } from '@/components/ui/confirmStore';
import { Spinner } from '@/components/ui/Spinner';
import { toastError } from '../labels';
import { useCaseRefresh } from './shared';

registerCopy(pagesAdminVisas);

/** GET/POST /api/admin/cases/:id/visa (server lib/visaScan/service.ts visaPanel). */
interface VisaPanelData {
  status: string;
  validFrom: string | null;
  validTo: string | null;
  maxFiles: number;
  files: { id: string; originalName: string; mimeType: string; size: number; createdAt: string }[];
}

const KNOWN_ERRORS = ['VISA_NOT_APPROVED', 'INVALID_VISA_DATES', 'TOO_MANY_VISA_FILES'];
const dayOf = (iso: string | null) => (iso ? iso.slice(0, 10) : '');

/**
 * "Viza faylı" of an APPROVED case (admin case page, under the decision facts): upload the visa scan (the client sees
 * it in "Bizdən gələn sənədlər", a copy lands in the drive folder "Visum") and set the validity dates.
 */
export const VisaScanPanel = ({ caseId }: { caseId: string }) => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const refreshCase = useCaseRefresh(caseId);
  const key = ['admin-case-visa', caseId];
  const q = useQuery({ queryKey: key, queryFn: async () => (await api.get<VisaPanelData>(`/admin/cases/${caseId}/visa`)).data });
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!q.data) return;
    setFrom(dayOf(q.data.validFrom));
    setTo(dayOf(q.data.validTo));
  }, [q.data]);

  const fail = (err: unknown) => {
    const code = errorCode(err);
    if (KNOWN_ERRORS.includes(code)) toast.error(t(`adminVisas.panel.errors.${code}`));
    else toastError(err);
  };
  const done = async (data: VisaPanelData) => {
    qc.setQueryData(key, data);
    await Promise.all([refreshCase(), qc.invalidateQueries({ queryKey: ['admin-visas'] })]);
  };

  const save = useMutation({
    mutationFn: async (files: File[]) => {
      const form = new FormData();
      for (const f of files) form.append('files', f);
      form.append('validFrom', from);
      form.append('validTo', to);
      return (await api.post<VisaPanelData>(`/admin/cases/${caseId}/visa`, form)).data;
    },
    onSuccess: async (data, files) => {
      await done(data);
      toast.success(files.length ? t('adminVisas.panel.uploaded') : t('adminVisas.panel.datesSaved'));
    },
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: async (docId: string) => (await api.delete<VisaPanelData>(`/admin/cases/${caseId}/visa/${docId}`)).data,
    onSuccess: async (data) => {
      await done(data);
      toast.success(t('adminVisas.panel.removed'));
    },
    onError: fail,
  });

  const files = q.data?.files ?? [];
  const max = q.data?.maxFiles ?? 5;
  const busy = save.isPending || remove.isPending;

  return (
    <section className="mt-3 rounded-lg border border-success-border bg-success-bg/40 p-3" aria-labelledby={`visa-scan-${caseId}`}>
      <h3 id={`visa-scan-${caseId}`} className="flex items-center gap-1.5 text-sm font-semibold text-ink">
        <Stamp className="size-4 text-success-fg" aria-hidden /> {t('adminVisas.panel.title')}
      </h3>
      <p className="mt-1 text-xs text-muted">{t('adminVisas.panel.hint')}</p>
      {q.isLoading ? (
        <Spinner className="mt-2 size-4 text-link" />
      ) : (
        <>
          <ul className="mt-2 space-y-1">
            {files.length === 0 && <li className="text-xs text-muted">{t('adminVisas.panel.noFiles')}</li>}
            {files.map((f) => (
              <li key={f.id} className="flex min-w-0 items-center gap-1.5 text-xs">
                <a href={fileUrl(f.id)} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1 text-link hover:underline">
                  <ExternalLink className="size-3.5 shrink-0" aria-hidden /> <span className="truncate">{f.originalName}</span>
                </a>
                <button
                  type="button"
                  className="ml-auto grid size-8 shrink-0 place-items-center rounded-md text-danger-fg hover:bg-danger-bg"
                  disabled={busy}
                  aria-label={`${t('adminVisas.panel.remove')}: ${f.originalName}`}
                  title={t('adminVisas.panel.remove')}
                  onClick={async () => {
                    if (await confirmDialog({ message: t('adminVisas.panel.removeConfirm') })) remove.mutate(f.id);
                  }}
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <label className="block text-xs">
              <span className="label mb-1 block">{t('adminVisas.panel.validFrom')}</span>
              <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} disabled={busy} />
            </label>
            <label className="block text-xs">
              <span className="label mb-1 block">{t('adminVisas.panel.validTo')}</span>
              <input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} disabled={busy} />
            </label>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => save.mutate([])}>
              {t('adminVisas.panel.saveDates')}
            </button>
            <button type="button" className="btn-primary btn-sm" disabled={busy || files.length >= max} onClick={() => input.current?.click()}>
              {save.isPending ? <Spinner className="size-3.5" /> : <Upload className="size-3.5" aria-hidden />} {t('adminVisas.panel.upload')}
            </button>
            <span className="text-[11px] text-muted">{t('adminVisas.panel.limit', { count: max })}</span>
            <input
              ref={input}
              type="file"
              multiple
              accept="application/pdf,image/*"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []).slice(0, Math.max(0, max - files.length));
                e.target.value = '';
                if (picked.length) save.mutate(picked);
              }}
            />
          </div>
        </>
      )}
    </section>
  );
};
