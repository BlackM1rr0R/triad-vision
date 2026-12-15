import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Security headers of the public site (deploy/Caddyfile). The API sets its own (helmet in src/app.ts, covered by
 * tests/e2e/auth.test.ts). docs/security-review-2026-12.md explains each one.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const caddy = readFileSync(path.resolve(here, '../../../deploy/Caddyfile'), 'utf8').replace(/\r\n/g, '\n');

const siteBlock = /\n\{\$SITE_DOMAIN\} \{\n([\s\S]*?)\n\}/.exec(caddy)?.[1] ?? '';
const headerBlock = /\n\theader \{\n([\s\S]*?)\n\t\}/.exec(siteBlock)?.[1] ?? '';
const cspOf = (snippet: string) => new RegExp(`\\(${snippet}\\) \\{\\n\\theader Content-Security-Policy "([^"]+)"`).exec(caddy)?.[1] ?? '';
const directives = (csp: string) => Object.fromEntries(csp.split(';').map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));

describe('site security headers (deploy/Caddyfile)', () => {
  it('has the main site block and its header block', () => {
    expect(siteBlock).not.toBe('');
    expect(headerBlock).not.toBe('');
  });

  it('HSTS: two years, subdomains, preload-ready', () => {
    const hsts = /Strict-Transport-Security "([^"]+)"/.exec(headerBlock)?.[1] ?? '';
    const maxAge = Number(/max-age=(\d+)/.exec(hsts)?.[1]);
    expect(maxAge).toBeGreaterThanOrEqual(31536000);
    expect(hsts).toContain('includeSubDomains');
    expect(hsts).toContain('preload');
  });

  it('nosniff, strict referrer, COOP, a minimal Permissions-Policy and no server banner', () => {
    expect(headerBlock).toMatch(/X-Content-Type-Options nosniff/);
    expect(headerBlock).toMatch(/Referrer-Policy strict-origin-when-cross-origin/);
    expect(headerBlock).toMatch(/Cross-Origin-Opener-Policy same-origin/);
    expect(headerBlock).toMatch(/^\t\t-Server$/m);
    expect(headerBlock).toMatch(/^\t\t-X-Powered-By$/m);
    const pp = /Permissions-Policy "([^"]+)"/.exec(headerBlock)?.[1] ?? '';
    for (const off of ['geolocation=()', 'payment=()', 'usb=()', 'browsing-topics=()']) expect(pp).toContain(off);
  });

  it('clickjacking: X-Frame-Options DENY everywhere except /embed/*', () => {
    expect(siteBlock).toMatch(/@framedeny not path_regexp framedeny \^\(\/\(de\|en\|ru\|tr\|uk\)\)\?\/embed\//);
    expect(siteBlock).toMatch(/header @framedeny X-Frame-Options DENY/);
  });

  it.each(['spa_csp', 'embed_csp'])('%s: scripts only from self / hashes / the listed hosts, no inline handlers, no plugins', (name) => {
    const d = directives(cspOf(name));
    expect(d['script-src']).toBeDefined();
    expect(d['script-src']).not.toContain("'unsafe-inline'");
    expect(d['script-src']).not.toContain("'unsafe-eval'");
    expect(d['script-src']).not.toContain('*');
    expect(d['object-src']).toEqual(["'none'"]);
    expect(d['base-uri']).toEqual(["'self'"]);
    expect(d['form-action']).toEqual(["'self'"]);
    expect(d['default-src']).toEqual(["'self'"]);
  });

  it('only the embeddable widgets may be framed by other sites', () => {
    expect(directives(cspOf('spa_csp'))['frame-ancestors']).toEqual(["'none'"]);
    expect(directives(cspOf('embed_csp'))['frame-ancestors']).toEqual(['*']);
    // The embed policy is used by the /embed/* handler only.
    const uses = [...caddy.matchAll(/import embed_csp/g)];
    expect(uses).toHaveLength(1);
    expect(caddy).toMatch(/@embed path_regexp embed \^\(\/\(de\|en\|ru\|tr\|uk\)\)\?\/embed\/\[\^\/\]\+\$\n\thandle @embed \{\n\t\timport embed_csp/);
  });
});
