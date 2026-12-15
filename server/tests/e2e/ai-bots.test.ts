import { afterEach, describe, expect, it } from 'vitest';
import { anon } from '../helpers/api';
import { resetBotState, TRAP_PATH } from '../../src/lib/botPolicy.js';

const GPTBOT = 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)';
const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
const CHATGPT_USER = 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot';
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

afterEach(resetBotState);

describe('AI training crawlers (lib/botPolicy)', () => {
  it('refuses GPTBot with 403 but still serves it robots.txt and the TDM files', async () => {
    const res = await anon().get('/api/health').set('User-Agent', GPTBOT);
    expect(res.status).toBe(403);
    expect(res.text).toMatch(/44b UrhG/);
    expect((await anon().get('/sitemap.xml').set('User-Agent', GPTBOT)).status).toBe(403);
    expect((await anon().get('/__seo/status').query({ path: '/jobs' }).set('User-Agent', GPTBOT)).text).toBe('403');

    const robots = await anon().get('/robots.txt').set('User-Agent', GPTBOT);
    expect(robots.status).toBe(200);
    expect(robots.text).toContain('User-agent: GPTBot');
    const tdm = await anon().get('/.well-known/tdmrep.json').set('User-Agent', GPTBOT);
    expect(tdm.status).toBe(200);
    expect(tdm.body[0]['tdm-reservation']).toBe(1);
    expect((await anon().get('/.well-known/tdm-policy.json')).body.permission[0].duty[0].action).toBe('obtainConsent');
  });

  it('lets Googlebot and ChatGPT-User (AI search on user request) through', async () => {
    for (const ua of [GOOGLEBOT, CHATGPT_USER]) {
      expect((await anon().get('/api/health').set('User-Agent', ua)).status, ua).toBe(200);
      expect((await anon().get('/__seo/status').query({ path: '/' }).set('User-Agent', ua)).text, ua).toBe('');
    }
  });
});

describe('honeypot', () => {
  it('bans the IP that follows the trap link (24 h), never an allowed search bot', async () => {
    expect((await anon().get(TRAP_PATH).set('User-Agent', GOOGLEBOT)).status).toBe(404);
    expect((await anon().get('/api/health').set('User-Agent', CHROME)).status).toBe(200);

    expect((await anon().get(TRAP_PATH).set('User-Agent', CHROME)).status).toBe(403);
    expect((await anon().get('/api/health').set('User-Agent', CHROME)).status).toBe(403);
    expect((await anon().get('/robots.txt').set('User-Agent', CHROME)).status).toBe(200);
    expect((await anon().get('/api/health').set('User-Agent', GOOGLEBOT)).status).toBe(200);
  });

  it('page status answers 403 for a banned visitor IP passed by Caddy', async () => {
    await anon().get(TRAP_PATH).set('User-Agent', CHROME).set('X-Forwarded-For', '203.0.113.9');
    const status = (ip: string) => anon().get('/__seo/status').query({ path: '/jobs' }).set('User-Agent', CHROME).set('X-TV-Client-IP', ip);
    // Whether the ban key is 203.0.113.9 or the socket address depends on TRUST_PROXY in the test env: check both.
    const banned = (await status('203.0.113.9')).text === '403' || (await status('127.0.0.1')).text === '403';
    expect(banned).toBe(true);
    expect((await status('198.51.100.77')).text).toBe('');
  });
});
