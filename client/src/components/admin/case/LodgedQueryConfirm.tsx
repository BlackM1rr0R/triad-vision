import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { CaseDetail } from '@/lib/types';
import { ConfirmDialog } from '../ConfirmDialog';
import { useCaseAction } from './shared';

/**
 * `/admin/cases/:id?confirm=lodged` (staff notification after the embassy appointment time): one-click
 * "Sənədlər səfirliyə təqdim edildi?" → MARK_LODGED. Only on an APPOINTMENT_SCHEDULED case; the query
 * param is removed once read. Server errors (four-eyes check etc.) are shown by useCaseAction as usual.
 */
export const LodgedQueryConfirm = ({ c }: { c: CaseDetail }) => {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const mutation = useCaseAction(c.id);
  const wanted = params.get('confirm') === 'lodged';

  useEffect(() => {
    if (!wanted) return;
    if (c.status === 'APPOINTMENT_SCHEDULED') setOpen(true);
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        next.delete('confirm');
        return next;
      },
      { replace: true },
    );
  }, [wanted]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <ConfirmDialog
      open={open && c.status === 'APPOINTMENT_SCHEDULED'}
      onClose={() => setOpen(false)}
      onConfirm={() => mutation.mutate({ action: 'MARK_LODGED' }, { onSuccess: () => setOpen(false) })}
      title={t('admin.case.action.lodgedQueryTitle')}
      message={t('admin.case.action.lodgedMsg')}
      confirmLabel={t('admin.case.action.label.MARK_LODGED')}
      tone="primary"
      loading={mutation.isPending}
    />
  );
};

export default LodgedQueryConfirm;
