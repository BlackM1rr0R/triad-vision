import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import type { PasskeyCredential, Prisma } from '@prisma/client';
import { config } from '../../config.js';
import { prisma } from '../../db.js';
import { brandSync } from '../brand/index.js';

/**
 * Passkeys (WebAuthn / FIDO2) — passwordless sign-in for every role (@simplewebauthn/server).
 *
 *  - Relying party: RP ID = WEBAUTHN_RP_ID (default: host of CLIENT_URL, e.g. triad-vision.de); accepted origins =
 *    WEBAUTHN_ORIGINS (comma list; default: the CORS / CSRF allow-list, config.allowedOrigins); RP name =
 *    WEBAUTHN_RP_NAME (default: the brand name).
 *  - Registration needs a signed-in session AND the account password again (a stolen session cookie alone cannot
 *    plant a passkey). Discoverable credentials, user verification REQUIRED (PIN / fingerprint / Face ID), attestation
 *    "none" (we do not need the authenticator model).
 *  - Sign-in: discoverable ("usernameless") request; the credential id finds the account. Because user verification
 *    is required, a passkey sign-in is phishing-resistant multi-factor authentication: for STAFF+ it satisfies the
 *    2FA gate (Session.authMethod = 'passkey', middleware/auth), for everyone it replaces password + code.
 *    Password + TOTP / recovery codes keep working unchanged (recovery when a device is lost).
 *  - Challenges: a short-lived signed token (HS256, audience tv-passkey) carrying the random challenge, single use
 *    (jti remembered in memory until it expires) — the same model as the 2FA login challenge.
 *  - Signature counter: stored per credential; the library refuses a counter that does not increase (cloned key),
 *    except authenticators that always report 0 (synced passkeys).
 */

export const MAX_PASSKEYS_PER_USER = 10;
export const CHALLENGE_TTL_SECONDS = 5 * 60;
const AUDIENCE = 'tv-passkey';

export const rpId = () => (process.env.WEBAUTHN_RP_ID ?? '').trim() || new URL(config.clientUrl).hostname;
export const expectedOrigins = () => {
  const own = (process.env.WEBAUTHN_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return own.length ? own : config.allowedOrigins;
};
export const rpName = () => (process.env.WEBAUTHN_RP_NAME ?? '').trim() || brandSync().name || 'Triad Vision';

// ─── Challenge tokens ───────────────────────────────────────────────────

type Purpose = 'reg' | 'auth';
interface ChallengePayload {
  typ: Purpose;
  ch: string;
  sub?: string;
  jti: string;
}

const used = new Map<string, number>();

const signChallenge = (typ: Purpose, challenge: string, userId?: string) => {
  const jti = crypto.randomBytes(16).toString('hex');
  return jwt.sign({ typ, ch: challenge, ...(userId ? { sub: userId } : {}) }, config.jwtSecret, {
    algorithm: 'HS256',
    audience: AUDIENCE,
    expiresIn: CHALLENGE_TTL_SECONDS,
    jwtid: jti,
  });
};

/** Reads (and spends) a challenge token: valid signature, purpose, not expired, never used before. */
export const takeChallenge = (token: unknown, typ: Purpose): ChallengePayload | null => {
  if (typeof token !== 'string' || token.length > 2000) return null;
  let p: Partial<ChallengePayload>;
  try {
    p = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'], audience: AUDIENCE }) as Partial<ChallengePayload>;
  } catch {
    return null;
  }
  if (p.typ !== typ || typeof p.ch !== 'string' || typeof p.jti !== 'string') return null;
  if (used.has(p.jti)) return null;
  used.set(p.jti, Date.now() + CHALLENGE_TTL_SECONDS * 1000);
  return p as ChallengePayload;
};

const sweep = () => {
  const now = Date.now();
  for (const [k, exp] of used) if (exp < now) used.delete(k);
};
if (!config.isTest) setInterval(sweep, 5 * 60 * 1000).unref();

/** Test hook. */
export const resetPasskeyState = () => used.clear();

// ─── Views ──────────────────────────────────────────────────────────────

const transportsOf = (raw: Prisma.JsonValue | null): string[] => (Array.isArray(raw) ? raw.filter((t): t is string => typeof t === 'string').slice(0, 8) : []);

/** What the owner sees in the security settings (never the public key). */
export const passkeyView = (p: PasskeyCredential) => ({
  id: p.id,
  name: p.name,
  createdAt: p.createdAt,
  lastUsedAt: p.lastUsedAt,
  deviceType: p.deviceType,
  backedUp: p.backedUp,
  transports: transportsOf(p.transports),
});

export const listPasskeys = (userId: string) => prisma.passkeyCredential.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });

export const hasPasskey = async (userId: string) => (await prisma.passkeyCredential.count({ where: { userId } })) > 0;

export const cleanName = (raw: unknown, fallback = 'Passkey') => {
  const s = typeof raw === 'string' ? raw.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 80) : '';
  return s || fallback;
};

// ─── Registration ───────────────────────────────────────────────────────

export const registrationOptions = async (user: { id: string; email: string; firstName: string; lastName: string }) => {
  const existing = await listPasskeys(user.id);
  if (existing.length >= MAX_PASSKEYS_PER_USER) return { ok: false as const, code: 'TOO_MANY_PASSKEYS' };
  const options = await generateRegistrationOptions({
    rpName: rpName(),
    rpID: rpId(),
    userName: user.email,
    userID: new Uint8Array(Buffer.from(user.id, 'utf8')),
    userDisplayName: `${user.firstName} ${user.lastName}`.trim().slice(0, 64) || user.email,
    attestationType: 'none',
    excludeCredentials: existing.map((c) => ({ id: c.credentialId, transports: transportsOf(c.transports) })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    timeout: CHALLENGE_TTL_SECONDS * 1000,
  });
  return { ok: true as const, options, token: signChallenge('reg', options.challenge, user.id) };
};

export type RegisterResult = { ok: true; passkey: PasskeyCredential } | { ok: false; code: string };

export const finishRegistration = async (userId: string, token: unknown, response: RegistrationResponseJSON, name: unknown): Promise<RegisterResult> => {
  const ch = takeChallenge(token, 'reg');
  if (!ch || ch.sub !== userId) return { ok: false, code: 'PASSKEY_CHALLENGE_INVALID' };
  if ((await prisma.passkeyCredential.count({ where: { userId } })) >= MAX_PASSKEYS_PER_USER) return { ok: false, code: 'TOO_MANY_PASSKEYS' };
  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: ch.ch,
      expectedOrigin: expectedOrigins(),
      expectedRPID: rpId(),
      requireUserVerification: true,
    });
  } catch {
    return { ok: false, code: 'PASSKEY_VERIFICATION_FAILED' };
  }
  if (!verification.verified) return { ok: false, code: 'PASSKEY_VERIFICATION_FAILED' };
  const info = verification.registrationInfo;
  const credentialId = info.credential.id;
  if (!credentialId || credentialId.length > 512) return { ok: false, code: 'PASSKEY_VERIFICATION_FAILED' };
  if (await prisma.passkeyCredential.findUnique({ where: { credentialId }, select: { id: true } })) return { ok: false, code: 'PASSKEY_ALREADY_REGISTERED' };
  const transports = (info.credential.transports ?? response.response.transports ?? []).filter((t) => typeof t === 'string').slice(0, 8);
  const passkey = await prisma.passkeyCredential.create({
    data: {
      userId,
      credentialId,
      publicKey: new Uint8Array(info.credential.publicKey),
      counter: BigInt(info.credential.counter ?? 0),
      transports,
      deviceType: info.credentialDeviceType,
      backedUp: info.credentialBackedUp,
      aaguid: info.aaguid?.slice(0, 40) ?? null,
      name: cleanName(name),
    },
  });
  return { ok: true, passkey };
};

// ─── Sign-in ────────────────────────────────────────────────────────────

export const authenticationOptions = async () => {
  const options = await generateAuthenticationOptions({
    rpID: rpId(),
    userVerification: 'required',
    timeout: CHALLENGE_TTL_SECONDS * 1000,
  });
  return { options, token: signChallenge('auth', options.challenge) };
};

export type AuthResult = { ok: true; userId: string; passkeyId: string } | { ok: false; code: string; userId?: string };

export const finishAuthentication = async (token: unknown, response: AuthenticationResponseJSON, now = new Date()): Promise<AuthResult> => {
  const ch = takeChallenge(token, 'auth');
  if (!ch) return { ok: false, code: 'PASSKEY_CHALLENGE_INVALID' };
  const credentialId = typeof response?.id === 'string' ? response.id : '';
  if (!credentialId || credentialId.length > 512) return { ok: false, code: 'PASSKEY_UNKNOWN' };
  const row = await prisma.passkeyCredential.findUnique({ where: { credentialId } });
  if (!row) return { ok: false, code: 'PASSKEY_UNKNOWN' };
  // A discoverable credential returns its user handle: it must be the account the credential is stored for.
  const handle = response.response?.userHandle;
  if (handle) {
    const decoded = Buffer.from(handle, 'base64url').toString('utf8');
    if (decoded !== row.userId) return { ok: false, code: 'PASSKEY_VERIFICATION_FAILED', userId: row.userId };
  }
  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: ch.ch,
      expectedOrigin: expectedOrigins(),
      expectedRPID: rpId(),
      credential: { id: row.credentialId, publicKey: new Uint8Array(row.publicKey), counter: Number(row.counter), transports: transportsOf(row.transports) },
      requireUserVerification: true,
    });
  } catch {
    return { ok: false, code: 'PASSKEY_VERIFICATION_FAILED', userId: row.userId };
  }
  if (!verification.verified || !verification.authenticationInfo.userVerified) return { ok: false, code: 'PASSKEY_VERIFICATION_FAILED', userId: row.userId };
  await prisma.passkeyCredential.update({
    where: { id: row.id },
    data: {
      counter: BigInt(verification.authenticationInfo.newCounter),
      backedUp: verification.authenticationInfo.credentialBackedUp,
      lastUsedAt: now,
    },
  });
  return { ok: true, userId: row.userId, passkeyId: row.id };
};

/** Account erasure / super admin 2FA reset. */
export const erasePasskeys = (userId: string, tx: Pick<typeof prisma, 'passkeyCredential'> = prisma) => tx.passkeyCredential.deleteMany({ where: { userId } });
