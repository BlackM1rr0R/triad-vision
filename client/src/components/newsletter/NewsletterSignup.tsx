import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import clsx from 'clsx';
import { MailCheck, Newspaper } from 'lucide-react';
import { currentSiteLocale, registerCopy } from '@/i18n';
import { pagesNewsletter } from '@/i18n/pagesNewsletter';
import { api } from '@/lib/api';
import { leadVisitorId } from '@/lib/leadVisitor';
import { Button } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Switch';

registerCopy(pagesNewsletter);

/**
 * Public newsletter sign-up (server routes/newsletter.ts): double opt-in — only a confirmation e-mail until the link is
 * opened; honeypot field `website`; the answer never says whether the address was known.
 */
export const NewsletterSignup = ({ className }: { className?: string }) => {
  const { t } = useTranslation();
  const uid = useId();
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setState('sending');
    try {
      await api.post('/newsletter/subscribe', { email: email.trim(), consent: true, lng: currentSiteLocale(), website: website || undefined, visitorId: leadVisitorId() ?? undefined });
      setState('sent');
    } catch {
      setState('error');
    }
  };

  return (
    <section className={clsx('card p-5 sm:p-6', className)} aria-labelledby={`${uid}-title`}>
      <h2 id={`${uid}-title`} className="flex items-center gap-2 text-lg font-semibold text-ink">
        <Newspaper className="size-5 text-primary" aria-hidden /> {t('newsletter.form.title')}
      </h2>
      <p className="mt-1 text-sm text-muted">{t('newsletter.form.intro')}</p>
      {state === 'sent' ? (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-success-bg px-4 py-3 text-sm text-success-fg" role="status">
          <MailCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('newsletter.form.checkMail')}
        </p>
      ) : (
        <form className="mt-4 space-y-3" onSubmit={submit} noValidate>
          <div>
            <label htmlFor={`${uid}-email`} className="label">
              {t('newsletter.form.email')}
            </label>
            <input id={`${uid}-email`} className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={190} />
          </div>
          {/* honeypot: hidden from people and assistive tech, bots fill it */}
          <div className="hidden" aria-hidden>
            <label>
              Website <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </label>
          </div>
          <label className="flex items-start gap-2 text-xs leading-snug text-muted">
            <input type="checkbox" className="mt-0.5 size-4 shrink-0" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
            <span>
              {t('newsletter.form.consent')}{' '}
              <Link to="/privacy" className="font-semibold text-link hover:underline">
                {t('newsletter.form.privacy')}
              </Link>
            </span>
          </label>
          {state === 'error' && (
            <p className="text-sm text-danger-fg" role="alert">
              {t('newsletter.form.error')}
            </p>
          )}
          <Button type="submit" disabled={state === 'sending' || !consent || !email.includes('@')}>
            <Newspaper className="size-4" aria-hidden /> {t('newsletter.form.submit')}
          </Button>
        </form>
      )}
    </section>
  );
};

interface MineState {
  subscribed: boolean;
}

/** The cabinet checkbox (GET/PUT /api/newsletter/mine): the account address, no opt-in e-mail; consent is logged. */
export const NewsletterToggle = ({ className }: { className?: string }) => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['newsletter-mine'], queryFn: async () => (await api.get<MineState>('/newsletter/mine')).data });
  const set = useMutation({
    mutationFn: async (subscribed: boolean) => (await api.put<MineState>('/newsletter/mine', { subscribed, lng: currentSiteLocale() })).data,
    onSuccess: (d) => {
      qc.setQueryData(['newsletter-mine'], d);
      toast.success(t(d.subscribed ? 'newsletter.cabinet.on' : 'newsletter.cabinet.off'));
    },
    onError: () => toast.error(t('newsletter.form.error')),
  });
  return (
    <div className={clsx('flex items-start gap-3', className)}>
      <Switch
        checked={q.data?.subscribed === true}
        onChange={(v) => set.mutate(v)}
        disabled={q.isLoading || set.isPending}
        label={t('newsletter.cabinet.label')}
        hint={t('newsletter.cabinet.hint')}
        showLabel
      />
    </div>
  );
};
