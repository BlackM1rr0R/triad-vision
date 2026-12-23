import { useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api, errorCode } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Spinner } from '@/components/ui/Spinner';
import { registerCopy } from '@/i18n';
import { pagesQueueFamily } from '@/i18n/pagesQueueFamily';
import { usePageTitle } from '@/lib/usePageTitle';

registerCopy(pagesQueueFamily);

/**
 * Walk-in queue, visitor page (/visit, the QR at the office). The visitor types first name + phone (a signed-in
 * client only confirms) and gets a ticket for today; the page polls the position every 10 s. The ticket secret
 * lives only in this browser (localStorage); the server keeps its sha256.
 */
interface TicketView {
  number: number;
  status: 'WAITING' | 'CALLED' | 'DONE' | 'NO_SHOW' | 'EXPIRED' | 'LEFT';
  ahead: number;
  waitMinutes: number;
}
const KEY = 'tv-visit-ticket';
const OPEN = new Set(['WAITING', 'CALLED']);

const Shell = ({ children }: { children: React.ReactNode }) => (
  <section className="flex min-h-[100svh] items-center bg-canvas py-10">
    <div className="container-x">
      <div className="card mx-auto w-full max-w-md rounded-3xl p-6 sm:p-8">{children}</div>
    </div>
  </section>
);

const Visit = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  usePageTitle(t('visitPage.title'));
  const [token, setToken] = useState<string | null>(() => (typeof window === 'undefined' ? null : window.localStorage.getItem(KEY)));
  const [firstName, setFirstName] = useState('');
  const [phone, setPhone] = useState('');
  const [website, setWebsite] = useState(''); // honeypot (hidden)
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isClient = user?.role === 'CLIENT';

  const ticket = useQuery({
    queryKey: ['visit-ticket', token],
    enabled: !!token,
    refetchInterval: (q) => (q.state.data && !OPEN.has(q.state.data.status) ? false : 10_000),
    retry: false,
    queryFn: async () => (await api.get<TicketView>(`/visit/tickets/${token}`)).data,
  });

  useEffect(() => {
    if (ticket.isError && token) {
      window.localStorage.removeItem(KEY);
      setToken(null);
    }
  }, [ticket.isError, token]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<{ token: string }>('/visit/tickets', { firstName, phone, website });
      window.localStorage.setItem(KEY, res.data.token);
      setToken(res.data.token);
    } catch (err) {
      const code = errorCode(err) ?? '';
      const known = ['FIRST_NAME_REQUIRED', 'INVALID_PHONE', 'ALREADY_QUEUED', 'TOO_MANY_REQUESTS'];
      setError(t(known.includes(code) ? `visitPage.errors.${code}` : 'visitPage.errors.generic'));
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    if (!token) return;
    await api.post(`/visit/tickets/${token}/leave`).catch(() => undefined);
    void ticket.refetch();
  };

  const reset = () => {
    window.localStorage.removeItem(KEY);
    setToken(null);
  };

  if (token && ticket.isLoading) {
    return (
      <Shell>
        <div className="grid place-items-center py-10"><Spinner /></div>
      </Shell>
    );
  }

  if (token && ticket.data) {
    const d = ticket.data;
    const open = OPEN.has(d.status);
    return (
      <Shell>
        <div className="text-center" role="status" aria-live="polite">
          <p className="text-sm font-medium text-muted">{t('visitPage.yourNumber')}</p>
          <p className="mt-1 font-display text-8xl font-semibold tabular-nums text-ink">{d.number}</p>
          <p className="mt-4 text-lg font-semibold text-ink">{t(`visitPage.status.${d.status}`)}</p>
          {d.status === 'WAITING' && (
            <p className="mt-2 text-muted">
              {d.ahead > 0 ? `${t('visitPage.ahead', { count: d.ahead })} · ${t('visitPage.wait', { count: Math.max(1, d.waitMinutes) })}` : t('visitPage.aheadNone')}
            </p>
          )}
          {open && <p className="mt-4 text-xs text-muted">{t('visitPage.refreshing')}</p>}
        </div>
        <div className="mt-6 flex justify-center gap-3">
          {d.status === 'WAITING' && (
            <Button variant="secondary" onClick={leave}>
              {t('visitPage.leave')}
            </Button>
          )}
          {!open && <Button onClick={reset}>{t('visitPage.again')}</Button>}
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <h1 className="font-display text-2xl font-semibold text-ink">{t('visitPage.title')}</h1>
      <p className="mt-2 text-muted">{isClient && user ? t('visitPage.recognised', { name: user.firstName }) : t('visitPage.intro')}</p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
        {!isClient && (
          <Field label={t('visitPage.firstName')} required>
            <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={60} autoComplete="given-name" />
          </Field>
        )}
        {(!isClient || !user?.phone) && (
          <Field label={t('visitPage.phone')} hint={t('visitPage.phoneHint')} required>
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} inputMode="tel" autoComplete="tel" />
          </Field>
        )}
        {/* Honeypot: invisible to people, tempting to bots. */}
        <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>
            Website
            <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
          </label>
        </div>
        {error && (
          <p role="alert" className="text-sm text-danger-fg">
            {error}
          </p>
        )}
        <Button type="submit" block loading={busy}>
          {busy ? t('visitPage.working') : t('visitPage.submit')}
        </Button>
        <p className="text-xs text-muted">{t('visitPage.privacy')}</p>
      </form>
    </Shell>
  );
};

export default Visit;
