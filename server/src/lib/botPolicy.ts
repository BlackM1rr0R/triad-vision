import type { NextFunction, Request, Response } from 'express';

/**
 * Crawler policy (owner decision): AI TRAINING / bulk-copy crawlers are refused, AI SEARCH / answer bots (they
 * cite the site with a link) and the normal search engines stay allowed.
 *
 * Enforced in three places that must agree (tests/unit/botPolicy.test.ts compares them):
 * - /robots.txt (lib/seo.ts renderRobots) and /.well-known/ai.txt (lib/geo.ts): Disallow: / for BLOCKED_AI_BOTS;
 * - deploy/Caddyfile @aibots: 403 for these user agents on every page, asset and API path (Caddy serves the pages);
 * - aiBotGuard below: the same 403 inside the API (defence in depth, dev server, direct API calls).
 * The robots.txt / ai.txt / TDM files and the legal pages stay readable for everyone (EXEMPT_PATH).
 *
 * Honeypot: a hidden, nofollow link (client Footer) points to TRAP_PATH, which robots.txt disallows. A client that
 * follows it ignored robots.txt and nofollow: its IP is refused for BAN_TTL_MS (in memory; a deploy clears it).
 * Allowed search bots are never banned. Logs carry counts only, never an IP or a user agent string.
 */

/** Training / scraping crawlers (robots.txt product tokens; matched case-insensitively as a substring of the UA). */
export const BLOCKED_AI_BOTS = [
  'GPTBot',
  'ClaudeBot',
  'anthropic-ai',
  'Claude-Web',
  'CCBot',
  'Google-Extended',
  'Applebot-Extended',
  'Bytespider',
  'Amazonbot',
  'Meta-ExternalAgent',
  'meta-externalagent',
  'FacebookBot',
  'Diffbot',
  'ImagesiftBot',
  'Omgilibot',
  'omgili',
  'cohere-ai',
  'cohere-training-data-crawler',
  'PetalBot',
  'Timpibot',
  'AI2Bot',
  'Ai2Bot-Dolma',
  'YouBot',
  'Scrapy',
  'img2dataset',
  'DataForSeoBot',
] as const;

/** Search engines and AI search / user-initiated fetchers: always allowed, never banned by the honeypot. */
export const ALLOWED_BOTS = [
  'Googlebot',
  'Bingbot',
  'Applebot',
  'DuckDuckBot',
  'YandexBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'PerplexityBot',
  'Perplexity-User',
  'Claude-SearchBot',
  'Claude-User',
] as const;

const csv = (raw: string | undefined) =>
  (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[A-Za-z0-9._-]{2,60}$/.test(s));

/**
 * Effective block list: BLOCKED_AI_BOTS + env AI_BOT_BLOCK_EXTRA, minus env AI_BOT_ALLOW (comma-separated tokens).
 * Keep deploy/Caddyfile @aibots in step when the code list changes (the env lists only affect the API layer
 * and robots.txt / ai.txt).
 */
export const blockedBots = (): string[] => {
  const allow = new Set(csv(process.env.AI_BOT_ALLOW).map((s) => s.toLowerCase()));
  const list = [...BLOCKED_AI_BOTS, ...csv(process.env.AI_BOT_BLOCK_EXTRA)].filter((t) => !allow.has(t.toLowerCase()));
  return [...new Set(list)];
};

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const uaPattern = (tokens: readonly string[]) => new RegExp(`(${tokens.map(escapeRe).join('|')})`, 'i');

export type UaClass = { kind: 'blocked'; bot: string } | { kind: 'allowed'; bot: string } | { kind: 'other' };

let blockedCache: { key: string; list: string[]; re: RegExp } | null = null;
const blockedMatcher = () => {
  const key = `${process.env.AI_BOT_BLOCK_EXTRA ?? ''}|${process.env.AI_BOT_ALLOW ?? ''}`;
  if (blockedCache?.key !== key) {
    const list = blockedBots();
    blockedCache = { key, list, re: uaPattern(list) };
  }
  return blockedCache;
};
const allowedRe = uaPattern(ALLOWED_BOTS);

/** Blocked first (no allowed token is a substring of a blocked one's real UA; Applebot-Extended is robots-only). */
export const classifyUserAgent = (ua: string | undefined | null): UaClass => {
  const s = (ua ?? '').slice(0, 512);
  if (!s) return { kind: 'other' };
  const { list, re } = blockedMatcher();
  const blocked = re.exec(s);
  if (blocked) return { kind: 'blocked', bot: list.find((t) => t.toLowerCase() === blocked[1].toLowerCase()) ?? blocked[1] };
  const allowed = allowedRe.exec(s);
  if (allowed) return { kind: 'allowed', bot: ALLOWED_BOTS.find((t) => t.toLowerCase() === allowed[1].toLowerCase()) ?? allowed[1] };
  return { kind: 'other' };
};

/** Paths every client may read: crawler policy files, TDM reservation, legal pages (any language prefix). */
const EXEMPT_RE =
  /^(?:\/robots\.txt|\/llms(?:-full)?\.txt|\/\.well-known\/(?:ai\.txt|tdmrep\.json|tdm-policy\.json)|(?:\/(?:de|en|ru|tr|uk))?\/(?:impressum|privacy|agb|terms|cookies|legal)(?:\/.*)?)$/;
export const isExemptPath = (path: string) => EXEMPT_RE.test(path);

/** Honeypot: robots.txt disallows the prefix, the hidden footer link points below it. */
export const TRAP_PREFIX = '/__trap/';
export const TRAP_PATH = `${TRAP_PREFIX}archive-index`;

export const BAN_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_BANS = 20_000;

/** Page views (HTML shell renders, counted by /__seo/status) per IP and window; above the limit → 429. */
export const PAGE_WINDOW_MS = 5 * 60 * 1000;
export const pageLimit = () => {
  const n = Number(process.env.PAGE_RATE_LIMIT);
  return Number.isInteger(n) && n > 0 ? n : 300;
};
const MAX_TRACKED = 50_000;

const bans = new Map<string, number>(); // ip → banned until (ms)
const pages = new Map<string, { start: number; count: number }>();
const counts = { blocked: new Map<string, number>(), trapHits: 0, banned403: 0, pageLimited: 0 };
let lastFlush = Date.now();

const prune = <V>(map: Map<string, V>, expired: (v: V) => boolean, max: number) => {
  if (map.size < max) return;
  for (const [k, v] of map) if (expired(v)) map.delete(k);
  // Still full (an attack from very many IPs): drop the oldest entries (Map keeps insertion order).
  for (const k of map.keys()) {
    if (map.size < max) break;
    map.delete(k);
  }
};

/** Counts only (no IPs, no UA strings), logged at most once an hour. */
const flushCounts = (now: number) => {
  if (now - lastFlush < 60 * 60 * 1000) return;
  lastFlush = now;
  const bots = [...counts.blocked].map(([b, n]) => `${b}=${n}`).join(', ');
  if (bots || counts.trapHits || counts.banned403 || counts.pageLimited) {
    console.info(`[bots] last hour: blocked AI bots {${bots}}, honeypot hits ${counts.trapHits}, banned-IP refusals ${counts.banned403}, page-rate 429s ${counts.pageLimited}, active bans ${bans.size}`);
  }
  counts.blocked.clear();
  counts.trapHits = 0;
  counts.banned403 = 0;
  counts.pageLimited = 0;
};

const normIp = (ip: string) => ip.trim().replace(/^::ffff:/, '').toLowerCase();

export const banIp = (ip: string, now = Date.now()) => {
  if (!ip) return;
  prune(bans, (until) => until <= now, MAX_BANS);
  bans.set(normIp(ip), now + BAN_TTL_MS);
};

export const isBanned = (ip: string | undefined, now = Date.now()) => {
  if (!ip) return false;
  const key = normIp(ip);
  const until = bans.get(key);
  if (until === undefined) return false;
  if (until <= now) {
    bans.delete(key);
    return false;
  }
  return true;
};

/** One page view of an IP; true when it is over the limit of the current window. */
export const notePageView = (ip: string, now = Date.now()) => {
  const key = normIp(ip);
  prune(pages, (w) => now - w.start >= PAGE_WINDOW_MS, MAX_TRACKED);
  const w = pages.get(key);
  if (!w || now - w.start >= PAGE_WINDOW_MS) {
    pages.delete(key);
    pages.set(key, { start: now, count: 1 });
    return false;
  }
  w.count += 1;
  return w.count > pageLimit();
};

/** Tests only. */
export const resetBotState = () => {
  bans.clear();
  pages.clear();
  counts.blocked.clear();
  counts.trapHits = counts.banned403 = counts.pageLimited = 0;
};

/**
 * Verdict for one HTML page render (the Caddy include /__seo/status, which gets the visitor's IP in
 * X-TV-Client-IP from Caddy): '403' banned IP or blocked AI bot, '429' too many pages, '' fine.
 */
export const pageVerdict = (ip: string | undefined, ua: string | undefined, path: string, now = Date.now()): '' | '403' | '429' => {
  flushCounts(now);
  if (isExemptPath(path)) return '';
  const cls = classifyUserAgent(ua);
  if (cls.kind === 'allowed') return '';
  if (cls.kind === 'blocked') {
    counts.blocked.set(cls.bot, (counts.blocked.get(cls.bot) ?? 0) + 1);
    return '403';
  }
  if (!ip) return '';
  if (isBanned(ip, now)) {
    counts.banned403 += 1;
    return '403';
  }
  if (notePageView(ip, now)) {
    counts.pageLimited += 1;
    return '429';
  }
  return '';
};

const refuse = (res: Response, status: 403 | 404) => {
  res.status(status);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.type('text/plain; charset=utf-8');
  res.send(
    status === 404
      ? 'Not found'
      : 'Forbidden: automated access for AI training, text and data mining or bulk copying is not permitted (§ 44b UrhG, Art. 4(3) Directive (EU) 2019/790). See /robots.txt and /.well-known/tdmrep.json.',
  );
};

/** API layer: 403 for blocked AI bots and honeypot-banned IPs (the policy files and legal pages stay open). */
export const aiBotGuard = (req: Request, res: Response, next: NextFunction) => {
  const now = Date.now();
  flushCounts(now);
  if (isExemptPath(req.path)) return next();
  // /__seo/* is Caddy's own sub-request for the page (it forwards the visitor's user agent): the page verdict is
  // given there as a status code ("403" / "429") by pageVerdict, so it must not be refused here with a text body.
  if (req.path.startsWith('/__seo/')) return next();
  const cls = classifyUserAgent(req.get('user-agent'));
  if (cls.kind === 'blocked') {
    counts.blocked.set(cls.bot, (counts.blocked.get(cls.bot) ?? 0) + 1);
    return refuse(res, 403);
  }
  if (cls.kind !== 'allowed' && !req.path.startsWith(TRAP_PREFIX) && isBanned(req.ip, now)) {
    counts.banned403 += 1;
    return refuse(res, 403);
  }
  next();
};

/** GET /__trap/* (Caddy forwards it): bans the caller's IP unless it is an allowed search bot. */
export const trapHandler = (req: Request, res: Response) => {
  const cls = classifyUserAgent(req.get('user-agent'));
  if (cls.kind === 'allowed') return refuse(res, 404);
  if (req.ip) banIp(req.ip);
  counts.trapHits += 1;
  return refuse(res, 403);
};
