import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, CheckCircle2, Flame, GraduationCap, Lock, RotateCcw, Square, Undo2, Volume2, XCircle } from 'lucide-react';
import { useL10n } from '@/lib/l10n';
import { usePageTitle } from '@/lib/usePageTitle';
import { registerCopy } from '@/i18n';
import { pagesGermanCourse } from '@/i18n/pagesGermanCourse';
import { useLearningProgress } from '@/lib/learningProgress';
import { useGermanSpeech } from '@/components/prep/useSpeech';
import { Spinner } from '@/components/ui/Spinner';
import { GERMAN_UNITS, type CourseLang, type Lesson, type Unit } from '@/lib/germanCourse/units';
import { courseProgress, gradeQuiz, lessonItemId, quizItemId, streak as calcStreak, unitProgress, unitUnlocked } from '@/lib/germanCourse/progress';

registerCopy(pagesGermanCourse);

type View = { kind: 'overview' } | { kind: 'unit'; id: string } | { kind: 'quiz'; id: string };

const ProgressBar = ({ pct, label }: { pct: number; label: string }) => (
  <div className="h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
    <div className="h-full rounded-full bg-highlight transition-[width] duration-300" style={{ width: `${pct}%` }} />
  </div>
);

export default function GermanCourse() {
  const { t } = useTranslation();
  usePageTitle(t('gcourse.title'));
  const lp = useLearningProgress('german');
  const { items, isLoading, readOnly } = lp;
  const [view, setView] = useState<View>({ kind: 'overview' });

  const doneIds = useMemo(() => {
    const s = new Set<string>();
    items.forEach((v, k) => {
      if (v.completedAt) s.add(k);
    });
    return s;
  }, [items]);
  const activity = useMemo(() => {
    const out: string[] = [];
    items.forEach((v) => {
      if (v.completedAt) out.push(v.completedAt);
      else if (v.updatedAt) out.push(v.updatedAt);
    });
    return out;
  }, [items]);

  const save = async (fn: () => unknown) => {
    try {
      await fn();
    } catch {
      toast.error(t('gcourse.saveError'));
    }
  };

  const unit = view.kind === 'overview' ? undefined : GERMAN_UNITS.find((u) => u.id === view.id);
  const unitIndex = unit ? GERMAN_UNITS.indexOf(unit) : -1;
  const open = unit && unitUnlocked(GERMAN_UNITS, unitIndex, doneIds);

  return (
    <div className="space-y-6 lg:space-y-8">
      {readOnly && <p className="rounded-xl bg-sunken px-4 py-3 text-sm text-muted">{t('gcourse.readOnly')}</p>}
      {isLoading ? (
        <div className="grid place-items-center py-16" role="status" aria-label={t('gcourse.loading')}>
          <Spinner className="size-6 text-primary" />
        </div>
      ) : !unit || !open ? (
        <Overview doneIds={doneIds} activity={activity} onOpen={(id) => setView({ kind: 'unit', id })} notFound={view.kind !== 'overview'} />
      ) : view.kind === 'unit' ? (
        <UnitView unit={unit} doneIds={doneIds} readOnly={readOnly} onBack={() => setView({ kind: 'overview' })} onQuiz={() => setView({ kind: 'quiz', id: unit.id })} onComplete={(lessonId) => save(() => lp.complete(lessonItemId(unit.id, lessonId), {}))} onUndo={(lessonId) => save(() => lp.undo(lessonItemId(unit.id, lessonId)))} />
      ) : (
        <QuizView
          unit={unit}
          passedBefore={doneIds.has(quizItemId(unit.id))}
          hasNext={unitIndex < GERMAN_UNITS.length - 1}
          readOnly={readOnly}
          onBack={() => setView({ kind: 'unit', id: unit.id })}
          onPassed={(score, max) => save(() => lp.complete(quizItemId(unit.id), { score, max }))}
        />
      )}
    </div>
  );
}

// ─── Overview ───────────────────────────────────────────────────────────

const Overview = ({ doneIds, activity, onOpen, notFound }: { doneIds: ReadonlySet<string>; activity: string[]; onOpen: (id: string) => void; notFound: boolean }) => {
  const { t } = useTranslation();
  const { tr } = useL10n();
  const total = courseProgress(GERMAN_UNITS, doneIds);
  const days = calcStreak(activity, new Date());
  return (
    <>
      <section className="relative overflow-hidden rounded-3xl border border-line bg-card p-6 text-ink shadow-[var(--tv-shadow-card)] sm:p-8" aria-labelledby="gcourse-title">
        <span className="type-overline inline-flex items-center gap-2 text-muted">
          <GraduationCap className="size-4" aria-hidden />
          Deutsch
        </span>
        <h1 id="gcourse-title" className="type-page-title mt-2">
          {t('gcourse.title')}
        </h1>
        <p className="mt-1 max-w-[65ch] text-muted">{t('gcourse.subtitle')}</p>
        {notFound && <p className="mt-3 text-sm text-warning-fg">{t('gcourse.notFound')}</p>}
        <div className="mt-6 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <div>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="font-semibold">{t('gcourse.overall')}</span>
              <span className="text-muted">{t('gcourse.overallValue', { done: total.done, total: total.total })}</span>
            </div>
            <ProgressBar pct={total.pct} label={t('gcourse.overall')} />
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-sunken px-4 py-3">
            <Flame className={clsx('size-6', days > 0 ? 'text-warning-fg' : 'text-muted')} aria-hidden />
            <div>
              <p className="text-[11px] font-semibold text-muted uppercase">{t('gcourse.streak')}</p>
              <p className="font-display text-lg font-semibold">{days > 0 ? t('gcourse.streakValue', { count: days }) : t('gcourse.streakNone')}</p>
            </div>
          </div>
        </div>
      </section>

      {(['A1', 'A2'] as const).map((level) => (
        <section key={level} aria-labelledby={`gcourse-${level}`}>
          <h2 id={`gcourse-${level}`} className="text-xl font-semibold text-ink">
            {t(level === 'A1' ? 'gcourse.levelA1' : 'gcourse.levelA2')}
          </h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
            {GERMAN_UNITS.map((u, i) => {
              if (u.level !== level) return null;
              const p = unitProgress(u, doneIds);
              const unlocked = unitUnlocked(GERMAN_UNITS, i, doneIds);
              const title = tr(u.title);
              return (
                <li key={u.id} className={clsx('card flex flex-col p-5', !unlocked && 'opacity-80')}>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-semibold break-words text-ink">
                      {i + 1}. {title}
                    </h3>
                    {!unlocked ? <Lock className="size-4 shrink-0 text-muted" aria-label={t('gcourse.locked')} /> : p.pct === 100 ? <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden /> : null}
                  </div>
                  <div className="mt-3">
                    <ProgressBar pct={p.pct} label={title} />
                    <p className="mt-1 text-xs text-muted">{t('gcourse.unitProgress', { done: p.done, total: p.total })}</p>
                  </div>
                  {unlocked ? (
                    <button type="button" className="btn-primary mt-4 min-h-11" onClick={() => onOpen(u.id)} aria-label={`${t('gcourse.open')}: ${title}`}>
                      {t('gcourse.open')}
                      <ArrowRight className="size-4" aria-hidden />
                    </button>
                  ) : (
                    <p className="mt-4 text-sm text-muted">{t('gcourse.locked')}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
};

// ─── Unit ───────────────────────────────────────────────────────────────

const UnitView = ({ unit, doneIds, readOnly, onBack, onQuiz, onComplete, onUndo }: { unit: Unit; doneIds: ReadonlySet<string>; readOnly: boolean; onBack: () => void; onQuiz: () => void; onComplete: (lessonId: string) => void; onUndo: (lessonId: string) => void }) => {
  const { t } = useTranslation();
  const { tr } = useL10n();
  const speech = useGermanSpeech();
  const quizDone = doneIds.has(quizItemId(unit.id));
  return (
    <>
      <div>
        <button type="button" className="btn-secondary min-h-11" onClick={onBack}>
          <ArrowLeft className="size-4" aria-hidden />
          {t('gcourse.back')}
        </button>
        <h1 className="type-page-title mt-4">{tr(unit.title)}</h1>
        <p className="mt-1 text-sm text-muted">{unit.level}</p>
      </div>

      {unit.lessons.map((lesson) => (
        <LessonCard key={lesson.id} lesson={lesson} done={doneIds.has(lessonItemId(unit.id, lesson.id))} readOnly={readOnly} speech={speech} idPrefix={`${unit.id}-${lesson.id}`} onComplete={() => onComplete(lesson.id)} onUndo={() => onUndo(lesson.id)} />
      ))}

      <section className="card p-5 sm:p-6" aria-labelledby={`quiz-${unit.id}`}>
        <h2 id={`quiz-${unit.id}`} className="flex items-center gap-2 text-base font-semibold text-ink">
          {t('gcourse.quiz')}
          {quizDone && <CheckCircle2 className="size-5 text-success" aria-label={t('gcourse.quizDone')} />}
        </h2>
        <p className="mt-1 text-sm text-muted">{t('gcourse.quizText')}</p>
        <button type="button" className="btn-primary mt-4 min-h-11" onClick={onQuiz}>
          {quizDone ? t('gcourse.quizRetry') : t('gcourse.quizStart')}
          <ArrowRight className="size-4" aria-hidden />
        </button>
      </section>
    </>
  );
};

const LessonCard = ({ lesson, done, readOnly, speech, idPrefix, onComplete, onUndo }: { lesson: Lesson; done: boolean; readOnly: boolean; speech: ReturnType<typeof useGermanSpeech>; idPrefix: string; onComplete: () => void; onUndo: () => void }) => {
  const { t } = useTranslation();
  const { tr, locale } = useL10n();
  const lang: CourseLang = (['az', 'de', 'en', 'ru'] as const).includes(locale as CourseLang) ? (locale as CourseLang) : 'az';
  return (
    <section className="card p-5 sm:p-6" aria-labelledby={`${idPrefix}-h`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${idPrefix}-h`} className="text-base font-semibold text-ink">
          {tr(lesson.title)}
        </h2>
        <span className="badge bg-sunken text-muted">{t('gcourse.items', { count: lesson.items.length })}</span>
      </div>
      <ul className="mt-4 divide-y divide-line">
        {lesson.items.map((item, i) => {
          const id = `${idPrefix}-${i}`;
          const active = speech.speaking === id;
          const meaning = item[lang] || item.az;
          return (
            <li key={id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold break-words text-ink" lang="de">
                  {item.de}
                </p>
                <p className="text-sm break-words text-muted">{meaning}</p>
              </div>
              {speech.available && (
                <button
                  type="button"
                  onClick={() => (active ? speech.stop() : speech.speak(id, item.de))}
                  aria-pressed={active}
                  aria-label={t('gcourse.speakItem', { text: item.de })}
                  className={clsx('inline-flex size-11 shrink-0 items-center justify-center rounded-xl border transition-colors', active ? 'border-primary bg-primary text-primary-contrast' : 'border-line bg-card text-ink/80 hover:border-primary')}
                >
                  {active ? <Square className="size-4" aria-hidden /> : <Volume2 className="size-4" aria-hidden />}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {done ? (
          <>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-success-bg px-4 py-2.5 text-sm font-semibold text-success-fg">
              <CheckCircle2 className="size-4" aria-hidden /> {t('gcourse.lessonDone')}
            </span>
            <button type="button" className="btn-secondary min-h-11" disabled={readOnly} onClick={onUndo}>
              <Undo2 className="size-4" aria-hidden />
              {t('gcourse.undo')}
            </button>
          </>
        ) : (
          <button type="button" className="btn-primary min-h-11" disabled={readOnly} onClick={onComplete}>
            <CheckCircle2 className="size-4" aria-hidden />
            {t('gcourse.finishLesson')}
          </button>
        )}
      </div>
    </section>
  );
};

// ─── Quiz ───────────────────────────────────────────────────────────────

const QuizView = ({ unit, passedBefore, hasNext, readOnly, onBack, onPassed }: { unit: Unit; passedBefore: boolean; hasNext: boolean; readOnly: boolean; onBack: () => void; onPassed: (score: number, max: number) => void }) => {
  const { t } = useTranslation();
  const { tr, locale } = useL10n();
  const lang: CourseLang = (['az', 'de', 'en', 'ru'] as const).includes(locale as CourseLang) ? (locale as CourseLang) : 'az';
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [finished, setFinished] = useState(false);
  const q = unit.quiz[index];
  const result = useMemo(() => gradeQuiz(unit.quiz, answers), [unit.quiz, answers]);

  const retry = () => {
    setAnswers({});
    setIndex(0);
    setFinished(false);
  };
  const finish = () => {
    setFinished(true);
    if (result.passed && !readOnly && !passedBefore) onPassed(result.score, result.max);
  };

  return (
    <>
      <div>
        <button type="button" className="btn-secondary min-h-11" onClick={onBack}>
          <ArrowLeft className="size-4" aria-hidden />
          {tr(unit.title)}
        </button>
        <h1 className="type-page-title mt-4">{t('gcourse.quiz')}</h1>
      </div>

      {!finished && q ? (
        <section className="card p-5 sm:p-6" aria-labelledby="gcourse-q">
          <p className="text-sm font-semibold text-muted">{t('gcourse.question', { n: index + 1, total: unit.quiz.length })}</p>
          <ProgressBar pct={Math.round(((index + 1) / unit.quiz.length) * 100)} label={t('gcourse.question', { n: index + 1, total: unit.quiz.length })} />
          <h2 id="gcourse-q" className="mt-5 text-lg font-bold break-words text-ink sm:text-xl">
            {q.prompt[lang] || q.prompt.az}
          </h2>
          <div role="radiogroup" aria-label={t('gcourse.chooseAnswer')} className="mt-4 grid gap-3 sm:grid-cols-2">
            {q.options[lang].map((opt, i) => {
              const selected = answers[q.id] === i;
              return (
                <button
                  key={i}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setAnswers((a) => ({ ...a, [q.id]: i }))}
                  className={clsx('min-h-11 rounded-xl border px-4 py-3 text-left text-sm font-medium break-words transition-colors', selected ? 'border-primary bg-primary text-primary-contrast' : 'border-line bg-card text-ink hover:border-primary')}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <button type="button" className="btn-secondary min-h-11" disabled={index === 0} onClick={() => setIndex((n) => Math.max(0, n - 1))} aria-label={t('gcourse.previous')}>
              <ArrowLeft className="size-4" aria-hidden />
            </button>
            {index < unit.quiz.length - 1 ? (
              <button type="button" className="btn-primary min-h-11" disabled={answers[q.id] === undefined} onClick={() => setIndex((n) => n + 1)}>
                {t('gcourse.next')}
                <ArrowRight className="size-4" aria-hidden />
              </button>
            ) : (
              <button type="button" className="btn-primary min-h-11" disabled={answers[q.id] === undefined} onClick={finish}>
                {t('gcourse.finish')}
              </button>
            )}
          </div>
        </section>
      ) : (
        <section className="card p-5 sm:p-6" aria-live="polite">
          <div className="flex items-center gap-3">
            {result.passed ? <CheckCircle2 className="size-8 text-success" aria-hidden /> : <XCircle className="size-8 text-danger" aria-hidden />}
            <div>
              <p className="text-lg font-semibold text-ink">{result.passed ? t('gcourse.resultPass') : t('gcourse.resultFail')}</p>
              <p className="text-sm text-muted">{t('gcourse.score', { score: result.score, max: result.max })}</p>
            </div>
          </div>
          {result.passed && hasNext && <p className="mt-3 text-sm font-semibold text-success-fg">{t('gcourse.nextUnit')}</p>}
          {result.wrong.length > 0 && (
            <ol className="mt-5 space-y-2">
              {unit.quiz
                .filter((x) => result.wrong.includes(x.id))
                .map((x) => (
                  <li key={x.id} className="rounded-xl border border-danger-border bg-danger-bg p-3 text-sm">
                    <p className="font-medium break-words text-ink">{x.prompt[lang] || x.prompt.az}</p>
                    <p className="mt-1 text-xs text-muted">
                      {t('gcourse.correctWas')}: <span className="font-semibold text-success-fg">{x.options[lang][x.correct]}</span>
                    </p>
                  </li>
                ))}
            </ol>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" className="btn-primary min-h-11" onClick={retry}>
              <RotateCcw className="size-4" aria-hidden />
              {t('gcourse.quizRetry')}
            </button>
            <button type="button" className="btn-secondary min-h-11" onClick={onBack}>
              {tr(unit.title)}
            </button>
          </div>
        </section>
      )}
    </>
  );
};
