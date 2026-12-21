import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type { Response } from 'express';
import sharp from 'sharp';
import { config } from '../../config.js';
import { prisma } from '../../db.js';
import { HEIF_MIME, bufferMatches } from '../fileCheck.js';
import { badRequest, notFound } from '../http.js';
import { sweepOrphanFiles } from '../messagingPlus/files.js';
import { heicToJpeg } from '../pdfTools/images.js';

/**
 * Optional profile photo of a client. The client uploads and removes it in the profile; the team sees it next to the
 * name. It is never taken from document photos and has nothing to do with the biometric photo for the embassy.
 *
 * Whatever is uploaded is decoded and written again as a 512 px square WebP: no EXIF (place, device), no original kept.
 * Stored under <uploads>/private/avatars with a random name; served only by GET /api/avatars/:userId (routes/avatars.ts)
 * to the client and to staff who may see that client. API responses carry `avatarUpdatedAt` only (null = no photo),
 * which also versions the URL.
 */

export const AVATAR_DIR = path.join(config.uploads.privateDir, 'avatars');
fs.mkdirSync(AVATAR_DIR, { recursive: true });

export const AVATAR_EDGE = 512;
const MAX_PIXELS = 50_000_000;

/** The square WebP of an uploaded photo; throws UNSUPPORTED_FILE_TYPE / FILE_CONTENT_MISMATCH / IMAGE_UNREADABLE. */
export const squareAvatar = async (buf: Buffer, mime: string): Promise<Buffer> => {
  if (!bufferMatches(buf, mime)) throw badRequest('FILE_CONTENT_MISMATCH');
  const source = HEIF_MIME.has(mime) ? await heicToJpeg(buf) : buf;
  try {
    return await sharp(source, { limitInputPixels: MAX_PIXELS })
      .rotate() // EXIF orientation applied; the metadata itself is not written
      .resize({ width: AVATAR_EDGE, height: AVATAR_EDGE, fit: 'cover', position: sharp.strategy.attention })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw badRequest('IMAGE_UNREADABLE');
  }
};

const filePath = (key: string) => path.join(AVATAR_DIR, path.basename(key));

/** Removes a stored photo; returns its size (0 = already gone). Never throws: leftovers are caught by the sweep. */
export const removeAvatarFile = async (key: string | null | undefined) => {
  if (!key) return 0;
  const file = filePath(key);
  const size = await fsp.stat(file).then((s) => s.size).catch(() => 0);
  await fsp.unlink(file).catch(() => undefined);
  return size;
};

const keyOf = async (userId: string) => (await prisma.user.findUnique({ where: { id: userId }, select: { avatarKey: true } }))?.avatarKey ?? null;

export const saveAvatar = async (userId: string, file: Express.Multer.File | undefined) => {
  if (!file?.buffer?.length) throw badRequest('FILE_REQUIRED');
  const webp = await squareAvatar(file.buffer, file.mimetype);
  const previous = await keyOf(userId);
  const key = `${Date.now()}-${crypto.randomBytes(16).toString('hex')}.webp`;
  await fsp.writeFile(filePath(key), webp);
  const avatarUpdatedAt = new Date();
  try {
    await prisma.user.update({ where: { id: userId }, data: { avatarKey: key, avatarUpdatedAt } });
  } catch (err) {
    await removeAvatarFile(key);
    throw err;
  }
  await removeAvatarFile(previous);
  return { avatarUpdatedAt, size: webp.length };
};

/** True when there was a photo. */
export const deleteAvatar = async (userId: string) => {
  const previous = await keyOf(userId);
  if (!previous) return false;
  await prisma.user.update({ where: { id: userId }, data: { avatarKey: null, avatarUpdatedAt: null } });
  await removeAvatarFile(previous);
  return true;
};

/** Sends the photo of a client account the caller was already authorised for; 404 without one. */
export const sendAvatar = async (res: Response, userId: string) => {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, avatarKey: true } });
  if (!u?.avatarKey || u.role !== 'CLIENT') throw notFound('AVATAR_NOT_FOUND');
  res.setHeader('Content-Type', 'image/webp');
  res.setHeader('Content-Disposition', 'inline; filename="avatar.webp"');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  // Only this browser may keep it; a new photo has a new ?v=.
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.sendFile(filePath(u.avatarKey), { cacheControl: false }, (err) => {
    if (err && !res.headersSent) {
      res.removeHeader('Cache-Control');
      res.status(404).json({ error: 'AVATAR_NOT_FOUND' });
    }
  });
};

/** Photos on disk no account names any more, older than a week. */
export const sweepAvatarOrphans = (now = new Date()) =>
  sweepOrphanFiles(AVATAR_DIR, async (names) => (await prisma.user.findMany({ where: { avatarKey: { in: names } }, select: { avatarKey: true } })).map((u) => u.avatarKey!), now);
