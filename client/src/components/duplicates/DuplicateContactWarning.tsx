import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { AlertTriangle } from 'lucide-react';
import { api } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { pagesDuplicates } from '@/i18n/pagesDuplicates';
import { useAuth } from '@/lib/auth';
import { hasMinRole } from '@/lib/types';

registerCopy(pagesDuplicates);

interface MatchResponse {
  total: number;
  items: { id: string; name: string; by: ('EMAIL' | 'PHONE')[] }[];
}

const useDebounced = <T,>(value: T, ms: number) => {
  const [v, setV] = useState(value);
  useEffect(() => {
    const h = setTimeout(() => setV(value), ms);
    return () => clearTimeout(h);
  }, [value, ms]);
  return v;
};

/**
 * Staff-only warning in the forms where staff create or look at a client (inquiry → client, client 360°): another
 * client account has the same e-mail or phone (GET /admin/clients/match, the duplicate-scan normalisation). Links to
 * the client and, for ADMIN+, to Admin → Dublikatlar. Renders nothing when there is no match.
 */
export const DuplicateContactWarning = ({ email, phone, excludeUserId, className }: { email?: string | null; phone?: string | null; excludeUserId?: string; className?: string }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const admin = hasMinRole(user?.role, 'ADMIN');
  const e = useDebounced((email ?? '').trim(), 400);
  const p = useDebounced((phone ?? '').trim(), 400);
  const enabled = hasMinRole(user?.role, 'STAFF') && (/\S+@\S+\.\S+/.test(e) || p.replace(/\D/g, '').length >= 8);
  const { data } = useQuery({
    queryKey: ['admin-duplicates', 'contact-match', e, p, excludeUserId ?? ''],
    queryFn: async () => (await api.get<MatchResponse>('/admin/clients/match', { params: { email: e || undefined, phone: p || undefined, exclude: excludeUserId || undefined } })).data,
    enabled,
    staleTime: 60_000,
    retry: false,
  });
  if (!enabled || !data?.total) return null;
  return (
    <div role="status" className={clsx('flex items-start gap-2 rounded-lg border border-warning-border bg-warning-bg px-3 py-2 text-xs text-warning-fg', className)}>
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 space-y-1">
        <p className="font-semibold">{t('duplicates.contact.title', { count: data.total })}</p>
        {data.items.length > 0 && (
          <ul className="space-y-0.5">
            {data.items.map((m) => (
              <li key={m.id}>
                <Link to={`/admin/clients/${encodeURIComponent(m.id)}`} className="font-semibold underline">
                  {m.name}
                </Link>{' '}
                · {m.by.map((b) => t(`duplicates.rules.${b}`)).join(', ')}
              </li>
            ))}
          </ul>
        )}
        {admin && (
          <Link to={excludeUserId ? `/admin/duplicates?user=${encodeURIComponent(excludeUserId)}` : '/admin/duplicates'} className="inline-block font-semibold underline">
            {t('duplicates.contact.open')}
          </Link>
        )}
      </div>
    </div>
  );
};
