import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { api, errorCode } from '@/lib/api';
import { prepareFile, validateType } from '@/components/portal/FileDrop';

/** A file of a case message as the API sends it (server lib/messagingPlus/files.ts); the bytes: messageFileUrl(). */
export interface MessageFileInfo {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  hasThumb: boolean;
  width: number | null;
  height: number | null;
  /** Retention removed the file; its name stays in the conversation. */
  purgedAt?: string | null;
  /** Client-side only: the picked picture itself, until the server's preview is there. */
  previewUrl?: string;
}

/** Same limits as the server (MESSAGE_FILES_MAX, the case-document size). */
export const MAX_MESSAGE_FILES = 5;

export const messageFileUrl = (id: string, thumb = false) => `/api/messaging-plus/files/${encodeURIComponent(id)}${thumb ? '?thumb=1' : ''}`;

export const fileSizeLabel = (bytes: number, lng?: string) => {
  const mb = bytes / (1024 * 1024);
  const n = (v: number, d: number) => new Intl.NumberFormat(lng === 'az' ? 'de' : lng, { maximumFractionDigits: d }).format(v);
  return mb >= 0.95 ? `${n(mb, 1)} MB` : `${n(Math.max(1, bytes / 1024), 0)} KB`;
};

/** i18n key (chatFiles.err.*) of an upload error. */
export const uploadErrorKey = (code: string) => {
  switch (code) {
    case 'UNSUPPORTED_FILE_TYPE':
      return 'type';
    case 'FILE_TOO_LARGE':
      return 'size';
    case 'FILE_CONTENT_MISMATCH':
    case 'HEIC_UNREADABLE':
    case 'NOT_HEIC':
      return 'broken';
    case 'CHAT_STORAGE_FULL':
      return 'full';
    case 'TOO_MANY_REQUESTS':
      return 'busy';
    default:
      return 'failed';
  }
};
/** Trying the same file again cannot help with these. */
const FINAL_ERRORS = new Set(['type', 'size', 'broken', 'full']);

export interface Attachment {
  key: string;
  file: File;
  name: string;
  size: number;
  previewUrl?: string;
  status: 'uploading' | 'ready' | 'error';
  /** 0..100 while uploading. */
  percent: number;
  /** chatFiles.err.<error> */
  error?: string;
  canRetry?: boolean;
  /** The stored draft, once uploaded. */
  info?: MessageFileInfo;
}

// ─── Store: one composer per conversation ──────────────────────────────
// Outside React, so an upload goes on (and is still there) when the client looks something up on another tab of the case.

type Store = { items: Attachment[]; listeners: Set<() => void>; aborts: Map<string, AbortController> };
const stores = new Map<string, Store>();
const EMPTY: Attachment[] = [];
let seq = 0;

const storeOf = (id: string) => {
  let s = stores.get(id);
  if (!s) stores.set(id, (s = { items: EMPTY, listeners: new Set(), aborts: new Map() }));
  return s;
};
const write = (s: Store, items: Attachment[]) => {
  s.items = items;
  s.listeners.forEach((fn) => fn());
};
const patch = (s: Store, key: string, p: Partial<Attachment>) => write(s, s.items.map((a) => (a.key === key ? { ...a, ...p } : a)));

const upload = async (s: Store, url: string, key: string) => {
  const item = s.items.find((a) => a.key === key);
  if (!item) return;
  const ctl = new AbortController();
  s.aborts.set(key, ctl);
  patch(s, key, { status: 'uploading', percent: 0, error: undefined });
  const fail = (error: string) => patch(s, key, { status: 'error', error, canRetry: !FINAL_ERRORS.has(error) });
  try {
    const { file, problem } = await prepareFile(item.file); // big photos are made smaller in the browser first
    if (ctl.signal.aborted) return;
    if (problem) return fail(problem === 'portal.docs.tooLarge' ? 'size' : 'type');
    const form = new FormData();
    form.append('file', file, file.name);
    const res = await api.post<{ file: MessageFileInfo }>(url, form, {
      signal: ctl.signal,
      onUploadProgress: (e) => {
        const percent = Math.min(99, Math.round((e.loaded / (e.total || file.size || 1)) * 100));
        if (percent !== s.items.find((a) => a.key === key)?.percent) patch(s, key, { percent });
      },
    });
    patch(s, key, { status: 'ready', percent: 100, info: res.data.file, name: res.data.file.name, size: res.data.file.size });
  } catch (err) {
    if (!ctl.signal.aborted) fail(uploadErrorKey(errorCode(err)));
  } finally {
    s.aborts.delete(key);
  }
};

const release = (a: Attachment) => a.previewUrl && URL.revokeObjectURL(a.previewUrl);

/**
 * Files of a message being written: each is uploaded at once (own progress, own retry) and only named when the message
 * is sent. `base` + `caseId` are the REST prefix of the conversation, as in useThread.
 */
export const useAttachments = ({ caseId, base, meId }: { caseId: string; base: '/cases' | '/admin/cases'; meId: string }) => {
  const id = `${meId}:${base}/${caseId}`;
  const url = `${base}/${caseId}/messages/files`;
  const items = useSyncExternalStore(
    useCallback(
      (fn) => {
        const s = storeOf(id);
        s.listeners.add(fn);
        return () => void s.listeners.delete(fn);
      },
      [id],
    ),
    () => storeOf(id).items,
    () => EMPTY,
  );

  /** Adds picked files and starts their uploads; true when some did not fit into the limit of five. */
  const add = useCallback(
    (files: File[]) => {
      const s = storeOf(id);
      const room = Math.max(0, MAX_MESSAGE_FILES - s.items.length);
      const added = files.slice(0, room).map<Attachment>((file) => {
        const bad = validateType(file);
        return {
          key: `a${++seq}`,
          file,
          name: file.name,
          size: file.size,
          previewUrl: !bad && /^image\/(jpeg|png|webp)$/.test(file.type) ? URL.createObjectURL(file) : undefined,
          status: bad ? 'error' : 'uploading',
          percent: 0,
          ...(bad ? { error: 'type', canRetry: false } : {}),
        };
      });
      if (added.length) write(s, [...s.items, ...added]);
      for (const a of added) if (a.status === 'uploading') void upload(s, url, a.key);
      return files.length > room;
    },
    [id, url],
  );

  const remove = useCallback(
    (key: string) => {
      const s = storeOf(id);
      const a = s.items.find((x) => x.key === key);
      if (!a) return;
      s.aborts.get(key)?.abort();
      release(a);
      write(s, s.items.filter((x) => x.key !== key));
      if (a.info) void api.delete(`${url}/${a.info.id}`).catch(() => undefined); // else the server drops it after a day
    },
    [id, url],
  );

  const retry = useCallback((key: string) => void upload(storeOf(id), url, key), [id, url]);

  /** Hands the uploaded files to a message and empties the composer. */
  const take = useCallback(() => {
    const s = storeOf(id);
    const taken = s.items.filter((a) => a.status === 'ready' && a.info);
    write(s, s.items.filter((a) => !taken.includes(a)));
    return taken;
  }, [id]);

  /** Puts files of a message that could not be sent back into the composer. */
  const restore = useCallback(
    (taken: Attachment[]) => {
      const s = storeOf(id);
      write(s, [...taken, ...s.items]);
    },
    [id],
  );

  /** The composer was closed: nothing of it stays. */
  const clear = useCallback(() => storeOf(id).items.forEach((a) => remove(a.key)), [id, remove]);

  return useMemo(
    () => ({
      items,
      add,
      remove,
      retry,
      take,
      restore,
      clear,
      full: items.length >= MAX_MESSAGE_FILES,
      ready: items.some((a) => a.status === 'ready'),
      /** Nothing may be sent while a file is on its way or failed: it would be left out without the sender noticing. */
      blocked: items.length > MAX_MESSAGE_FILES || items.some((a) => a.status !== 'ready'),
      uploading: items.some((a) => a.status === 'uploading'),
    }),
    [items, add, remove, retry, take, restore, clear],
  );
};
export type Attachments = ReturnType<typeof useAttachments>;

/** What the optimistic message shows, and the ids the server binds. */
export const filesOf = (taken: Attachment[]): MessageFileInfo[] => taken.map((a) => ({ ...a.info!, previewUrl: a.previewUrl }));
/** After the server's copy of the message is on screen. */
export const releaseSoon = (taken: Attachment[]) => void window.setTimeout(() => taken.forEach(release), 15_000);
