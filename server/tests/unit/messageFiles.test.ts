import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { classifyRoute } from '../../src/lib/access/routeMap.js';
import { squareAvatar } from '../../src/lib/avatar/index.js';
import { sendMessageSchema } from '../../src/lib/messaging/caseMessages.js';
import { cleanFileName, filesLabel, messageText, ORPHAN_MIN_AGE_MS, sweepOrphanFiles } from '../../src/lib/messagingPlus/files.js';

/** Rules of the chat files (lib/messagingPlus/files) and the profile photo (lib/avatar) that need no database. */

describe('sendMessageSchema', () => {
  const ok = (v: unknown) => sendMessageSchema.safeParse(v).success;
  it('needs a text or a file', () => {
    expect(ok({ body: 'Salam' })).toBe(true);
    expect(ok({ body: '   ' })).toBe(false);
    expect(ok({})).toBe(false);
    expect(ok({ body: '', fileIds: ['a'] })).toBe(true);
    expect(ok({ fileIds: ['a'] })).toBe(true);
    expect(sendMessageSchema.parse({ body: ' Salam ' })).toEqual({ body: 'Salam', fileIds: [] });
  });
  it('takes five different files at most', () => {
    expect(ok({ fileIds: ['a', 'b', 'c', 'd', 'e'] })).toBe(true);
    expect(ok({ fileIds: ['a', 'b', 'c', 'd', 'e', 'f'] })).toBe(false);
    expect(ok({ fileIds: ['a', 'a'] })).toBe(false);
  });
});

describe('cleanFileName', () => {
  it('keeps normal names, also in other scripts', () => {
    expect(cleanFileName('Pasport şəkli.jpg')).toBe('Pasport şəkli.jpg');
    expect(cleanFileName('Диплом.pdf')).toBe('Диплом.pdf');
  });
  it('drops folders, control and direction-changing characters', () => {
    expect(cleanFileName('../../etc/passwd.pdf')).toBe('passwd.pdf');
    expect(cleanFileName('C:\\Users\\x\\cv.docx')).toBe('cv.docx');
    expect(cleanFileName('a\r\nX-Header: 1\u202Egpj.pdf')).toBe('aX-Header: 1gpj.pdf');
  });
  it('is at most 200 characters with its extension and can always be encoded', () => {
    const long = cleanFileName(`${'😀'.repeat(150)}.pdf`);
    expect(long.length).toBeLessThanOrEqual(200);
    expect(long.endsWith('.pdf')).toBe(true);
    expect(() => encodeURIComponent(long)).not.toThrow();
    expect(() => encodeURIComponent(cleanFileName('x\ud83d.pdf'))).not.toThrow();
    expect(cleanFileName('')).toBe('fayl');
  });
});

describe('message previews', () => {
  it('uses the text, else the file names', () => {
    expect(messageText({ body: 'Salam', files: [{ name: 'a.pdf' }] })).toBe('Salam');
    expect(messageText({ body: '', files: [{ name: 'a.pdf' }] })).toBe('📎 a.pdf');
    expect(messageText({ body: ' ', files: [{ name: 'a.pdf' }, { name: 'b.pdf' }, { name: 'c.pdf' }] })).toBe('📎 a.pdf (+2)');
    expect(messageText({ body: '' })).toBe('');
    expect(filesLabel([{ name: '' }])).toBe('📎 Fayl');
  });
});

describe('access map', () => {
  it('classifies the new staff routes', () => {
    const id = 'ckabc123def456ghi789jkl0';
    expect(classifyRoute('POST', `/admin/cases/${id}/messages/files`)).toMatchObject({ area: 'communications' });
    expect(classifyRoute('DELETE', `/admin/cases/${id}/messages/files/${id}`)).toMatchObject({ area: 'communications', action: 'edit' });
    expect(classifyRoute('GET', `/messaging-plus/files/${id}`)).toMatchObject({ area: 'communications', action: 'view' });
    expect(classifyRoute('GET', `/avatars/${id}`)).toMatchObject({ area: 'clients', action: 'view' });
  });
});

describe('squareAvatar', () => {
  const photo = () => sharp({ create: { width: 900, height: 600, channels: 3, background: '#3a7' } });
  it('writes a 512 px WebP square without metadata', async () => {
    const jpg = await photo().jpeg().withExif({ IFD0: { Copyright: 'secret-owner' }, IFD3: { GPSLatitude: '40/1 24/1 0/1' } }).toBuffer();
    expect((await sharp(jpg).metadata()).exif).toBeDefined();
    const out = await squareAvatar(jpg, 'image/jpeg');
    const meta = await sharp(out).metadata();
    expect(meta).toMatchObject({ format: 'webp', width: 512, height: 512 });
    expect(meta.exif).toBeUndefined();
    expect(out.includes(Buffer.from('secret-owner'))).toBe(false);
  });
  it('refuses other content under a picture type, and pictures that cannot be decoded', async () => {
    await expect(squareAvatar(Buffer.from('%PDF-1.4 not a photo'), 'image/jpeg')).rejects.toMatchObject({ message: 'FILE_CONTENT_MISMATCH' });
    const cut = (await photo().png().toBuffer()).subarray(0, 60);
    await expect(squareAvatar(cut, 'image/png')).rejects.toMatchObject({ message: 'IMAGE_UNREADABLE' });
  });
  it('refuses a decompression bomb', async () => {
    const huge = await sharp({ create: { width: 9000, height: 9000, channels: 3, background: '#fff' } }).png().toBuffer();
    await expect(squareAvatar(huge, 'image/png')).rejects.toMatchObject({ message: 'IMAGE_UNREADABLE' });
  }, 30_000);
});

describe('sweepOrphanFiles', () => {
  let dir: string;
  beforeAll(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tv-orphans-'));
  });
  afterAll(() => fs.rm(dir, { recursive: true, force: true }));

  it('deletes only old files (and previews) without a row', async () => {
    const old = new Date(Date.now() - ORPHAN_MIN_AGE_MS - 60_000);
    const put = async (name: string, at?: Date) => {
      await fs.writeFile(path.join(dir, name), 'x');
      if (at) await fs.utimes(path.join(dir, name), at, at);
    };
    await put('known.jpg', old);
    await put('known.jpg.thumb.webp', old);
    await put('gone.jpg', old);
    await put('gone.jpg.thumb.webp', old);
    await put('fresh.jpg');
    const asked: string[] = [];
    const n = await sweepOrphanFiles(dir, async (names) => (asked.push(...names), ['known.jpg']));
    expect(n).toBe(2);
    expect(asked.sort()).toEqual(['gone.jpg', 'known.jpg']);
    expect((await fs.readdir(dir)).sort()).toEqual(['fresh.jpg', 'known.jpg', 'known.jpg.thumb.webp']);
  });
  it('is quiet when the folder does not exist', async () => {
    expect(await sweepOrphanFiles(path.join(dir, 'nope'), async () => [])).toBe(0);
  });
});
