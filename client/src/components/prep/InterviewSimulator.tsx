import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { ArrowLeft, ArrowRight, CheckCircle2, Info, Lightbulb, Mic, RotateCcw, Square, Volume2 } from 'lucide-react';
import { useL10n } from '@/lib/l10n';
import { Modal } from '@/components/admin/Modal';
import { btnSecondary } from './ui';
import type { PrepQuestion } from './types';
import type { useGermanSpeech } from './useSpeech';
import { answerHints, recorderMime, simulatorOrder } from './simulator';

const MAX_RECORD_SECONDS = 120;

/** Voice answer kept in this browser only (MediaRecorder → object URL); never uploaded. */
const useRecorder = () => {
  const [state, setState] = useState<'idle' | 'recording' | 'denied' | 'unsupported'>(() =>
    typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia ? 'idle' : 'unsupported',
  );
  const [url, setUrl] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const release = useCallback(() => {
    window.clearInterval(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  const stop = useCallback(() => {
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop();
  }, []);

  const start = useCallback(async () => {
    if (state === 'unsupported') return;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = s;
      const mime = recorderMime((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = () => {
        release();
        setUrl((old) => {
          if (old) URL.revokeObjectURL(old);
          return URL.createObjectURL(new Blob(chunks, { type: r.mimeType || 'audio/webm' }));
        });
        setState('idle');
      };
      rec.current = r;
      r.start();
      setSeconds(0);
      setState('recording');
      timer.current = window.setInterval(() => setSeconds((n) => n + 1), 1000);
    } catch {
      release();
      setState('denied');
    }
  }, [state, release]);

  const clear = useCallback(() => {
    setUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return null;
    });
  }, []);

  useEffect(() => {
    if (state === 'recording' && seconds >= MAX_RECORD_SECONDS) stop();
  }, [state, seconds, stop]);
  useEffect(
    () => () => {
      if (rec.current && rec.current.state !== 'inactive') rec.current.stop();
      release();
    },
    [release],
  );
  return { state, url, seconds, start, stop, clear };
};

/**
 * Embassy interview simulator: one question at a time in interview order, read aloud in German (browser speech
 * synthesis, free; without a German voice the text is shown), answered by voice (recorded locally) or in writing,
 * then the model answer, the tip and local hints on the typed answer. "Next" marks the question as practised.
 */
export const InterviewSimulator = ({
  items,
  onClose,
  speech,
  onPractised,
}: {
  items: PrepQuestion[];
  onClose: () => void;
  speech: ReturnType<typeof useGermanSpeech>;
  onPractised: (id: string) => void;
}) => {
  const { t } = useTranslation();
  const { tr, locale } = useL10n();
  const order = useMemo(() => simulatorOrder(items), [items]);
  const [index, setIndex] = useState(0);
  const [text, setText] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [practised, setPractised] = useState<Set<string>>(new Set());
  const [finished, setFinished] = useState(false);
  const recorder = useRecorder();
  const { speak, stop: stopSpeech } = speech;
  const q = order[index] ?? null;

  // Each new question: read it aloud once, clear the answer.
  useEffect(() => {
    setText('');
    setRevealed(false);
    recorder.clear();
    if (q && speech.available) speak(`sim-${q.id}`, q.question.de);
    return () => stopSpeech();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on question change
  }, [q?.id]);

  const markAndGo = (dir: 1 | -1) => {
    if (q && (revealed || text.trim() || recorder.url)) {
      setPractised((p) => new Set(p).add(q.id));
      onPractised(q.id);
    }
    recorder.stop();
    if (dir === 1 && index >= order.length - 1) {
      setFinished(true);
      return;
    }
    setIndex((i) => Math.min(order.length - 1, Math.max(0, i + dir)));
  };

  const hints = q ? answerHints(text, q.category) : [];
  const answered = !!text.trim() || !!recorder.url;

  return (
    <Modal
      open
      onClose={onClose}
      title={t('isim.title')}
      description={t('isim.intro')}
      size="lg"
      footer={
        finished ? (
          <>
            <button type="button" className={btnSecondary} onClick={onClose}>
              {t('isim.finish')}
            </button>
            <button
              type="button"
              className="btn-primary btn-sm"
              onClick={() => {
                setIndex(0);
                setFinished(false);
              }}
            >
              <RotateCcw className="size-3.5" aria-hidden /> {t('isim.restart')}
            </button>
          </>
        ) : (
          <>
            <button type="button" className={btnSecondary} disabled={index === 0} onClick={() => markAndGo(-1)}>
              <ArrowLeft className="size-3.5" aria-hidden /> {t('isim.prev')}
            </button>
            {!revealed && (
              <button type="button" className={clsx(btnSecondary, 'border-primary text-link')} onClick={() => setRevealed(true)}>
                <Lightbulb className="size-3.5" aria-hidden /> {t('isim.showTips')}
              </button>
            )}
            <button type="button" className="btn-primary btn-sm" onClick={() => markAndGo(1)}>
              {index >= order.length - 1 ? t('isim.finish') : t('isim.next')} <ArrowRight className="size-3.5" aria-hidden />
            </button>
          </>
        )
      }
    >
      <p className="mb-4 flex gap-2 rounded-lg bg-sunken px-3 py-2 text-xs text-muted">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {t('isim.privacy')}
      </p>
      {finished ? (
        <p className="flex items-center gap-2 text-base font-semibold text-ink" role="status">
          <CheckCircle2 className="size-5 text-success" aria-hidden /> {t('isim.done', { done: practised.size, total: order.length })}
        </p>
      ) : (
        q && (
          <div key={q.id}>
            <p className="text-xs font-semibold text-muted">{t('isim.step', { n: index + 1, total: order.length })}</p>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sunken" aria-hidden>
              <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${((index + 1) / order.length) * 100}%` }} />
            </div>
            <p className="mt-5 text-lg font-bold text-ink sm:text-xl" lang="de">
              {q.question.de}
            </p>
            {locale !== 'de' && <p className="mt-1 text-sm text-muted">{tr(q.question)}</p>}
            <div className="mt-3">
              {speech.available ? (
                <button
                  type="button"
                  className={clsx(btnSecondary, speech.speaking === `sim-${q.id}` && 'border-primary text-link')}
                  aria-pressed={speech.speaking === `sim-${q.id}`}
                  onClick={() => (speech.speaking === `sim-${q.id}` ? stopSpeech() : speak(`sim-${q.id}`, q.question.de))}
                >
                  {speech.speaking === `sim-${q.id}` ? <Square className="size-3.5" aria-hidden /> : <Volume2 className="size-3.5" aria-hidden />} {t('isim.listen')}
                </button>
              ) : (
                <p className="text-xs text-muted">{t('isim.noVoice')}</p>
              )}
            </div>

            <div className="mt-5 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {recorder.state === 'recording' ? (
                  <button type="button" className="btn-primary btn-sm bg-danger hover:bg-danger" onClick={recorder.stop}>
                    <Square className="size-3.5" aria-hidden /> {t('isim.stopRecording')}
                  </button>
                ) : (
                  <button type="button" className={btnSecondary} disabled={recorder.state === 'unsupported'} onClick={() => void recorder.start()}>
                    <Mic className="size-3.5" aria-hidden /> {recorder.url ? t('isim.reRecord') : t('isim.record')}
                  </button>
                )}
                {recorder.state === 'recording' && (
                  <span className="text-xs font-semibold text-danger tabular-nums" role="timer">
                    {t('isim.recording', { s: recorder.seconds })}
                  </span>
                )}
              </div>
              {recorder.state === 'denied' && <p className="text-xs text-warning-fg">{t('isim.micDenied')}</p>}
              {recorder.state === 'unsupported' && <p className="text-xs text-muted">{t('isim.noRecorder')}</p>}
              {recorder.url && (
                <div>
                  <p className="mb-1 text-xs font-semibold text-muted">{t('isim.playback')}</p>
                  <audio controls src={recorder.url} className="w-full" />
                </div>
              )}
              <label className="block">
                <span className="label">{t('isim.typeAnswer')}</span>
                <textarea className="input min-h-24 resize-y text-sm" maxLength={2000} rows={3} placeholder={t('isim.typePlaceholder')} value={text} onChange={(e) => setText(e.target.value)} />
              </label>
            </div>

            {revealed && (
              <div className="mt-4 space-y-3">
                {(text.trim() || !answered) && (
                  <ul className="space-y-1" aria-live="polite">
                    {hints.map((h) => (
                      <li key={h} className={clsx('flex gap-2 text-sm', h === 'good' ? 'text-success-fg' : 'text-warning-fg')}>
                        {h === 'good' ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden /> : <Info className="mt-0.5 size-4 shrink-0" aria-hidden />} {t(`isim.hints.${h}`)}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="rounded-xl border border-line bg-sunken p-4">
                  <p className="mb-1 text-xs font-semibold text-muted">{t('isim.model')}</p>
                  <p className="text-[15px] leading-relaxed text-ink" lang="de">
                    {q.answerDe}
                  </p>
                  {tr(q.tips) && (
                    <p className="mt-3 flex gap-2 text-sm text-muted">
                      <Lightbulb className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <span>
                        <span className="font-semibold">{t('isim.tips')}:</span> {tr(q.tips)}
                      </span>
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        )
      )}
    </Modal>
  );
};
