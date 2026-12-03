import type { MouseEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { confirmDialog } from '@/components/ui/ConfirmHost';
import { toastError } from '@/components/admin/labels';
import type { BulkResponse, BulkSelection } from '@/components/staffPower/api';

/**
 * «Müraciəti sil» (SUPER_ADMIN only): soft delete on the server (DELETE /admin/cases/:id, POST /admin/bulk/cases/delete).
 * The case disappears from every list and from the client's cabinet; the client may apply again.
 */
export const useIsSuperAdmin = () => useAuth().user?.role === 'SUPER_ADMIN';

const refreshLists = (qc: ReturnType<typeof useQueryClient>) =>
  Promise.all([qc.invalidateQueries({ queryKey: ['admin-cases'] }), qc.invalidateQueries({ queryKey: ['admin-dashboard'] })]);

const actionBtn =
  'grid size-8 place-items-center rounded-md text-muted transition hover:bg-danger-bg hover:text-danger-fg focus-visible:bg-danger-bg focus-visible:text-danger-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50';

/** Row icon of the cases list (rendered for super admins only). */
export const DeleteCaseButton = ({ id, number, onDeleted }: { id: string; number: string; onDeleted?: () => void }) => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const del = useMutation({
    mutationFn: async () => (await api.delete<{ ok: boolean }>(`/admin/cases/${id}`)).data,
    onSuccess: async () => {
      toast.success(t('cl.del.done', { count: 1 }));
      onDeleted?.();
      await refreshLists(qc);
    },
    onError: (err) => toastError(err),
  });
  if (!useIsSuperAdmin()) return null;
  const onClick = async (e: MouseEvent) => {
    e.stopPropagation();
    if (!(await confirmDialog({ title: t('cl.del.title'), message: t('cl.del.message', { number }), confirmLabel: t('cl.del.confirm'), tone: 'danger' }))) return;
    del.mutate();
  };
  return (
    <button type="button" className={actionBtn} onClick={(e) => void onClick(e)} disabled={del.isPending} aria-label={`${t('cl.del.button')}: ${number}`} title={t('cl.del.button')}>
      <Trash2 className="size-4" aria-hidden />
    </button>
  );
};

/** Bulk bar button (super admins only): deletes the selection after a confirmation. */
export const BulkDeleteCases = ({ selection, count, onDone }: { selection: BulkSelection; count: number; onDone: () => void }) => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const del = useMutation({
    mutationFn: async () => (await api.post<BulkResponse>('/admin/bulk/cases/delete', { selection })).data,
    onSuccess: async (res) => {
      if (res.ok) toast.success(t('cl.del.done', { count: res.ok }));
      if (res.failed) toast.error(t('cl.del.failed', { count: res.failed }));
      onDone();
      await refreshLists(qc);
    },
    onError: (err) => toastError(err),
  });
  if (!useIsSuperAdmin() || count < 1) return null;
  const onClick = async () => {
    if (!(await confirmDialog({ title: count > 1 ? t('cl.del.titleMany', { count }) : t('cl.del.title'), message: t('cl.del.messageMany', { count }), confirmLabel: t('cl.del.confirm'), tone: 'danger' }))) return;
    del.mutate();
  };
  return (
    <button
      type="button"
      onClick={() => void onClick()}
      disabled={del.isPending}
      className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-danger-border bg-card px-2.5 text-xs font-semibold whitespace-nowrap text-danger-fg transition hover:bg-danger-bg disabled:opacity-50"
    >
      <Trash2 className="size-3.5" aria-hidden /> {t('cl.del.button')}
    </button>
  );
};
