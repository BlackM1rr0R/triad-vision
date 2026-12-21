import { describe, expect, it } from 'vitest';
import { avatarUrl } from '@/components/ui/ClientAvatar';
import { pagesMessageFiles } from '@/i18n/pagesMessageFiles';
import { fileSizeLabel, messageFileUrl, uploadErrorKey } from './attachments';

describe('chat files', () => {
  it('every upload error has a text in every language', () => {
    const codes = ['UNSUPPORTED_FILE_TYPE', 'FILE_TOO_LARGE', 'FILE_CONTENT_MISMATCH', 'HEIC_UNREADABLE', 'CHAT_STORAGE_FULL', 'TOO_MANY_REQUESTS', 'NETWORK', ''];
    expect(codes.map(uploadErrorKey)).toEqual(['type', 'size', 'broken', 'broken', 'full', 'busy', 'failed', 'failed']);
    for (const copy of Object.values(pagesMessageFiles)) for (const c of codes) expect(copy.chatFiles.err[uploadErrorKey(c) as 'type']).toBeTruthy();
  });
  it('labels sizes in the reader’s notation', () => {
    expect(fileSizeLabel(200, 'en')).toBe('1 KB');
    expect(fileSizeLabel(340_000, 'de')).toBe('332 KB');
    expect(fileSizeLabel(1.5 * 1024 * 1024, 'az')).toBe('1,5 MB');
    expect(fileSizeLabel(1.5 * 1024 * 1024, 'en')).toBe('1.5 MB');
  });
  it('builds the addresses', () => {
    expect(messageFileUrl('abc')).toBe('/api/messaging-plus/files/abc');
    expect(messageFileUrl('abc', true)).toBe('/api/messaging-plus/files/abc?thumb=1');
  });
});

describe('avatarUrl', () => {
  it('is versioned, and null without a photo', () => {
    expect(avatarUrl({ id: 'u1' })).toBeNull();
    expect(avatarUrl({ id: 'u1', avatarUpdatedAt: null })).toBeNull();
    expect(avatarUrl({ id: 'u1', avatarUpdatedAt: '2026-12-21T10:00:00.000Z' })).toBe(`/api/avatars/u1?v=${Date.parse('2026-12-21T10:00:00.000Z')}`);
  });
});
