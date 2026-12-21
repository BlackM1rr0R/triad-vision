import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { CaseMessageFile, Prisma } from '@prisma/client';
import sharp from 'sharp';
import { config } from '../../config.js';
import { prisma } from '../../db.js';
import { decodeOriginalName, MESSAGE_FILES_DIR, messageFileUpload, verifyUploadedFile } from '../../middleware/upload.js';
import { badRequest, conflict, limiter, notFound } from '../http.js';

/**
 * Files in the case chat (client <-> staff).
 *
 * Upload, then send: POST …/cases/:id/messages/files (one multipart "file") stores a draft that belongs to its
 * uploader and to that case; POST …/cases/:id/messages { body, fileIds } binds up to five drafts to the message, in the
 * same transaction, each once and only by the uploader. So one file can fail or be retried without losing the text or
 * the others, and nothing the sender did not upload can ever be attached.
 *
 * Same types and size as case documents (PDF, JPG, PNG, WebP, Word; HEIC/HEIF photos become JPG), checked by content
 * (lib/fileCheck). Stored under <uploads>/private/messages with random names; served only by
 * GET /api/messaging-plus/files/:id (routes/messagingPlus.ts) to the case's client and to staff whose case scope covers
 * the case. Drafts are deleted after a day, files without a row after a week (jobs/messageFiles).
 *
 * These are chat files, not case documents: they do not fulfil a requirement and staff do not review them.
 */

export const MESSAGE_FILES_MAX = 5;
/** All chat files of one case together (at 5 MB a file: well over a hundred photos). */
export const MESSAGE_FILES_CASE_MAX_BYTES = 200 * 1024 * 1024;
/** Unsent uploads one person may hold in one case; the oldest ones go first. */
export const MESSAGE_DRAFTS_MAX = 15;
export const MESSAGE_DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
const THUMB_EDGE = 640;
const THUMB_SUFFIX = '.thumb.webp';
/** Shown inside the browser; everything else (Word) is always a download. */
export const MESSAGE_INLINE_MIME = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);

/** What people of the conversation get about a file (never the stored name). Used as Prisma select everywhere. */
export const MESSAGE_FILE_SELECT = { id: true, name: true, mimeType: true, size: true, hasThumb: true, width: true, height: true, purgedAt: true } as const;
export type MessageFileView = Pick<CaseMessageFile, keyof typeof MESSAGE_FILE_SELECT>;
/** Relation argument: the files of a message in the order they were chosen. */
export const MESSAGE_FILES = { select: MESSAGE_FILE_SELECT, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] } satisfies Prisma.CaseMessage$filesArgs;
/** Relation argument for previews: names only. */
export const MESSAGE_FILE_NAMES = { select: { name: true }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] } satisfies Prisma.CaseMessage$filesArgs;

/** "📎 pasport.jpg (+2)": stands in for the text of a message that only carries files. */
export const filesLabel = (files: { name: string }[] | undefined | null) => (files?.length ? `📎 ${files[0].name || 'Fayl'}${files.length > 1 ? ` (+${files.length - 1})` : ''}` : '');

/** One-line text of a message for lists and notifications: the text, else the file name(s). */
export const messageText = (m: { body: string; files?: { name: string }[] | null }) => (m.body.trim() ? m.body : filesLabel(m.files));

/** File name as sent, made harmless: no path, control or direction-changing characters, at most 200 characters, extension kept. */
export const cleanFileName = (raw: string) => {
  // eslint-disable-next-line no-control-regex
  const base = (raw.split(/[\\/]/).pop() ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069\ufffe\uffff]/g, '').replace(/\s+/g, ' ').trim();
  const ext = path.extname(base).slice(0, 12);
  const stem = Array.from(ext ? base.slice(0, -ext.length) : base);
  // Whole characters only: a cut surrogate pair could not be encoded in the download header.
  let out = '';
  for (const ch of stem) {
    if (out.length + ch.length + ext.length > 200) break;
    out += ch;
  }
  return `${out || 'fayl'}${ext}`.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');
};

export const messageFilePath = (f: Pick<CaseMessageFile, 'storedName'>) => path.join(MESSAGE_FILES_DIR, path.basename(f.storedName));
export const messageThumbPath = (f: Pick<CaseMessageFile, 'storedName'>) => `${messageFilePath(f)}${THUMB_SUFFIX}`;

/** Deletes the bytes (file + preview); returns the size of the file, 0 when it was already gone. */
export const removeMessageFileBytes = async (f: Pick<CaseMessageFile, 'storedName'>) => {
  const file = messageFilePath(f);
  const size = await fsp.stat(file).then((s) => s.size).catch(() => 0);
  await fsp.unlink(messageThumbPath(f)).catch(() => undefined);
  await fsp.unlink(file).catch((err: NodeJS.ErrnoException) => {
    if (err.code !== 'ENOENT') throw err;
  });
  return size;
};

/** Best effort for many files (after a deletion was committed): never throws, leftovers are caught by the sweep. */
export const removeMessageFiles = async (rows: Pick<CaseMessageFile, 'storedName'>[]) => {
  let files = 0;
  let bytes = 0;
  for (const f of rows) {
    const size = await removeMessageFileBytes(f).catch((err) => {
      console.error('[message-files] could not remove', f.storedName, err);
      return 0;
    });
    if (size > 0) files++;
    bytes += size;
  }
  return { files, bytes };
};

/** Small WebP preview next to the picture (EXIF rotation applied, metadata dropped). Unreadable picture: no preview. */
const makeThumb = async (file: string) => {
  try {
    const { data, info } = await sharp(file, { limitInputPixels: 100_000_000 }).rotate().resize({ width: THUMB_EDGE, height: THUMB_EDGE, fit: 'inside', withoutEnlargement: true }).webp({ quality: 74 }).toBuffer({ resolveWithObject: true });
    await fsp.writeFile(`${file}${THUMB_SUFFIX}`, data);
    return { hasThumb: true, width: info.width, height: info.height };
  } catch {
    return { hasThumb: false, width: null, height: null };
  }
};

/** Verifies and stores one uploaded file as a draft of `uploaderId` in the case. Nothing stays on disk when it throws. */
export const storeMessageDraft = async (caseId: string, uploaderId: string, file: Express.Multer.File | undefined): Promise<MessageFileView> => {
  if (!file) throw badRequest('FILE_REQUIRED');
  try {
    await verifyUploadedFile(file); // bytes against the type; HEIC/HEIF → JPEG (file.* then describes the JPEG)
    const used = await prisma.caseMessageFile.aggregate({ where: { caseId, purgedAt: null }, _sum: { size: true } });
    if ((used._sum.size ?? 0) + file.size > MESSAGE_FILES_CASE_MAX_BYTES) throw conflict('CHAT_STORAGE_FULL');
    const thumb = file.mimetype.startsWith('image/') ? await makeThumb(file.path) : { hasThumb: false, width: null, height: null };
    const row = await prisma.caseMessageFile.create({
      data: { caseId, uploaderId, name: cleanFileName(decodeOriginalName(file.originalname)), storedName: file.filename, mimeType: file.mimetype, size: file.size, ...thumb },
      select: MESSAGE_FILE_SELECT,
    });
    await trimDrafts(caseId, uploaderId);
    return row;
  } catch (err) {
    await removeMessageFileBytes({ storedName: file.filename }).catch(() => undefined);
    throw err;
  }
};

/** Deletes draft rows that are still unsent, then their bytes (a draft sent in between keeps both). */
const deleteDrafts = async (rows: Pick<CaseMessageFile, 'id' | 'storedName'>[]) => {
  let n = 0;
  for (const f of rows) {
    const { count } = await prisma.caseMessageFile.deleteMany({ where: { id: f.id, messageId: null } });
    if (!count) continue;
    n++;
    await removeMessageFiles([f]);
  }
  return n;
};

const trimDrafts = async (caseId: string, uploaderId: string) => {
  const extra = await prisma.caseMessageFile.findMany({ where: { caseId, uploaderId, messageId: null }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: MESSAGE_DRAFTS_MAX, select: { id: true, storedName: true } });
  if (extra.length) await deleteDrafts(extra);
};

/** The uploader takes a file out of the composer again (idempotent; a sent file is never touched). */
export const discardMessageDraft = async (caseId: string, uploaderId: string, id: string) => {
  const f = await prisma.caseMessageFile.findFirst({ where: { id, caseId, uploaderId, messageId: null }, select: { id: true, storedName: true } });
  if (f) await deleteDrafts([f]);
};

/**
 * Binds drafts to a message that was just created in the same transaction. Each must be an unsent upload of the author in
 * this very case, else the whole message is rolled back (409 ATTACHMENT_NOT_AVAILABLE).
 */
export const bindMessageFiles = async (tx: Prisma.TransactionClient, opts: { messageId: string; caseId: string; authorId: string; fileIds: string[] }) => {
  for (const [position, id] of opts.fileIds.entries()) {
    const { count } = await tx.caseMessageFile.updateMany({ where: { id, caseId: opts.caseId, uploaderId: opts.authorId, messageId: null }, data: { messageId: opts.messageId, position } });
    if (count !== 1) throw conflict('ATTACHMENT_NOT_AVAILABLE');
  }
};

// ─── Upload handlers (shared by the client and the staff router) ───────

const uploadLimiter = limiter({ windowMs: 10 * 60 * 1000, limit: 60, keyGenerator: (req) => req.user?.id ?? 'anonymous', skip: () => config.isTest });

/**
 * POST …/:id/messages/files. `access` checks that the user may write in this case and runs before a byte is stored.
 */
export const messageFileUploadHandlers = (access: (req: Request) => Promise<{ id: string }>): RequestHandler[] => [
  uploadLimiter,
  async (req: Request, _res: Response, next: NextFunction) => {
    await access(req);
    next();
  },
  messageFileUpload.single('file'),
  async (req: Request, res: Response) => {
    const file = await storeMessageDraft(String(req.params.id), req.user!.id, req.file);
    res.status(201).json({ file });
  },
];

// ─── Download ──────────────────────────────────────────────────────────

/** Sends the bytes (or the preview) of a file the caller was already authorised for. */
export const sendMessageFile = (res: Response, f: Pick<CaseMessageFile, 'storedName' | 'mimeType' | 'name' | 'hasThumb'>, opts: { thumb: boolean; attachment: boolean }) => {
  const thumb = opts.thumb && f.hasThumb;
  res.setHeader('Content-Type', thumb ? 'image/webp' : f.mimeType);
  res.setHeader('Content-Disposition', thumb ? 'inline' : `${opts.attachment ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(f.name)}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
  res.setHeader('Cache-Control', 'private, max-age=600');
  res.sendFile(thumb ? messageThumbPath(f) : messageFilePath(f), { cacheControl: false }, (err) => {
    if (err && !res.headersSent) {
      for (const h of ['Content-Disposition', 'Cache-Control']) res.removeHeader(h);
      res.status(404).json({ error: 'FILE_NOT_FOUND' });
    }
  });
};

export const loadMessageFile = async (id: string) => {
  const f = await prisma.caseMessageFile.findUnique({ where: { id } });
  if (!f || f.purgedAt) throw notFound('FILE_NOT_FOUND');
  return f;
};

// ─── Clean-up ──────────────────────────────────────────────────────────

/** Unsent uploads older than a day. */
export const sweepMessageDrafts = async (now = new Date()) =>
  deleteDrafts(await prisma.caseMessageFile.findMany({ where: { messageId: null, createdAt: { lt: new Date(now.getTime() - MESSAGE_DRAFT_TTL_MS) } }, select: { id: true, storedName: true }, take: 500 }));

export const ORPHAN_MIN_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const ORPHANS_PER_RUN = 500;

/**
 * Files in a private folder that no database row names (a crash between disk and database, a case row removed by a
 * cascade), older than a week. `known` returns which of the given names are still referenced.
 */
export const sweepOrphanFiles = async (dir: string, known: (names: string[]) => Promise<string[]>, now = new Date()) => {
  const entries = await fsp.readdir(dir, { withFileTypes: true }).catch(() => [] as fs.Dirent[]);
  const old: string[] = [];
  for (const e of entries) {
    if (!e.isFile()) continue;
    const st = await fsp.stat(path.join(dir, e.name)).catch(() => null);
    if (st && now.getTime() - st.mtimeMs > ORPHAN_MIN_AGE_MS) old.push(e.name);
  }
  let deleted = 0;
  for (let i = 0; i < old.length && deleted < ORPHANS_PER_RUN; i += 500) {
    const chunk = old.slice(i, i + 500);
    const owner = (n: string) => (n.endsWith(THUMB_SUFFIX) ? n.slice(0, -THUMB_SUFFIX.length) : n);
    const alive = new Set(await known([...new Set(chunk.map(owner))]));
    for (const n of chunk) {
      if (alive.has(owner(n)) || deleted >= ORPHANS_PER_RUN) continue;
      await fsp.unlink(path.join(dir, n)).then(() => deleted++).catch(() => undefined);
    }
  }
  return deleted;
};

export const sweepMessageFileOrphans = (now = new Date()) =>
  sweepOrphanFiles(MESSAGE_FILES_DIR, async (names) => (await prisma.caseMessageFile.findMany({ where: { storedName: { in: names }, purgedAt: null }, select: { storedName: true } })).map((r) => r.storedName), now);
