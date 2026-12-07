import { useEffect, useId, useRef, useState } from 'react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { registerCopy } from '@/i18n';
import { pagesDateField } from '@/i18n/pagesDateField';
import { isoToMask, maskFromInput, maskLength, outOfRange, parseMask, type DateMaskMode } from '@/lib/dateMask';

registerCopy(pagesDateField);

interface Props {
  /** "YYYY-MM-DD" (date), "HH:MM" (time) or "YYYY-MM-DDTHH:MM" (datetime); "" when empty or not yet complete. */
  value: string;
  onChange: (value: string) => void;
  mode?: DateMaskMode;
  /** "YYYY-MM-DD" bounds (the day part is compared). */
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  id?: string;
  'aria-label'?: string;
}

/**
 * Masked date / time input: type digits only, the dots, colon and next part follow by themselves
 * (DD.MM.YYYY, HH:MM, DD.MM.YYYY HH:MM). Numeric keypad on phones, validates real calendar dates and times,
 * keeps its own text while the entry is incomplete and reports the ISO value as soon as it is valid.
 */
export function DateField({ value, onChange, mode = 'date', min, max, required, disabled, className, id, 'aria-label': ariaLabel }: Props) {
  const { t } = useTranslation();
  const auto = useId();
  const inputId = id ?? auto;
  const [text, setText] = useState(() => isoToMask(value, mode));
  const [touched, setTouched] = useState(false);
  const last = useRef(value);

  // External changes (reset, loaded data) replace the text; our own emitted values do not.
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setText(isoToMask(value, mode));
    }
  }, [value, mode]);

  const parsed = parseMask(text, mode);
  const range = !!parsed.iso && mode !== 'time' && outOfRange(parsed.iso, min, max);
  const error = parsed.error === 'invalid' ? 'invalid' : range ? 'range' : touched && parsed.error === 'incomplete' ? 'incomplete' : touched && required && !text ? 'required' : null;

  const change = (raw: string) => {
    const grew = raw.length > text.length;
    const next = maskFromInput(raw, mode, grew);
    setText(next);
    const r = parseMask(next, mode);
    const out = r.iso && !(mode !== 'time' && outOfRange(r.iso, min, max)) ? r.iso : '';
    last.current = out;
    if (out !== value) onChange(out);
  };

  return (
    <div className={className}>
      <input
        id={inputId}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        className={clsx('input tabular-nums', error && 'border-danger')}
        placeholder={t(`dateField.ph.${mode}`)}
        maxLength={maskLength(mode)}
        value={text}
        disabled={disabled}
        required={required}
        aria-label={ariaLabel}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${inputId}-err` : undefined}
        onChange={(e) => change(e.target.value)}
        onBlur={() => setTouched(true)}
      />
      {error && (
        <p id={`${inputId}-err`} role="alert" className="mt-1 text-xs text-danger">
          {t(`dateField.err.${error}`)}
        </p>
      )}
    </div>
  );
}

export default DateField;
