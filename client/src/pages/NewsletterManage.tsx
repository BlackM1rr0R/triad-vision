import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, MailX, TriangleAlert } from 'lucide-react';
import { api } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { pagesNewsletter } from '@/i18n/pagesNewsletter';
import { usePageTitle } from '@/lib/usePageTitle';
import { buttonClass } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { NewsletterSignup } from '@/components/newsletter/NewsletterSignup';

registerCopy(pagesNewsletter);

interface SubscriberView {
  subscribed: boolean;
  pending: boolean;
  email: string;
}

/**
 * /newsletter — without a token the sign-up form; with ?token=…&action=confirm|unsubscribe the links of the newsletter
 * e-mails (server lib/newsletter). Confirm runs at once (double opt-in); unsubscribe asks first (mail scanners open links).
 */
export default function NewsletterManage() {
  const { t } = useTranslation();
  usePageTitle(t('newsletter.page.title'));
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const action = params.get('action');
  const [sub, setSub] = useState<SubscriberView | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [done, setDone] = useState<'confirmed' | 'unsubscribed' | null>(null);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    const run = async () => {
      try {
        if (action === 'confirm') {
          const r = await api.post<{ subscriber: SubscriberView }>('/newsletter/confirm', { token });
          setSub(r.data.subscriber);
          if (r.data.subscriber.subscribed) setDone('confirmed');
        } else {
          const r = await api.get<{ subscriber: SubscriberView }>('/newsletter/status', { params: { token } });
          setSub(r.data.subscriber);
        }
      } catch {
        setInvalid(true);
      }
    };
    void run();
  }, [token, action]);

  const unsubscribe = async () => {
    setBusy(true);
    try {
      const r = await api.post<{ subscriber: SubscriberView }>('/newsletter/unsubscribe', { token });
      setSub(r.data.subscriber);
      setDone('unsubscribed');
    } catch {
      setInvalid(true);
    } finally {
      setBusy(false);
    }
  };

  if (!token) {
    return (
      <div className="section container-x max-w-xl">
        <NewsletterSignup />
      </div>
    );
  }

  return (
    <div className="section container-x max-w-xl">
      <div className="card space-y-4 p-6">
        <h1 className="type-page-title text-ink">{t('newsletter.page.title')}</h1>
        {invalid ? (
          <p className="flex items-start gap-2 text-sm text-danger-fg" role="alert">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('newsletter.page.invalid')}
          </p>
        ) : !sub ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <Spinner className="size-4" /> {t('newsletter.page.loading')}
          </p>
        ) : done === 'confirmed' ? (
          <p className="flex items-start gap-2 text-sm text-success-fg" role="status">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('newsletter.page.confirmed', { email: sub.email })}
          </p>
        ) : done === 'unsubscribed' ? (
          <p className="flex items-start gap-2 text-sm text-success-fg" role="status">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('newsletter.page.unsubscribed')}
          </p>
        ) : sub.subscribed ? (
          <div className="space-y-3">
            <p className="text-sm text-ink">{t('newsletter.page.unsubscribeText', { email: sub.email })}</p>
            <button type="button" className={buttonClass({ variant: 'outline' })} onClick={() => void unsubscribe()} disabled={busy}>
              {busy ? <Spinner className="size-4" /> : <MailX className="size-4" aria-hidden />} {t('newsletter.page.unsubscribeBtn')}
            </button>
          </div>
        ) : (
          <p className="text-sm text-muted">{t('newsletter.page.notSubscribed')}</p>
        )}
        <Link to="/jobs" className="inline-block text-sm font-semibold text-link hover:underline">
          {t('newsletter.page.back')}
        </Link>
      </div>
    </div>
  );
}
