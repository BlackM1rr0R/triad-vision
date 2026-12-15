# Təhlükəsizlik yoxlaması / Security review — 2026-12

Scope: HTTP headers, auth/session, authorization (IDOR, mass assignment, rate limits), uploads, injection/SSRF/XSS,
secrets/dependencies, data protection. Code only. The production server was not touched.

## Qısa xülasə (AZ)

Sistem ümumən yaxşı qorunur. Sessiyalar serverdə saxlanılır və hər girişdə yenisi yaradılır. Cookie
`HttpOnly`, `SameSite=Lax` və `Secure`-dur. CSRF Origin / Sec-Fetch-Site ilə yoxlanılır. Hesab üzrə kilid və IP
limiti var. Staff üçün 2FA məcburidir. Fayllar məzmuna görə yoxlanılır və şəxsi fayllar statik verilmir. Kritik
boşluq tapılmadı. Düzəldilənlər: zəif/sızmış şifrələr artıq qəbul edilmir, şifrə bərpası e-poçtu hesab üzrə
saatda 3-lə məhdudlaşdı, "Vizalar" ixracı audit jurnalına yazılır. HSTS preload hazırdır, Permissions-Policy
sərtləşdi və daxil olmuş istifadəçinin cavablarına CORP qoyuldu. Asılılıqlardakı təhlükəli versiyalar
yeniləndi. Sahibin etməli olduqları aşağıda "Sahib / infrastruktur" bölməsindədir.

## Findings and fixes

| Sev. | Finding | Status |
|---|---|---|
| High | Dependencies (`npm audit --omit=dev`): multer DoS, react-router SSR DoS + prototype pollution, body-parser DoS, follow-redirects credential leak, nodemailer address-parser recipient injection, qs DoS | **Fixed**: lockfile updated within the existing ranges (multer 2.5.0, react-router(-dom) 7.18.7, body-parser 2.4.0, follow-redirects 1.16.3, nodemailer 10.6.7, mailparser 3.15.5, qs 6.17.2) |
| High | `sharp` 0.34.4: libvips / libheif / librsvg CVEs. It processes uploaded images | **Open**: 0.35.x is a semver-major change for 0.x. Upgrade it in a separate PR and check the Docker image and the visual baselines |
| Medium | Any password that passed "8+ chars, letter + digit" was accepted (`Password123`, `Baku2026`, `P@ssw0rd`) | **Fixed**: `lib/passwordPolicy.ts` has a local breached/common list, leet normalisation and trivial patterns. It applies to every new password (register, reset, change, company, admin-created) and reports the existing code `PASSWORD_TOO_WEAK`. Existing passwords keep working. Test: `tests/unit/passwordPolicy.test.ts` |
| Medium | `/forgot-password` was limited per IP only, so rotating IPs could flood one mailbox and hurt sender reputation | **Fixed**: at most 3 reset links per account per hour, with the same answer either way (no enumeration). e2e: `account.test.ts` |
| Medium | "Vizalar" CSV/XLSX export (client names + visa data) was not audited | **Fixed**: `VISAS_EXPORTED` audit row (rows, format, filter). e2e: `visa-scan.test.ts` |
| Low | HSTS was 1 year without `preload` (Caddy) and 180 days on the API | **Fixed**: 2 years, `includeSubDomains; preload` in both |
| Low | Permissions-Policy was minimal | **Fixed**: serial, hid, bluetooth, midi, magnetometer, display-capture and browsing-topics switched off. Camera and microphone stay `self` (document photos, voice) |
| Low | API sent `CORP: cross-origin` for everything | **Fixed**: responses to a signed-in user send `same-site`. Anonymous responses (public images, OG cards, e-mail images) stay cross-origin on purpose |
| Low | `X-Powered-By` / `X-Permitted-Cross-Domain-Policies` at the edge | **Fixed**: removed / set to `none` in Caddy. Test: `tests/unit/securityHeaders.test.ts` |
| Low | `zod` 3.x memory exhaustion advisory (fixed only in 4.6.6), i18next DoS (client, major upgrade), exceljs → unzipper zip-slip (no extract-to-disk here) | **Open / accepted**: major upgrades only. Plan zod 4 and exceljs separately |
| Info | prisma CLI → effect / deepmerge-ts advisories | Build tooling only, not exposed at runtime |

### Verified, no change needed
- **CSP**: the site uses `script-src 'self' + sha256` (no `unsafe-inline`/`eval`), `object-src 'none'`,
  `frame-ancestors 'none'` and `X-Frame-Options DENY`. Only `/embed/*` may be framed. The API uses
  `default-src 'none'`. Private file previews use `sandbox`. Inline styles are still allowed (Tailwind/React
  `style=`), which is a low risk. A nonce-based CSP is not needed while no inline script exists.
- **Session**: server-side session rows and a new session at every login (no fixation). The role is re-read
  from the DB on every request. Logout revokes the session. A password reset revokes all sessions, and a password
  change revokes all other sessions.
- **Lockout / 2FA**: per-account lockout (`loginLockedFor`) plus a per-IP limiter. Login timing is constant
  (dummy bcrypt). TOTP is required for STAFF, ADMIN and SUPER_ADMIN.
- **CSRF**: cookie-auth state changes need `Sec-Fetch-Site: same-origin` or an allowed Origin/Referer. Bearer
  (mobile) is exempt by design.
- **IDOR**: client, company, partner and file routes are scoped by owner, company or partner, with staff+2FA for
  files. No confirmed issue. Admin routes are covered by `accessRouteMap`. Zod strips unknown keys, and no
  `data: req.body` was found.
- **Rate limits**: register, login, reset, callback, booking, lead forms, share links and public tools all have
  limiters.
- **Uploads**: magic-byte sniffing (`lib/fileCheck`), multer size limits, random stored names, `basename` on
  download, and `Content-Disposition` + `nosniff` + sandbox CSP. Public SVGs are served with
  `default-src 'none'`.
- **Injection / SSRF / redirects**: the only `$queryRawUnsafe` call uses internal table and column names. The
  image proxy allows listed hosts only with `redirect: manual`. Mail autoconfig blocks private IPs. Web push
  allows only known endpoints. Redirects go to admin-configured URLs. Guide markdown is escaped, and mail HTML
  is shown in an iframe with no `allow-scripts`.
- **Secrets**: no `.env` or key files are tracked, a pattern grep found nothing, and logs contain no
  passwords, tokens or passport numbers (mail log has recipient and subject only).

## Sahib / infrastruktur (owner actions)
1. **HSTS preload**: confirm every subdomain (www, autoconfig, autodiscover, mail.*) serves HTTPS, deploy, then
   submit at https://hstspreload.org. Removal from the list takes months.
2. **sharp 0.35.x** upgrade PR (uploaded-image CVEs). Then plan zod 4 / exceljs replacements.
3. **Firewall**: the host should accept 80/443 only from Cloudflare (`deploy/cloudflare-firewall.sh`), with SSH
   key-only access, ideally from known IPs. Check `ufw status` and SMTP/IMAP ports for Stalwart.
4. **Backups offsite**: `deploy/backup.sh` must copy encrypted dumps off the Linode, for example to object
   storage in another region. Test a restore quarterly (`backup-verify.sh`).
5. **Antivirus (optional)**: there is no ClamAV hook. On a 2 GB server, clamd is about 1 GB RAM. Consider it only
   with more memory or an external scan worker.
6. **Cookie prefix (optional)**: renaming `tv_session` to `__Host-tv_session` hardens it against subdomain
   cookie injection. It logs everyone out once, so plan it with a release.
7. Optional: add CSP `report-to` (reporting endpoint) to catch violations before tightening `style-src`.
