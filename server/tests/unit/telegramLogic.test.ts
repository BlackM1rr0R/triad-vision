import { describe, expect, it } from 'vitest';
import { CODE_RE, CODE_TTL_MIN, codeExpiry, codeUsable, deepLink, hashLinkCode, newLinkCode, parseCommand, privateChatId, secretEquals } from '../../src/lib/telegram/logic.js';
import { botTexts } from '../../src/lib/telegram/texts.js';
import { subprocessorList, type SubState } from '../../src/lib/trust/subprocessors.js';

describe('telegram link code', () => {
  it('is random, fits the /start parameter alphabet and is stored as a hash', () => {
    const a = newLinkCode();
    const b = newLinkCode();
    expect(a).not.toBe(b);
    expect(CODE_RE.test(a)).toBe(true);
    expect(hashLinkCode(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashLinkCode(a)).not.toContain(a);
  });

  it('expires after 15 minutes', () => {
    const now = new Date('2026-12-25T10:00:00Z');
    const exp = codeExpiry(now);
    expect(exp.getTime() - now.getTime()).toBe(CODE_TTL_MIN * 60_000);
    expect(CODE_TTL_MIN).toBe(15);
    expect(codeUsable(exp, new Date(now.getTime() + 14 * 60_000))).toBe(true);
    expect(codeUsable(exp, new Date(now.getTime() + 15 * 60_000))).toBe(false);
    expect(codeUsable(null, now)).toBe(false); // a used code is cleared
  });

  it('builds the deep link', () => {
    expect(deepLink('@my_bot', 'abc')).toBe('https://t.me/my_bot?start=abc');
  });
});

describe('telegram webhook commands', () => {
  const code = newLinkCode();
  it('parses /start with a code, also with @botname', () => {
    expect(parseCommand(`/start ${code}`)).toEqual({ cmd: 'start', code });
    expect(parseCommand(`/start@TriadBot ${code}`)).toEqual({ cmd: 'start', code });
    expect(parseCommand('/start')).toEqual({ cmd: 'start', code: null });
    expect(parseCommand('/start short')).toEqual({ cmd: 'start', code: null });
  });
  it('parses /status and /stop case-insensitively; everything else is help', () => {
    expect(parseCommand('/STATUS')).toEqual({ cmd: 'status' });
    expect(parseCommand('  /stop ')).toEqual({ cmd: 'stop' });
    expect(parseCommand('hello')).toEqual({ cmd: 'help' });
    expect(parseCommand('/unknown x')).toEqual({ cmd: 'help' });
    expect(parseCommand(undefined)).toEqual({ cmd: 'help' });
  });
  it('compares secrets in constant time and never accepts empty ones', () => {
    expect(secretEquals('s3cret', 's3cret')).toBe(true);
    expect(secretEquals('s3cret', 's3cre')).toBe(false);
    expect(secretEquals('', '')).toBe(false);
  });
  it('links only private chats', () => {
    expect(privateChatId({ id: 123, type: 'private' })).toBe('123');
    expect(privateChatId({ id: -100123, type: 'supergroup' })).toBeNull();
    expect(privateChatId({ id: -5, type: 'private' })).toBeNull();
    expect(privateChatId(undefined)).toBeNull();
  });
  it('has a status text for every case status in every language', () => {
    for (const l of ['az', 'de', 'en', 'ru'] as const) {
      expect(Object.keys(botTexts[l].status)).toHaveLength(11);
      for (const t of Object.values(botTexts[l].status)) expect(t.length).toBeGreaterThan(3);
    }
  });
});

describe('telegram sub-processor', () => {
  const base: SubState = { dataLocation: 'x', whatsapp: false, sms: null, calls: 'none', ai: false, smtpHost: 'mail' };
  it('is listed only when the bot is configured', () => {
    expect(subprocessorList(base).some((s) => s.key === 'telegram')).toBe(false);
    const t = subprocessorList({ ...base, telegram: true }).find((s) => s.key === 'telegram');
    expect(t?.optional).toBe(true);
  });
});
