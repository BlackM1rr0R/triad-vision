import { useCallback, useEffect, useRef, useState } from 'react';
import { getImpersonation } from './api';

/**
 * In-progress form values kept in this browser (localStorage), per user and form, so a client who leaves the
 * "start an application" / onboarding forms finds their input again. Never stored: passwords, passport / ID
 * numbers, card or bank data (SENSITIVE_KEY, plus the form's own `omit` list). Drafts expire after DRAFT_TTL_DAYS,
 * are removed on a successful submit (`clear()`) and on logout (clearAllDrafts, lib/auth.tsx). While staff view the
 * cabinet as the client nothing is written. The case form's server autosave (pages/account/CaseForm.tsx) is separate.
 */

export const DRAFT_PREFIX = 'tv_draft:';
export const DRAFT_TTL_DAYS = 14;
const DAY = 24 * 60 * 60 * 1000;
const SAVE_DELAY_MS = 400;

/** Field names that are never kept, whatever the form says. */
export const SENSITIVE_KEY = /pass(word|wort)?|parol|şifrə|sifre|passport|pasport|reisepass|national.?id|id.?(number|no|card)|personal.?(no|number)|fin(code)?$|card|cvv|cvc|iban|bic|account.?(no|number)|pin$|secret|token|otp|code$/i;

export type DraftValues = Record<string, unknown>;

export const draftKey = (userId: string | null | undefined, form: string) => `${DRAFT_PREFIX}${userId || 'anon'}:${form}`;

/** Only plain, non-sensitive values (strings, numbers, booleans, string arrays) survive. */
export const stripSensitive = (values: DraftValues, omit: readonly string[] = []): DraftValues => {
  const out: DraftValues = {};
  for (const [k, v] of Object.entries(values)) {
    if (omit.includes(k) || SENSITIVE_KEY.test(k)) continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v === null) out[k] = v;
    else if (Array.isArray(v) && v.every((x) => typeof x === 'string')) out[k] = v;
  }
  return out;
};

/** Nothing worth restoring: every value empty, false, null or an empty list. */
export const isEmptyDraft = (values: DraftValues) =>
  Object.values(values).every((v) => v === '' || v === null || v === undefined || v === false || (Array.isArray(v) && v.length === 0) || (typeof v === 'string' && !v.trim()));

/** Parses a stored draft; null when broken or older than the TTL. */
export const parseDraft = (raw: string | null, now = Date.now()): DraftValues | null => {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as { at?: unknown; v?: unknown };
    if (typeof d.at !== 'number' || !d.v || typeof d.v !== 'object' || Array.isArray(d.v)) return null;
    if (now - d.at > DRAFT_TTL_DAYS * DAY) return null;
    return d.v as DraftValues;
  } catch {
    return null;
  }
};

const storage = () => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null; // blocked storage
  }
};

export const readDraft = (key: string): DraftValues | null => {
  const s = storage();
  if (!s) return null;
  const v = parseDraft(s.getItem(key));
  if (!v) s.removeItem(key);
  return v;
};

export const removeDraft = (key: string) => {
  try {
    storage()?.removeItem(key);
  } catch {
    /* ignore */
  }
};

/** Logout: every draft of this browser goes (a shared computer must not show the next user anything). */
export const clearAllDrafts = () => {
  const s = storage();
  if (!s) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k?.startsWith(DRAFT_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => s.removeItem(k));
  } catch {
    /* ignore */
  }
};

/**
 * Keeps `values` of one form as a draft and restores it once:
 *
 *   const draft = useFormDraft('start-case', { userId: user?.id, ready: !authLoading, values: { visaType },
 *     onRestore: (v) => setVisaType(String(v.visaType ?? '')), onDiscard: () => setVisaType('') });
 *   <DraftRestoredNote draft={draft} />   … on success: draft.clear()
 */
export const useFormDraft = (
  form: string,
  opts: {
    userId: string | null | undefined;
    /** False while the user is still loading (the key depends on it). */
    ready?: boolean;
    values: DraftValues;
    onRestore: (values: DraftValues) => void;
    /** "Təmizlə" in the note: reset the form to empty. */
    onDiscard?: () => void;
    /** Extra field names never to keep. */
    omit?: readonly string[];
    enabled?: boolean;
  },
) => {
  const { userId, ready = true, values, omit, enabled = true } = opts;
  const key = draftKey(userId, form);
  const [restored, setRestored] = useState(false);
  const restoredFor = useRef<string | null>(null);
  const cb = useRef(opts);
  cb.current = opts;
  const readOnly = getImpersonation() !== null;
  const active = enabled && ready;

  // Restore once per key.
  useEffect(() => {
    if (!active || restoredFor.current === key) return;
    restoredFor.current = key;
    const v = readDraft(key);
    if (v && !isEmptyDraft(v)) {
      cb.current.onRestore(v);
      setRestored(true);
    }
  }, [active, key]);

  // Save (debounced) after the restore pass; empty values remove the draft.
  const serialized = JSON.stringify(stripSensitive(values, omit));
  useEffect(() => {
    if (!active || readOnly || restoredFor.current !== key) return;
    const id = window.setTimeout(() => {
      const v = JSON.parse(serialized) as DraftValues;
      try {
        if (isEmptyDraft(v)) storage()?.removeItem(key);
        else storage()?.setItem(key, JSON.stringify({ at: Date.now(), v }));
      } catch {
        /* storage full or blocked */
      }
    }, SAVE_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [active, readOnly, key, serialized]);

  /** Successful submit: the draft is gone. */
  const clear = useCallback(() => {
    removeDraft(key);
    setRestored(false);
  }, [key]);

  /** "Təmizlə": forget the draft and reset the form. */
  const discard = useCallback(() => {
    removeDraft(key);
    setRestored(false);
    cb.current.onDiscard?.();
  }, [key]);

  return { restored, clear, discard, dismiss: () => setRestored(false) };
};

export type FormDraft = ReturnType<typeof useFormDraft>;
