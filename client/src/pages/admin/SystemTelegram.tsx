import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ClipboardPaste, ExternalLink, RefreshCw, Send, Smartphone, Unplug } from 'lucide-react';
import { api } from '@/lib/api';
import { usePageTitle } from '@/lib/usePageTitle';
import { registerCopy } from '@/i18n';
import { pagesAdminTelegram } from '@/i18n/pagesAdminTelegram';
import { ErrorBlock, LoadingBlock, PageHead } from '@/components/admin/ui';
import { fmtDate, toastError } from '@/components/admin/labels';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { confirmDialog } from '@/components/ui/confirmStore';

registerCopy(pagesAdminTelegram);

interface View {
  connected: boolean;
  source: 'env' | 'db' | null;
  username: string | null;
  tokenHint: string | null;
  connectedAt: string | null;
  unreachable?: boolean;
  webhook: { registered: boolean; pending: number; lastError: string | null; lastErrorAt: string | null } | null;
}

const KEY = ['admin-telegram'];

const Step = ({ n, icon: Icon, title, children }: { n: number; icon: typeof Send; title: string; children: React.ReactNode }) => (
  <li className="flex gap-4">
    <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand text-white" aria-hidden>
      <Icon className="size-6" />
    </span>
    <div className="min-w-0 flex-1">
      <h3 className="font-semibold text-ink">
        {n}. {title}
      </h3>
      {children}
    </div>
  </li>
);

/** System → Telegram (SUPER_ADMIN): paste the BotFather token; the server does the rest (server routes/admin/telegram.ts). */
export default function SystemTelegram() {
  const { t } = useTranslation();
  usePageTitle(t('tgAdmin.title'));
  const qc = useQueryClient();
  const [token, setToken] = useState('');
  const q = useQuery({ queryKey: KEY, queryFn: async () => (await api.get<View>('/admin/telegram')).data });
  const apply = (v: View) => qc.setQueryData(KEY, v);
  const connect = useMutation({
    mutationFn: async () => (await api.put<View>('/admin/telegram', { token: token.trim() })).data,
    onSuccess: (v) => {
      apply(v);
      setToken('');
      toast.success(t('tgAdmin.saved'));
    },
    onError: (e) => toastError(e),
  });
  const check = useMutation({
    mutationFn: async () => (await api.post<View>('/admin/telegram/check')).data,
    onSuccess: apply,
    onError: (e) => toastError(e),
  });
  const remove = useMutation({
    mutationFn: async () => (await api.delete<View>('/admin/telegram')).data,
    onSuccess: (v) => {
      apply(v);
      toast.success(t('tgAdmin.removed'));
    },
    onError: (e) => toastError(e),
  });

  if (q.isError) return <ErrorBlock error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <LoadingBlock />;
  const v = q.data;
  const w = v.webhook;

  return (
    <div className="stack-page">
      <PageHead title={t('tgAdmin.title')} subtitle={t('tgAdmin.intro')} />
      {v.connected ? (
        <Card title={t('tgAdmin.statusTitle')} icon={Send}>
          <div className="grid gap-3">
            <p className="flex flex-wrap items-center gap-2">
              <Badge tone="success" dot>
                {t('tgAdmin.connected', { name: v.username ?? '' })}
              </Badge>
              {v.connectedAt && <span className="text-sm text-muted">{t('tgAdmin.since', { date: fmtDate(v.connectedAt) })}</span>}
            </p>
            {v.tokenHint && <p className="text-sm text-muted">{t('tgAdmin.tokenHint', { hint: v.tokenHint })}</p>}
            {v.unreachable || !w ? (
              <p className="text-sm text-warning-fg">{t('tgAdmin.unreachable')}</p>
            ) : (
              <>
                <p className="text-sm">{w.registered ? t('tgAdmin.webhookOk') : t('tgAdmin.webhookMissing')}</p>
                {w.pending > 0 && <p className="text-sm text-muted">{t('tgAdmin.pending', { count: w.pending })}</p>}
                {w.lastError && <p className="text-sm text-danger-fg">{t('tgAdmin.lastError', { message: w.lastError })}</p>}
              </>
            )}
            {v.source === 'env' ? (
              <p className="text-sm text-muted">{t('tgAdmin.envLocked')}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" icon={RefreshCw} loading={check.isPending} onClick={() => check.mutate()}>
                  {t('tgAdmin.check')}
                </Button>
                <Button
                  variant="danger"
                  icon={Unplug}
                  loading={remove.isPending}
                  onClick={async () => {
                    if (await confirmDialog({ message: t('tgAdmin.disconnectConfirm') })) remove.mutate();
                  }}
                >
                  {t('tgAdmin.disconnect')}
                </Button>
              </div>
            )}
          </div>
        </Card>
      ) : (
        <Card title={t('tgAdmin.title')} icon={Send}>
          <ol className="grid gap-6">
            <Step n={1} icon={Smartphone} title={t('tgAdmin.step1Title')}>
              <p className="mt-1 text-sm text-muted">{t('tgAdmin.step1Text')}</p>
              <a className="btn-secondary mt-3 inline-flex" href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-4" aria-hidden /> {t('tgAdmin.openBotFather')}
              </a>
            </Step>
            <Step n={2} icon={ClipboardPaste} title={t('tgAdmin.step2Title')}>
              <p className="mt-1 text-sm text-muted">{t('tgAdmin.step2Text')}</p>
              <form
                className="mt-3 grid max-w-md gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (token.trim()) connect.mutate();
                }}
              >
                <Field label={t('tgAdmin.tokenLabel')}>
                  <PasswordInput value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" spellCheck={false} maxLength={200} />
                </Field>
                <div>
                  <Button type="submit" icon={Send} loading={connect.isPending} disabled={!token.trim()}>
                    {t('tgAdmin.connect')}
                  </Button>
                </div>
              </form>
            </Step>
          </ol>
        </Card>
      )}
    </div>
  );
}
