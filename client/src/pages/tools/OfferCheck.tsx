import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { CheckCircle2, Phone, ShieldAlert, ShieldCheck, Share2, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { PageHero } from '@/components/layout/PageHero';
import { buttonClass } from '@/components/ui/Button';
import { registerLazyCopy } from '@/i18n';
import pagesOfferCheck from '@/i18n/pagesOfferCheck?lazy-copy';
import { usePageTitle } from '@/lib/usePageTitle';
import { trackToolUse } from '@/lib/toolAnalytics';
import { useBrand } from '@/lib/brand';
import { checkOffer, type OfferResult, type RiskLevel } from '@/lib/offerCheck/rules';

registerLazyCopy(pagesOfferCheck); // only the copy of the language in use, awaited before the page renders (vite/lazyCopy.ts)

const BAR: Record<RiskLevel, string> = { low: 'bg-success-fg', medium: 'bg-warning-fg', high: 'bg-danger-fg' };
const BOX: Record<RiskLevel, string> = { low: 'bg-success-bg text-success-fg', medium: 'bg-sunken text-ink', high: 'bg-danger-bg text-danger-fg' };
const LEVEL_ICON = { low: ShieldCheck, medium: TriangleAlert, high: ShieldAlert } as const;

/** /offer-check: "Bu iş təklifi saxtadır?". The pasted text is analysed in the browser only and never sent anywhere. */
export default function OfferCheckPage() {
  const { t } = useTranslation();
  const brand = useBrand();
  usePageTitle(t('offerCheck.heroTitle'));
  const [text, setText] = useState('');
  const [result, setResult] = useState<OfferResult | null>(null);

  const run = () => {
    const r = checkOffer(text);
    setResult(r);
    if (!r.empty) trackToolUse('offer-check');
  };
  const clear = () => {
    setText('');
    setResult(null);
  };

  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
  const share = async () => {
    const msg = t('offerCheck.shareText');
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: t('offerCheck.heroTitle'), text: msg, url: shareUrl });
        return;
      }
      await navigator.clipboard.writeText(`${msg} ${shareUrl}`);
      toast.success(t('offerCheck.copied'));
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') return; // the person closed the share sheet
      toast.message(shareUrl);
    }
  };

  const level = result && !result.empty ? result.level : null;
  const LevelIcon = level ? LEVEL_ICON[level] : null;

  return (
    <>
      <PageHero title={t('offerCheck.heroTitle')} subtitle={t('offerCheck.heroSubtitle')} crumb={{ to: '/tools', label: t('siteNav.tools') }} />
      <section className="section">
        <div className="container-x max-w-3xl">
          <label htmlFor="offer-text" className="block text-sm font-semibold text-ink">
            {t('offerCheck.label')}
          </label>
          <textarea
            id="offer-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={8}
            maxLength={8000}
            placeholder={t('offerCheck.placeholder')}
            aria-describedby="offer-privacy"
            className="mt-2 w-full rounded-2xl border border-line bg-card p-4 text-base text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
          <p id="offer-privacy" className="mt-2 flex items-center gap-2 text-sm text-muted">
            <ShieldCheck className="size-4 shrink-0" aria-hidden /> {t('offerCheck.privacy')}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={buttonClass({ size: 'lg' })} onClick={run} disabled={!text.trim()}>
              {t('offerCheck.check')}
            </button>
            <button type="button" className={buttonClass({ variant: 'ghost', size: 'lg' })} onClick={clear} disabled={!text && !result}>
              {t('offerCheck.clear')}
            </button>
          </div>

          <div role="status" aria-live="polite" className="mt-8">
            {!result && <p className="rounded-2xl bg-sunken p-5 text-muted">{t('offerCheck.emptyHint')}</p>}
            {result?.empty && <p className="rounded-2xl bg-sunken p-5 text-ink">{t('offerCheck.tooShort')}</p>}
            {result && !result.empty && level && LevelIcon && (
              <div>
                <h2 className="font-display text-2xl font-semibold">{t('offerCheck.resultTitle')}</h2>
                <div className={clsx('mt-3 rounded-2xl p-5', BOX[level])}>
                  <p className="flex items-center gap-2 text-lg font-semibold">
                    <LevelIcon className="size-6" aria-hidden /> {t('offerCheck.riskLabel')}: {t(`offerCheck.levels.${level}`)}
                  </p>
                  <div
                    className="mt-3 h-3 overflow-hidden rounded-full bg-card/70"
                    role="meter"
                    aria-label={t('offerCheck.riskLabel')}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={result.score}
                    aria-valuetext={t(`offerCheck.levels.${level}`)}
                  >
                    <div className={clsx('h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500', BAR[level])} style={{ width: `${Math.max(result.score, 6)}%` }} />
                  </div>
                  <p className="mt-3">{t(`offerCheck.levelText.${level}`)}</p>
                </div>

                <h3 className="mt-6 text-lg font-semibold">{t('offerCheck.flagsTitle')}</h3>
                {result.flags.length === 0 ? (
                  <p className="mt-2 text-muted">{t('offerCheck.noFlags')}</p>
                ) : (
                  <ul className="mt-2 grid gap-3">
                    {result.flags.map((f) => (
                      <li key={f.id} className="card rounded-2xl p-4">
                        <p className="flex flex-wrap items-center gap-2 font-semibold">
                          <TriangleAlert className={clsx('size-5 shrink-0', f.severity === 'high' ? 'text-danger-fg' : 'text-warning-fg')} aria-hidden />
                          {t(`offerCheck.flags.${f.id}.title`)}
                          <span className="rounded-full bg-sunken px-2 py-0.5 text-xs font-medium text-muted">{t(`offerCheck.severity.${f.severity}`)}</span>
                        </p>
                        <p className="mt-1 text-muted">{t(`offerCheck.flags.${f.id}.text`)}</p>
                      </li>
                    ))}
                  </ul>
                )}

                {result.positives.length > 0 && (
                  <>
                    <h3 className="mt-6 text-lg font-semibold">{t('offerCheck.positivesTitle')}</h3>
                    <ul className="mt-2 grid gap-2">
                      {result.positives.map((p) => (
                        <li key={p} className="flex items-start gap-2 text-success-fg">
                          <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden /> <span className="text-ink">{t(`offerCheck.positives.${p}`)}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </div>

          <h2 className="mt-10 font-display text-xl font-semibold">{t('offerCheck.tipsTitle')}</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-ink">
            {(t('offerCheck.tips', { returnObjects: true }) as string[]).map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>

          <div className="mt-8 rounded-2xl bg-sunken p-5">
            <p className="text-ink">{t('offerCheck.askText')}</p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Link to="/contact" className={buttonClass({ size: 'lg' })}>
                {t('offerCheck.ask')}
              </Link>
              <a href={`tel:${brand.phone.replace(/[^+\d]/g, '')}`} className={buttonClass({ variant: 'outline', size: 'lg' })}>
                <Phone className="size-4" aria-hidden /> {t('offerCheck.call')}: {brand.phone}
              </a>
              <button type="button" className={buttonClass({ variant: 'ghost', size: 'lg' })} onClick={() => void share()}>
                <Share2 className="size-4" aria-hidden /> {t('offerCheck.share')}
              </button>
            </div>
          </div>

          <p className="mt-8 text-xs text-muted">{t('offerCheck.note')}</p>
        </div>
      </section>
    </>
  );
}
