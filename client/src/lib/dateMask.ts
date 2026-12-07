/**
 * Masked date / time entry (components/ui/DateField): digits typed into one text field are laid out as
 * DD.MM.YYYY, HH:MM or DD.MM.YYYY HH:MM, so day → month → year → hour → minute advance by themselves.
 * Values are ISO-like strings: "YYYY-MM-DD", "HH:MM" or "YYYY-MM-DDTHH:MM" (the datetime-local format).
 */

export type DateMaskMode = 'date' | 'time' | 'datetime';

interface Seg {
  len: number;
  /** A first digit above this cannot start a two-digit value, so it is padded ("4" → "04"). */
  padAbove?: number;
  sep: string; // written after the segment
}

const D: Seg = { len: 2, padAbove: 3, sep: '.' };
const M: Seg = { len: 2, padAbove: 1, sep: '.' };
const Y: Seg = { len: 4, sep: '' };
const H: Seg = { len: 2, padAbove: 2, sep: ':' };
const MI: Seg = { len: 2, padAbove: 5, sep: '' };

const SEGS: Record<DateMaskMode, Seg[]> = {
  date: [D, M, Y],
  time: [H, MI],
  datetime: [D, M, Y, { ...H }, MI],
};

/** Separator written after segment `i` ("12.05.2027 14:30": a space after the year of a datetime). */
const sepAfter = (mode: DateMaskMode, i: number) => (mode === 'datetime' && i === 2 ? ' ' : SEGS[mode][i].sep);

export const maskLength = (mode: DateMaskMode) => ({ date: 10, time: 5, datetime: 16 })[mode];

/**
 * Digits of `raw` laid out with separators. A separator follows a full segment only while typing forward
 * (`trailing`), so Backspace over "12." can remove the dot instead of putting it back.
 */
export const maskFromInput = (raw: string, mode: DateMaskMode, trailing = true): string => {
  const segs = SEGS[mode];
  const digits = raw.replace(/\D/g, '');
  let out = '';
  let pos = 0;
  for (let i = 0; i < segs.length && pos < digits.length; i++) {
    const seg = segs[i];
    let part = '';
    // A first digit that cannot start a valid two-digit value is padded: "4" → "04".
    if (seg.padAbove !== undefined && Number(digits[pos]) > seg.padAbove) {
      part = `0${digits[pos]}`;
      pos += 1;
    } else {
      part = digits.slice(pos, pos + seg.len);
      pos += part.length;
    }
    out += part;
    if (part.length === seg.len && (pos < digits.length || trailing) && i < segs.length - 1) out += sepAfter(mode, i);
  }
  return out;
};

const pad = (n: number, len = 2) => String(n).padStart(len, '0');
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();



/** Masked text → ISO value. Empty text is valid and gives iso "" (error null). */
export const parseMask = (text: string, mode: DateMaskMode, opts: { minYear?: number; maxYear?: number } = {}): { iso: string | null; error: 'incomplete' | 'invalid' | null } => {
  const t = text.trim();
  if (!t) return { iso: '', error: null };
  const re = { date: /^(\d{2})\.(\d{2})\.(\d{4})$/, time: /^(\d{2}):(\d{2})$/, datetime: /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})$/ }[mode];
  const m = re.exec(t);
  if (!m) return { iso: null, error: 'incomplete' };
  const n = m.slice(1).map(Number);
  let date = '';
  let time = '';
  if (mode !== 'time') {
    const [d, mo, y] = n;
    const minY = opts.minYear ?? 1900;
    const maxY = opts.maxYear ?? 2200;
    if (y < minY || y > maxY || mo < 1 || mo > 12 || d < 1 || d > daysIn(y, mo)) return { iso: null, error: 'invalid' };
    date = `${pad(y, 4)}-${pad(mo)}-${pad(d)}`;
  }
  if (mode !== 'date') {
    const [h, mi] = mode === 'time' ? n : n.slice(3);
    if (h > 23 || mi > 59) return { iso: null, error: 'invalid' };
    time = `${pad(h)}:${pad(mi)}`;
  }
  return { iso: mode === 'date' ? date : mode === 'time' ? time : `${date}T${time}`, error: null };
};

/** ISO value → masked text ("" for anything that does not fit the mode). */
export const isoToMask = (iso: string | null | undefined, mode: DateMaskMode): string => {
  if (!iso) return '';
  const re = { date: /^(\d{4})-(\d{2})-(\d{2})$/, time: /^(\d{2}):(\d{2})$/, datetime: /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/ }[mode];
  const m = re.exec(iso);
  if (!m) return '';
  if (mode === 'time') return `${m[1]}:${m[2]}`;
  const day = `${m[3]}.${m[2]}.${m[1]}`;
  return mode === 'date' ? day : `${day} ${m[4]}:${m[5]}`;
};

/** Date-only comparison helper for min / max ("YYYY-MM-DD" strings sort like dates). */
export const outOfRange = (iso: string, min?: string, max?: string) => {
  const day = iso.slice(0, 10);
  return (!!min && day < min) || (!!max && day > max);
};
