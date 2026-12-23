import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { CheckCircle2, Lightbulb, RotateCcw, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHero } from '@/components/layout/PageHero';
import { buttonClass } from '@/components/ui/Button';
import { registerLazyCopy } from '@/i18n';
import pagesFirstWeek from '@/i18n/pagesFirstWeek?lazy-copy';
import { usePageTitle } from '@/lib/usePageTitle';
import { trackToolUse } from '@/lib/toolAnalytics';
import { SCENES, choose, initialState, next, progressPct, retry, score, verdict, type StoryState } from '@/lib/firstWeek/engine';

registerLazyCopy(pagesFirstWeek); // only the copy of the language in use, awaited before the page renders (vite/lazyCopy.ts)

/** /first-week: "Almaniyada ilk həftə", a branching story in 7 scenes (client only, nothing is stored or sent). */
export default function FirstWeekPage() {
  const { t } = useTranslation();
  usePageTitle(t('firstWeek.heroTitle'));
  const [started, setStarted] = useState(false);
  const [state, setState] = useState<StoryState>(initialState);
  const [tried, setTried] = useState<string[]>([]); // wrong choices of the current scene stay greyed out
  const headingRef = useRef<HTMLHeadingElement>(null);
  const scene = SCENES[state.scene];
  const total = SCENES.length;

  // Move focus to the heading whenever the scene or the screen changes (keyboard and screen-reader users).
  useEffect(() => {
    if (started) headingRef.current?.focus();
  }, [started, state.scene, state.phase]);

  const pick = (id: string) => {
    if (!started) return;
    if (state.scene === 0 && state.phase === 'choosing' && tried.length === 0) trackToolUse('first-week');
    if (scene?.choices.find((c) => c.id === id)?.correct === false) setTried((x) => [...x, id]);
    setState((s) => choose(s, id));
  };
  const goNext = () => {
    setTried([]);
    setState((s) => next(s));
  };
  const restart = () => {
    setTried([]);
    setState(initialState());
  };

  const points = score(state);
  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
  const share = async () => {
    const text = t('firstWeek.shareText', { score: points, total });
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: t('firstWeek.heroTitle'), text, url: shareUrl });
        return;
      }
      await navigator.clipboard.writeText(`${text} ${shareUrl}`);
      toast.success(t('firstWeek.copied'));
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') return; // the person closed the share sheet
      toast.message(shareUrl);
    }
  };

  return (
    <>
      <PageHero title={t('firstWeek.heroTitle')} subtitle={t('firstWeek.heroSubtitle')} crumb={{ to: '/tools', label: t('siteNav.tools') }} />
      <section className="section">
        <div className="container-x max-w-3xl">
          {!started && (
            <button type="button" className={buttonClass({ size: 'lg' })} onClick={() => setStarted(true)}>
              {t('firstWeek.start')}
            </button>
          )}

          {started && state.phase !== 'end' && scene && (
            <div>
              <p className="text-sm font-semibold text-muted" aria-live="polite">
                {t('firstWeek.sceneOf', { n: state.scene + 1, total })}
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPct(state)}>
                <div className="h-full rounded-full bg-primary motion-safe:transition-[width] motion-safe:duration-500" style={{ width: `${progressPct(state)}%` }} />
              </div>

              <div className={clsx('mt-5 flex items-center gap-4 rounded-3xl bg-gradient-to-br p-5 text-white shadow-sm', scene.gradient)}>
                <span className="text-5xl leading-none sm:text-6xl" aria-hidden>
                  {scene.emoji}
                </span>
                <div>
                  <h2 ref={headingRef} tabIndex={-1} className="font-display text-2xl font-semibold outline-none sm:text-3xl">
                    {t(`firstWeek.scenes.${scene.id}.title`)}
                  </h2>
                </div>
              </div>
              <p className="mt-4 text-lg text-ink">{t(`firstWeek.scenes.${scene.id}.text`)}</p>

              <fieldset className="mt-5 min-w-0" disabled={state.phase === 'right'}>
                <legend className="mb-2 text-sm font-semibold text-muted">{t('firstWeek.pickOne')}</legend>
                <div className="grid gap-3">
                  {scene.choices.map((c) => {
                    const wasWrong = tried.includes(c.id);
                    const shown = state.picked === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => pick(c.id)}
                        disabled={wasWrong && state.phase === 'choosing'}
                        aria-pressed={shown}
                        className={clsx(
                          'card rounded-2xl p-4 text-left text-base font-medium motion-safe:transition-colors',
                          state.phase === 'choosing' && !wasWrong && 'card-interactive',
                          wasWrong && 'opacity-60',
                          shown && state.phase === 'right' && 'ring-2 ring-success-fg',
                          shown && state.phase === 'wrong' && 'ring-2 ring-warning-fg',
                        )}
                      >
                        {t(`firstWeek.scenes.${scene.id}.choices.${c.id}.label`)}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {(state.phase === 'wrong' || state.phase === 'right') && state.picked && (
                <div role="status" aria-live="polite" className={clsx('mt-5 rounded-2xl p-5', state.phase === 'right' ? 'bg-success-bg text-success-fg' : 'bg-sunken text-ink')}>
                  <p className="flex items-center gap-2 font-semibold">
                    {state.phase === 'right' ? <CheckCircle2 className="size-5" aria-hidden /> : <Lightbulb className="size-5" aria-hidden />}
                    {state.phase === 'right' ? t('firstWeek.rightTitle') : t('firstWeek.wrongTitle')}
                  </p>
                  <p className="mt-1">{t(`firstWeek.scenes.${scene.id}.choices.${state.picked}.feedback`)}</p>
                  <div className="mt-4">
                    {state.phase === 'wrong' ? (
                      <button type="button" className={buttonClass()} onClick={() => setState((s) => retry(s))} autoFocus>
                        {t('firstWeek.tryAgain')}
                      </button>
                    ) : (
                      <button type="button" className={buttonClass()} onClick={goNext} autoFocus>
                        {state.scene + 1 >= total ? t('firstWeek.finish') : t('firstWeek.next')}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {started && state.phase === 'end' && (
            <div aria-live="polite">
              <p className="text-6xl" aria-hidden>
                🎉
              </p>
              <h2 ref={headingRef} tabIndex={-1} className="mt-2 font-display text-2xl font-semibold outline-none sm:text-3xl">
                {t('firstWeek.endTitle')}
              </h2>
              <p className="mt-2 text-xl font-semibold text-primary">{t('firstWeek.score', { score: points, total })}</p>
              <p className="mt-2 text-muted">{t(`firstWeek.verdicts.${verdict(points, total)}`)}</p>
              <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <Link to="/jobs" className={buttonClass({ size: 'lg' })}>
                  {t('firstWeek.ctaJobs')}
                </Link>
                <Link to="/job-match" className={buttonClass({ variant: 'outline', size: 'lg' })}>
                  {t('firstWeek.ctaMatch')}
                </Link>
                <button type="button" className={buttonClass({ variant: 'ghost', size: 'lg' })} onClick={() => void share()}>
                  <Share2 className="size-4" aria-hidden /> {t('firstWeek.share')}
                </button>
                <button type="button" className={buttonClass({ variant: 'ghost', size: 'lg' })} onClick={restart}>
                  <RotateCcw className="size-4" aria-hidden /> {t('firstWeek.restart')}
                </button>
              </div>
            </div>
          )}

          {started && <p className="mt-8 text-xs text-muted">{t('firstWeek.note')}</p>}
        </div>
      </section>
    </>
  );
}
