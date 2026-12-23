import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { Mic } from 'lucide-react';
import { registerCopy } from '@/i18n';
import { pagesVoiceSearch } from '@/i18n/pagesVoiceSearch';
import { useRecognition } from '@/components/games/useRecognition';
import { recognitionLang } from '@/lib/voiceSearch';

registerCopy(pagesVoiceSearch);

/**
 * Microphone button next to the job search field (Web Speech API; the browser, not us, handles the audio). Shown only
 * after mount, only when the browser supports speech recognition and never in automated browsers (navigator.webdriver),
 * so server render and visual baselines stay as they are.
 */
export function VoiceSearchButton({ onTranscript, className }: { onTranscript: (text: string) => void; className?: string }) {
  const { t, i18n } = useTranslation();
  const { supported, listening, interim, error, listen, stop } = useRecognition(recognitionLang(i18n.resolvedLanguage));
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || !supported || (typeof navigator !== 'undefined' && navigator.webdriver)) return null;

  const toggle = async () => {
    if (listening) return stop();
    const text = (await listen()).trim();
    if (text) onTranscript(text);
  };
  const status = listening ? t('voiceSearch.listening') : error ? t(`voiceSearch.errors.${error}`) : '';

  return (
    <>
      <button
        type="button"
        onClick={() => void toggle()}
        aria-pressed={listening}
        aria-label={listening ? t('voiceSearch.stop') : t('voiceSearch.start')}
        title={listening ? t('voiceSearch.stop') : t('voiceSearch.start')}
        className={clsx(
          'inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-sunken hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus',
          listening && 'bg-primary/10 text-primary motion-safe:animate-pulse',
          className,
        )}
      >
        <Mic className="size-5" aria-hidden />
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {status}
        {listening && interim ? ` ${interim}` : ''}
      </span>
    </>
  );
}
