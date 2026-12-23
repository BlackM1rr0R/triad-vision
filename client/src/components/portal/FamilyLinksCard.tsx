import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Copy, Link2, Trash2 } from 'lucide-react';
import { api, errorCode } from '@/lib/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { registerCopy } from '@/i18n';
import { pagesQueueFamily } from '@/i18n/pagesQueueFamily';

registerCopy(pagesQueueFamily);

/**
 * "Family tracking link" card of the case view: up to 3 revocable read-only links (/track/:token) per case. The
 * URL is shown once, right after creating it; the server keeps only its hash. The public page shows first name,
 * stage, progress bar and last update day only.
 */
interface Link {
  id: string;
  caseId: string;
  label: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  lastViewedAt: string | null;
  active: boolean;
}

export const FamilyLinksCard = ({ caseId }: { caseId: string }) => {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const [label, setLabel] = useState('');
  const [created, setCreated] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<Link | null>(null);
  const day = (iso: string) => new Date(iso).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' });
  const list = useQuery({ queryKey: ['family-links'], queryFn: async () => (await api.get<{ items: Link[] }>('/account/family-links')).data.items });
  const mine = (list.data ?? []).filter((l) => l.caseId === caseId);
  const activeCount = mine.filter((l) => l.active).length;

  const fail = (e: unknown) => {
    const code = errorCode(e) ?? '';
    toast.error(t(['LINK_LIMIT', 'IMPERSONATION_READ_ONLY'].includes(code) ? `familyLinks.errors.${code}` : 'familyLinks.errors.generic'));
  };
  const create = useMutation({
    mutationFn: async () => (await api.post<{ url: string }>('/account/family-links', { caseId, label })).data,
    onSuccess: (r) => {
      setCreated(r.url);
      setLabel('');
      void qc.invalidateQueries({ queryKey: ['family-links'] });
    },
    onError: fail,
  });
  const revoke = useMutation({
    mutationFn: async (id: string) => api.delete(`/account/family-links/${id}`),
    onSuccess: () => {
      setRevoking(null);
      void qc.invalidateQueries({ queryKey: ['family-links'] });
    },
    onError: fail,
  });
  const copy = async (url: string) => {
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    toast.success(t('familyLinks.copied'));
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (label.trim()) create.mutate();
  };

  return (
    <section className="card rounded-2xl p-5" aria-labelledby="family-links-title">
      <h2 id="family-links-title" className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
        <Link2 className="size-5 text-muted" aria-hidden />
        {t('familyLinks.title')}
      </h2>
      <p className="mt-1 text-sm text-muted">{t('familyLinks.intro')}</p>

      {created && (
        <div className="mt-4 rounded-xl border border-line bg-sunken p-3" role="status">
          <p className="text-sm font-semibold text-ink">{t('familyLinks.createdTitle')}</p>
          <p className="text-xs text-muted">{t('familyLinks.createdText')}</p>
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 break-all text-xs">{created}</code>
            <Button size="sm" variant="secondary" icon={Copy} onClick={() => void copy(created)}>
              {t('familyLinks.copy')}
            </Button>
          </div>
        </div>
      )}

      {activeCount < 3 && (
        <form onSubmit={onSubmit} className="mt-4 flex flex-wrap items-end gap-3">
          <Field label={t('familyLinks.label')} className="min-w-[12rem] flex-1">
            <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} placeholder={t('familyLinks.labelPh')} />
          </Field>
          <Button type="submit" loading={create.isPending} disabled={!label.trim()}>
            {t('familyLinks.create')}
          </Button>
        </form>
      )}

      {mine.length === 0 ? (
        <p className="mt-4 text-sm text-muted">{t('familyLinks.none')}</p>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {mine.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="truncate font-medium text-ink">{l.label}</p>
                <p className="text-xs text-muted">
                  {l.revokedAt ? t('familyLinks.revoked') : l.active ? t('familyLinks.expires', { date: day(l.expiresAt) }) : t('familyLinks.expired')}
                  {l.lastViewedAt ? ` · ${t('familyLinks.lastViewed', { date: day(l.lastViewedAt) })}` : ''}
                </p>
              </div>
              {l.active ? (
                <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setRevoking(l)}>
                  {t('familyLinks.revoke')}
                </Button>
              ) : (
                <Badge tone="neutral">{l.revokedAt ? t('familyLinks.revoked') : t('familyLinks.expired')}</Badge>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={!!revoking}
        onClose={() => setRevoking(null)}
        onConfirm={() => revoking && revoke.mutate(revoking.id)}
        loading={revoke.isPending}
        title={t('familyLinks.revoke')}
        message={t('familyLinks.revokeConfirm', { label: revoking?.label ?? '' })}
        confirmLabel={t('familyLinks.revoke')}
      />
    </section>
  );
};
