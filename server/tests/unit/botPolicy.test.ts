import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BAN_TTL_MS,
  BLOCKED_AI_BOTS,
  PAGE_WINDOW_MS,
  TRAP_PATH,
  TRAP_PREFIX,
  banIp,
  blockedBots,
  classifyUserAgent,
  isBanned,
  isExemptPath,
  pageVerdict,
  resetBotState,
} from '../../src/lib/botPolicy.js';
import { renderRobots } from '../../src/lib/seo.js';
import { buildTdmRep, renderAiTxt, renderLlms } from '../../src/lib/geo.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

const UA = {
  gptbot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
  chatgptUser: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
  oaiSearch: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot',
  claudeBot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
  claudeUser: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +Claude-User@anthropic.com)',
  claudeSearch: 'Mozilla/5.0 (compatible; Claude-SearchBot/1.0; +https://www.anthropic.com)',
  googlebot: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  bingbot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0.1938.76 Safari/537.36',
  applebot: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.1 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)',
  perplexity: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)',
  ccbot: 'CCBot/2.0 (https://commoncrawl.org/faq/)',
  bytespider: 'Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)',
  meta: 'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)',
  facebookPreview: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  scrapy: 'Scrapy/2.11.0 (+https://scrapy.org)',
  chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
};

beforeEach(resetBotState);
afterEach(() => {
  delete process.env.AI_BOT_BLOCK_EXTRA;
  delete process.env.AI_BOT_ALLOW;
});

describe('user agent classification', () => {
  it('blocks AI training / bulk-copy crawlers', () => {
    for (const k of ['gptbot', 'claudeBot', 'ccbot', 'bytespider', 'meta', 'scrapy'] as const) {
      expect(classifyUserAgent(UA[k]).kind, k).toBe('blocked');
    }
    expect(classifyUserAgent(UA.gptbot)).toEqual({ kind: 'blocked', bot: 'GPTBot' });
    expect(classifyUserAgent(UA.meta)).toEqual({ kind: 'blocked', bot: 'Meta-ExternalAgent' });
  });

  it('keeps AI search / answer bots and search engines allowed', () => {
    for (const k of ['chatgptUser', 'oaiSearch', 'claudeUser', 'claudeSearch', 'googlebot', 'bingbot', 'applebot', 'perplexity'] as const) {
      expect(classifyUserAgent(UA[k]).kind, k).toBe('allowed');
    }
  });

  it('leaves browsers, link previews and empty UAs alone', () => {
    for (const ua of [UA.chrome, UA.iphone, UA.facebookPreview, '', undefined]) expect(classifyUserAgent(ua).kind).toBe('other');
  });

  it('follows the env lists (extra blocks, explicit allows)', () => {
    process.env.AI_BOT_BLOCK_EXTRA = 'NewTrainBot, bad token!';
    process.env.AI_BOT_ALLOW = 'PetalBot';
    expect(classifyUserAgent('Mozilla/5.0 (compatible; NewTrainBot/1.0)').kind).toBe('blocked');
    expect(classifyUserAgent('Mozilla/5.0 (compatible; PetalBot;+https://webmaster.petalsearch.com/site/petalbot)').kind).toBe('other');
    expect(blockedBots()).not.toContain('bad token!');
  });

  it('exempts the policy files and the legal pages in every language', () => {
    for (const p of ['/robots.txt', '/.well-known/ai.txt', '/.well-known/tdmrep.json', '/llms.txt', '/impressum', '/de/impressum', '/privacy', '/uk/agb', '/legal/terms/1.0']) {
      expect(isExemptPath(p), p).toBe(true);
    }
    for (const p of ['/', '/jobs', '/de/visas/x', '/api/public/content', '/impressum-x', '/assets/a.js']) expect(isExemptPath(p), p).toBe(false);
  });
});

describe('honeypot bans and page rate limit', () => {
  it('bans an IP for 24 hours, then forgets it', () => {
    const t0 = 1_000_000;
    banIp('::ffff:203.0.113.7', t0);
    expect(isBanned('203.0.113.7', t0 + 1000)).toBe(true);
    expect(isBanned('203.0.113.8', t0 + 1000)).toBe(false);
    expect(isBanned('203.0.113.7', t0 + BAN_TTL_MS + 1)).toBe(false);
  });

  it('page verdict: 403 for banned IPs and AI bots, never for allowed search bots or legal pages', () => {
    const t0 = 2_000_000;
    banIp('198.51.100.1', t0);
    expect(pageVerdict('198.51.100.1', UA.chrome, '/jobs', t0 + 1)).toBe('403');
    expect(pageVerdict('198.51.100.1', UA.googlebot, '/jobs', t0 + 1)).toBe('');
    expect(pageVerdict('198.51.100.1', UA.chrome, '/de/impressum', t0 + 1)).toBe('');
    expect(pageVerdict('198.51.100.2', UA.gptbot, '/', t0 + 1)).toBe('403');
    expect(pageVerdict(undefined, UA.chrome, '/', t0 + 1)).toBe('');
  });

  it('page verdict: 429 above 300 pages per 5 minutes per IP, reset in the next window', () => {
    const t0 = 3_000_000;
    for (let i = 0; i < 300; i++) expect(pageVerdict('192.0.2.5', UA.chrome, '/jobs', t0 + i)).toBe('');
    expect(pageVerdict('192.0.2.5', UA.chrome, '/jobs', t0 + 400)).toBe('429');
    expect(pageVerdict('192.0.2.6', UA.chrome, '/jobs', t0 + 400)).toBe('');
    expect(pageVerdict('192.0.2.5', UA.chrome, '/jobs', t0 + PAGE_WINDOW_MS + 1)).toBe('');
  });
});

/** Directives of the robots.txt group that names `agent` (or the * group). */
const groupOf = (robots: string, agent: string) => {
  const groups = robots.split(/\n\s*\n/);
  return groups.find((g) => g.split('\n').some((l) => l.toLowerCase() === `user-agent: ${agent.toLowerCase()}`)) ?? '';
};

describe('robots.txt, ai.txt, llms.txt and TDM files', () => {
  it('robots.txt: training bots get Disallow: /, everyone else the * group with the trap disallowed', () => {
    const robots = renderRobots();
    for (const b of BLOCKED_AI_BOTS) expect(groupOf(robots, b), b).toMatch(/^Disallow: \/$/m);
    const star = groupOf(robots, '*');
    expect(star).toContain('Allow: /\n');
    expect(star.split('\n')).toContain(`Disallow: ${TRAP_PREFIX}`);
    expect(TRAP_PATH.startsWith(TRAP_PREFIX)).toBe(true);
    for (const allowed of ['Googlebot', 'OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Claude-SearchBot', 'Claude-User']) {
      expect(robots, allowed).not.toMatch(new RegExp(`^User-agent: ${allowed}$`, 'mi'));
    }
  });

  it('ai.txt and llms.txt state the licence: citation yes, training no', () => {
    const ai = renderAiTxt();
    expect(ai).toContain('Training: disallowed');
    expect(ai).toContain('Citation: allowed');
    expect(ai).toContain('User-Agent: GPTBot');
    const llms = renderLlms({ settings: {}, faqs: [], visas: [], services: [], posts: [], jobs: [], guides: [] } as never, false);
    expect(llms).toContain('## Licence');
    expect(llms).toMatch(/training .* AI/i);
  });

  it('tdmrep.json reserves TDM rights for every path', () => {
    expect(buildTdmRep()).toEqual([expect.objectContaining({ location: '/*', 'tdm-reservation': 1 })]);
  });
});

describe('deploy/Caddyfile @aibots', () => {
  const caddy = fs.readFileSync(path.join(root, 'deploy/Caddyfile'), 'utf8');

  it('blocks exactly the code list', () => {
    const m = /header_regexp aibots User-Agent \(\?i\)\(([^)]+)\)/.exec(caddy);
    expect(m, 'Caddy @aibots regex').toBeTruthy();
    expect(m![1].split('|')).toEqual([...BLOCKED_AI_BOTS]);
  });

  it('serves the honeypot and TDM files from the API and sends the TDM header', () => {
    expect(caddy).toMatch(/@trap path \/__trap\/\*/);
    expect(caddy).toContain('/.well-known/tdmrep.json');
    expect(caddy).toMatch(/header tdm-reservation "1"/);
    expect(caddy).toMatch(/X-Robots-Tag "noai, noimageai"/);
  });
});
