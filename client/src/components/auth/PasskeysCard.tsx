import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import clsx from 'clsx';
import { Fingerprint, KeyRound, Trash2 } from 'lucide-react';
import { api, errorCode } from '@/lib/api';
import { isStaffRole } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useL10n } from '@/lib/l10n';
import { registerCopy } from '@/i18n';
import { pagesPasskeys } from '@/i18n/pagesPasskeys';
import { Spinner } from '@/components/ui/Spinner';
import { buttonClass } from '@/components/ui/Button';
import { PasswordInput } from '@/components/ui/PasswordInput';

registerCopy(pagesPasskeys);

interface PasskeyItem {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  deviceType: string;
  backedUp: boolean;
}

/** Message of a passkey error code (falls back to the generic text). */
export const passkeyError = (t: (k: string) => string, err: unknown) => {
  // The browser dialog was closed / timed out: not an error worth a red toast text.
  if (err instanceof Error && (err.name === 'NotAllowedError' || err.name === 'AbortError')) return t('passkeys.cancelled');
  const code = errorCode(err);
  const key = `passkeys.errors.${code}`;
  const msg = t(key);
  return msg === key ? t('passkeys.errors.generic') : msg;
};

export const passkeysSupported = () => typeof window !== 'undefined' && typeof window.PublicKeyCredential === 'function';

/**
 * Passkeys of the signed-in account (server routes/passkeys.ts): list, add (password asked again, then the browser /
 * phone dialog), remove (password). Shown in the profile of every role; for staff a passkey sign-in counts as 2FA.
 */
export const PasskeysCard = ({ className }: { className?: string }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { date } = useL10n();
  const qc = useQueryClient();
  const k = (key: string, o?: Record<string, unknown>) => t(`passkeys.${key}`, o);
  const q = useQuery({ queryKey: ['passkeys'], queryFn: async () => (await api.get<{ items: PasskeyItem[] }>('/auth/passkeys')).data.items });
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const supported = passkeysSupported();

  const reset = () => {
    setAdding(false);
    setRemoving(null);
    setPassword('');
    setName('');
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { startRegistration } = await import('@simplewebauthn/browser');
      const { data } = await api.post<{ options: Parameters<typeof startRegistration>[0]['optionsJSON']; token: string }>('/auth/passkeys/register/options', { password });
      const response = await startRegistration({ optionsJSON: data.options });
      await api.post('/auth/passkeys/register/verify', { token: data.token, response, name: name.trim() || undefined });
      toast.success(k('added'));
      reset();
      void qc.invalidateQueries({ queryKey: ['passkeys'] });
    } catch (err) {
      toast.error(passkeyError(t, err));
    } finally {
      setBusy(false);
    }
  };

  const remove = useMutation({
    mutationFn: async (id: string) => api.delete(`/auth/passkeys/${id}`, { data: { password } }),
    onSuccess: () => {
      toast.success(k('removed'));
      reset();
      void qc.invalidateQueries({ queryKey: ['passkeys'] });
    },
    onError: (err) => toast.error(passkeyError(t, err)),
  });

  const items = q.data ?? [];

  return (
    <section className={clsx('card space-y-4 p-5', className)} aria-labelledby="passkeys-title">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300">
          <Fingerprint className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 id="passkeys-title" className="font-semibold text-ink">
            {k('title')}
          </h2>
          <p className="mt-1 text-sm text-muted">{k('intro')}</p>
          {user && isStaffRole(user.role) && <p className="mt-1 text-xs text-muted">{k('staffNote')}</p>}
        </div>
      </div>

      {!supported && <p className="text-sm text-warning-fg">{k('unsupported')}</p>}

      {q.isLoading ? (
        <Spinner className="size-5" />
      ) : items.length ? (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {items.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="flex min-w-0 items-center gap-2">
                <KeyRound className="size-4 shrink-0 text-muted" aria-hidden />
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{p.name}</p>
                  <p className="text-xs text-muted">
                    {k('created', { date: date(p.createdAt) })} · {p.lastUsedAt ? k('lastUsed', { date: date(p.lastUsedAt) }) : k('never')}
                    {p.backedUp ? ` · ${k('synced')}` : ''}
                  </p>
                </div>
              </div>
              {removing === p.id ? (
                <form
                  className="flex flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    remove.mutate(p.id);
                  }}
                >
                  <PasswordInput aria-label={k('password')} placeholder={k('password')} value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" className="input h-9 w-48" />
                  <button type="submit" className={buttonClass({ variant: 'danger', size: 'sm' })} disabled={remove.isPending || !password}>
                    {k('remove')}
                  </button>
                  <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} onClick={reset}>
                    {k('cancel')}
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  className={buttonClass({ variant: 'ghost', size: 'sm' })}
                  onClick={() => {
                    reset();
                    setRemoving(p.id);
                  }}
                  aria-label={`${k('remove')}: ${p.name}`}
                >
                  <Trash2 className="size-4" aria-hidden /> {k('remove')}
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">{k('empty')}</p>
      )}
      {removing && <p className="text-xs text-muted">{k('removeConfirm')}</p>}

      {adding ? (
        <form onSubmit={add} className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="passkey-name">
              {k('name')}
            </label>
            <input id="passkey-name" className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="passkey-password">
              {k('password')}
            </label>
            <PasswordInput id="passkey-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" className={buttonClass({ size: 'sm' })} disabled={busy || !password}>
              {busy ? <Spinner className="size-4" /> : <Fingerprint className="size-4" aria-hidden />} {k('continue')}
            </button>
            <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} onClick={reset}>
              {k('cancel')}
            </button>
          </div>
        </form>
      ) : (
        supported && (
          <button
            type="button"
            className={buttonClass({ variant: 'outline', size: 'sm' })}
            onClick={() => {
              reset();
              setAdding(true);
            }}
          >
            <Fingerprint className="size-4" aria-hidden /> {k('add')}
          </button>
        )
      )}
    </section>
  );
};

/**
 * "Passkey ilə daxil ol" on the login page: discoverable credential (no e-mail needed), then the same answer as the
 * password login. Hidden where the browser has no WebAuthn.
 */
export const PasskeyLoginButton = ({ onSignedIn }: { onSignedIn: (data: { user: unknown }) => void }) => {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  // Decided after mounting: the server-rendered page has no WebAuthn, the browser may (no hydration mismatch).
  const [supported, setSupported] = useState(false);
  useEffect(() => setSupported(passkeysSupported()), []);
  if (!supported) return null;
  const go = async () => {
    setBusy(true);
    try {
      const { startAuthentication } = await import('@simplewebauthn/browser');
      const { data } = await api.post<{ options: Parameters<typeof startAuthentication>[0]['optionsJSON']; token: string }>('/auth/passkeys/login/options');
      const response = await startAuthentication({ optionsJSON: data.options });
      const res = await api.post<{ user: unknown }>('/auth/passkeys/login/verify', { token: data.token, response });
      onSignedIn(res.data);
    } catch (err) {
      toast.error(passkeyError(t, err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-4 space-y-2">
      <div className="flex items-center gap-3 text-xs text-muted" aria-hidden>
        <span className="h-px flex-1 bg-line" />
        {t('passkeys.or')}
        <span className="h-px flex-1 bg-line" />
      </div>
      <button type="button" onClick={go} disabled={busy} className={buttonClass({ variant: 'outline', size: 'lg', block: true })}>
        {busy ? <Spinner className="size-4" /> : <Fingerprint className="size-4" aria-hidden />} {t('passkeys.login')}
      </button>
      <p className="text-center text-xs text-muted">{t('passkeys.loginHint')}</p>
    </div>
  );
};
