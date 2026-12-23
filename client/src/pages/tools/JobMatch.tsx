import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { ArrowLeft, CheckCircle2, RotateCcw } from 'lucide-react';
import { PageHero } from '@/components/layout/PageHero';
import { buttonClass } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { JobCard } from '@/components/jobs/JobCard';
import type { PublicVacancy } from '@/components/jobs/types';
import { api } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { pagesJobMatch } from '@/i18n/pagesJobMatch';
import { usePageTitle } from '@/lib/usePageTitle';
import { trackToolUse } from '@/lib/toolAnalytics';
import { QUESTIONS, ctaLinks, type QuizAnswers, type QuestionKey } from '@/lib/jobMatch/quiz';

registerCopy(pagesJobMatch);

interface Result {
  items: { score: number; reasons: string[]; vacancy: PublicVacancy }[];
  total: number;
}

/** /job-match — six single-choice questions → open vacancies that fit (server: POST /api/job-match, nothing is stored). */
export default function JobMatchPage() {
  const { t } = useTranslation();
  usePageTitle(t('jobMatch.heroTitle'));
  const [step, setStep] = useState(-1); // -1 = intro
  const [answers, setAnswers] = useState<Partial<QuizAnswers>>({});
  const [done, setDone] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Cities with open vacancies (the job board's facets) for the "where" question.
  const cities = useQuery({
    queryKey: ['job-match', 'cities'],
    queryFn: async () => (await api.get<{ facets: { cities: { value: string }[] } }>('/vacancies', { params: { pageSize: 1 } })).data.facets.cities.map((c) => c.value).slice(0, 12),
    staleTime: 5 * 60 * 1000,
  });

  const match = useMutation({
    mutationFn: async (a: QuizAnswers) => (await api.post<Result>('/job-match', a)).data,
    onSuccess: () => trackToolUse('job-match'),
  });

  const focusHeading = () => window.setTimeout(() => headingRef.current?.focus(), 0);
  const choose = (key: QuestionKey, value: string) => {
    const next = { ...answers, [key]: value } as Partial<QuizAnswers>;
    setAnswers(next);
    if (step < QUESTIONS.length - 1) {
      setStep(step + 1);
      focusHeading();
    } else {
      setDone(true);
      match.mutate(next as QuizAnswers);
      focusHeading();
    }
  };
  const restart = () => {
    setAnswers({});
    setStep(-1);
    setDone(false);
    match.reset();
  };

  const q = step >= 0 ? QUESTIONS[step] : null;
  const options = q ? (q === 'region' ? ['any', ...(cities.data ?? [])] : Object.keys(t(`jobMatch.q.${q}.options`, { returnObjects: true }) as Record<string, string>)) : [];

  return (
    <>
      <PageHero title={t('jobMatch.heroTitle')} subtitle={t('jobMatch.heroSubtitle')} crumb={{ to: '/tools', label: t('siteNav.tools') }} />
      <section className="section">
        <div className="container-x max-w-3xl">
          {step === -1 && !done && (
            <button type="button" className={buttonClass({ size: 'lg' })} onClick={() => { setStep(0); focusHeading(); }}>
              {t('jobMatch.start')}
            </button>
          )}

          {q && !done && (
            <div>
              <p className="text-sm font-semibold text-muted" aria-live="polite">
                {t('jobMatch.progress', { n: step + 1, total: QUESTIONS.length })}
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken" aria-hidden>
                <div className="h-full rounded-full bg-primary" style={{ width: `${((step + 1) / QUESTIONS.length) * 100}%` }} />
              </div>
              <h2 ref={headingRef} tabIndex={-1} className="mt-5 font-display text-2xl font-semibold outline-none sm:text-3xl">
                {t(`jobMatch.q.${q}.title`)}
              </h2>
              <div className="mt-5 grid gap-3 sm:grid-cols-2" role="group" aria-label={t(`jobMatch.q.${q}.title`)}>
                {options.map((o) => (
                  <button
                    key={o}
                    type="button"
                    onClick={() => choose(q, o)}
                    className={clsx('card card-interactive rounded-2xl p-4 text-left text-base font-medium', answers[q] === o && 'ring-2 ring-primary')}
                    aria-pressed={answers[q] === o}
                  >
                    {q === 'region' && o !== 'any' ? o : t(`jobMatch.q.${q}.options.${o}`)}
                  </button>
                ))}
              </div>
              {q === 'region' && cities.isLoading && <Spinner className="mt-4 size-5" />}
              {step > 0 && (
                <button type="button" className={buttonClass({ variant: 'ghost', className: 'mt-5' })} onClick={() => { setStep(step - 1); focusHeading(); }}>
                  <ArrowLeft className="size-4" aria-hidden /> {t('jobMatch.back')}
                </button>
              )}
            </div>
          )}

          {done && (
            <div aria-live="polite">
              <h2 ref={headingRef} tabIndex={-1} className="font-display text-2xl font-semibold outline-none sm:text-3xl">
                {t('jobMatch.result.title')}
              </h2>
              {match.isPending && (
                <p className="mt-4 flex items-center gap-2 text-muted">
                  <Spinner className="size-4" /> {t('jobMatch.loading')}
                </p>
              )}
              {match.isError && <p className="mt-4 text-danger-fg">{t('jobMatch.error')}</p>}
              {match.data && (
                <>
                  <p className="mt-2 text-sm text-muted">{t('jobMatch.result.explain')}</p>
                  {match.data.items.length ? (
                    <ul className="mt-5 grid gap-5 sm:grid-cols-2">
                      {match.data.items.map((r) => (
                        <li key={r.vacancy.id} className="flex flex-col gap-2">
                          <JobCard v={r.vacancy} />
                          <p className="px-1 text-sm font-semibold text-primary">{t('jobMatch.result.match', { pct: r.score })}</p>
                          <ul className="space-y-1 px-1 text-sm text-muted">
                            {r.reasons.filter((x) => x !== 'START_OK').map((x) => (
                              <li key={x} className="flex gap-2">
                                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-fg" aria-hidden /> {t(`jobMatch.result.reasons.${x}`)}
                              </li>
                            ))}
                          </ul>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="mt-5 rounded-2xl bg-sunken p-5">
                      <h3 className="font-semibold">{t('jobMatch.result.noneTitle')}</h3>
                      <p className="mt-1 text-muted">{t('jobMatch.result.noneText')}</p>
                    </div>
                  )}
                  <p className="mt-5 text-xs text-muted">{t('jobMatch.result.note')}</p>
                  <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                    <Link to={ctaLinks(answers as QuizAnswers).register} className={buttonClass({ size: 'lg' })}>
                      {t('jobMatch.result.ctaRegister')}
                    </Link>
                    <Link to={ctaLinks(answers as QuizAnswers).plan} className={buttonClass({ variant: 'outline', size: 'lg' })}>
                      {t('jobMatch.result.ctaPlan')}
                    </Link>
                    <Link to="/jobs" className={buttonClass({ variant: 'ghost', size: 'lg' })}>
                      {t('jobMatch.result.allJobs')}
                    </Link>
                    <button type="button" className={buttonClass({ variant: 'ghost', size: 'lg' })} onClick={restart}>
                      <RotateCcw className="size-4" aria-hidden /> {t('jobMatch.restart')}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
