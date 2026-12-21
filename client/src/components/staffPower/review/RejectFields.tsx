import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from 'i18next';
import clsx from 'clsx';
import { cleanMarks, type ReviewMark } from '@/components/review/marks';
import { NOTE_MAX, hasReason, toggleReason } from './rejectText';

/** Common rejection reasons (sp.review.reasons.<key>); the text goes to the client in the review note. */
export const REJECT_REASONS = ['unreadable', 'cutOff', 'wrongDocument', 'expired', 'nameMismatch', 'missingPages', 'translation', 'certified', 'colour'] as const;
export type RejectReason = (typeof REJECT_REASONS)[number];

/** Reasons suggested by the upload findings. */
export const suggestedReasons = (flags: string[], qualityLevel: string | null | undefined): RejectReason[] => {
  const out: RejectReason[] = [];
  if (qualityLevel === 'BAD') out.push('unreadable');
  if (flags.includes('NAME_MISMATCH')) out.push('nameMismatch');
  if (flags.includes('EXPIRED')) out.push('expired');
  if (flags.includes('WRONG_REQUIREMENT')) out.push('wrongDocument');
  return out;
};

/** A ready-made reason in the client's own language (their notifications and cabinet use it too). */
const reasonIn = (locale: string, r: RejectReason) => String(i18n.getFixedT(locale)(`sp.review.reasons.${r}`));

/** Text and marks of one rejection; starts again (with the suggested reasons) for every document that opens. */
export const useRejectDraft = (docId: string | undefined, open: boolean, locale: string, suggested: RejectReason[]) => {
  const [text, setText] = useState('');
  const [marks, setMarks] = useState<ReviewMark[]>([]);
  const [marking, setMarking] = useState(false);
  useEffect(() => {
    if (!open) return;
    setText(suggested.reduce((s, r) => toggleReason(s, reasonIn(locale, r)), ''));
    setMarks([]);
    setMarking(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, docId]);
  return {
    locale,
    text,
    setText,
    marks,
    setMarks,
    marking,
    setMarking,
    picked: (r: RejectReason) => hasReason(text, reasonIn(locale, r)),
    toggle: (r: RejectReason) => setText((s) => toggleReason(s, reasonIn(locale, r)).slice(0, NOTE_MAX)),
    /** What is sent; empty = nothing to send yet (the server refuses a rejection without a reason). */
    note: text.trim().slice(0, NOTE_MAX),
    cleanMarks: () => cleanMarks(marks),
  };
};
export type RejectDraft = ReturnType<typeof useRejectDraft>;

/** Reason buttons (keys 1–9) and the editable text the client gets. */
export const RejectFields = ({ draft, onCancel, onSubmit }: { draft: RejectDraft; onCancel?: () => void; onSubmit?: () => void }) => {
  const { t } = useTranslation();
  const lang = t(`sp.review.languages.${draft.locale}`, { defaultValue: draft.locale.toUpperCase() });
  return (
    <div className="space-y-3 text-sm">
      <div role="group" aria-label={t('sp.review.commonReasons')}>
        <p className="mb-1.5 text-xs font-semibold text-muted">{t('sp.review.commonReasons')}</p>
        <div className="flex flex-wrap gap-1.5">
          {REJECT_REASONS.map((r, i) => {
            const on = draft.picked(r);
            return (
              <button
                key={r}
                type="button"
                aria-pressed={on}
                onClick={() => draft.toggle(r)}
                data-autofocus={i === 0 ? true : undefined}
                className={clsx(
                  'inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-left text-xs font-medium pointer-coarse:min-h-11',
                  on ? 'border-danger-fg bg-danger-bg text-danger-fg' : 'border-line bg-card text-ink hover:border-line-strong',
                )}
              >
                <kbd className="text-[10px] font-semibold text-muted">{i + 1}</kbd> {t(`sp.review.reasons.${r}`)}
              </button>
            );
          })}
        </div>
      </div>
      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-muted">{t('sp.review.noteFor', { lang })}</span>
        <textarea
          className="input min-h-24"
          lang={draft.locale}
          value={draft.text}
          maxLength={NOTE_MAX}
          onChange={(e) => draft.setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && onCancel) {
              e.stopPropagation();
              onCancel();
            } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && onSubmit) {
              e.preventDefault();
              onSubmit();
            }
          }}
        />
        <span className="mt-1 block text-[11px] text-muted">{t('sp.review.noteHint')}</span>
      </label>
    </div>
  );
};
