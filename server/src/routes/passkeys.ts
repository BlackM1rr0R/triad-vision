import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError, badRequest, conflict, limiter, notFound, parse } from '../lib/http.js';
import { audit } from '../lib/audit.js';
import { recordLoginSuccessAsync as recordLoginSuccess } from '../lib/loginGuard.js';
import { partnerContractAllowsLogin } from '../lib/loginSecurity/index.js';
import { isImpersonating } from '../lib/privacy/impersonationContext.js';
import {
  authenticationOptions,
  cleanName,
  finishAuthentication,
  finishRegistration,
  listPasskeys,
  passkeyView,
  registrationOptions,
} from '../lib/passkeys/index.js';
import { startSession } from './auth.js';

/**
 * Passkeys (WebAuthn) — mounted at /api/auth/passkeys (design: lib/passkeys):
 *
 *   GET    /                    own passkeys (name, created, last used; never key material)
 *   POST   /register/options    { password }                 → { options, token }   (password asked again)
 *   POST   /register/verify     { token, response, name? }   → { passkey }
 *   PATCH  /:id                 { name }                      rename
 *   DELETE /:id                 { password }                  remove (password asked again)
 *   POST   /login/options                                     → { options, token }   (discoverable, user verification required)
 *   POST   /login/verify        { token, response }           → same body as POST /api/auth/login (session started;
 *                                                                for STAFF+ the session counts as 2FA)
 */
export const passkeysRouter = Router();

/** Sign-in per IP: a person needs one or two tries; automated guessing is pointless (signatures) but bounded anyway. */
const loginLimiter = limiter({ windowMs: 15 * 60 * 1000, limit: 30, skip: () => config.isTest });
/** Account management per account. */
const manageLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => (req.user ? `u:${req.user.id}` : `ip:${req.ip}`),
  skip: () => config.isTest,
});

const password = z.string().min(1).max(128);
const token = z.string().min(20).max(2000);
/** The browser's JSON (base64url fields); the library validates the content. */
const credentialJson = z
  .object({ id: z.string().min(1).max(1024), rawId: z.string().min(1).max(1024), type: z.literal('public-key'), response: z.record(z.unknown()) })
  .passthrough();

const checkPassword = async (userId: string, raw: string, action: string, req: Parameters<typeof audit>[0]) => {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await bcrypt.compare(raw, u.passwordHash))) {
    await audit(req, action, `user:${u.id}`, { reason: 'password' });
    throw new HttpError(400, 'WRONG_PASSWORD');
  }
  return u;
};

const noImpersonation = () => {
  if (isImpersonating()) throw new HttpError(403, 'IMPERSONATION_READ_ONLY');
};

passkeysRouter.get('/', requireAuth, async (req, res) => {
  const items = await listPasskeys(req.user!.id);
  res.json({ items: items.map(passkeyView) });
});

passkeysRouter.post('/register/options', manageLimiter, requireAuth, async (req, res) => {
  noImpersonation();
  const body = parse(z.object({ password }), req.body ?? {});
  const u = await checkPassword(req.user!.id, body.password, 'PASSKEY_REGISTER_FAILED', req);
  const r = await registrationOptions(u);
  if (!r.ok) throw conflict(r.code);
  res.json({ options: r.options, token: r.token });
});

passkeysRouter.post('/register/verify', manageLimiter, requireAuth, async (req, res) => {
  noImpersonation();
  const body = parse(z.object({ token, response: credentialJson, name: z.string().max(200).optional() }), req.body ?? {});
  const r = await finishRegistration(req.user!.id, body.token, body.response as unknown as RegistrationResponseJSON, body.name);
  if (!r.ok) {
    await audit(req, 'PASSKEY_REGISTER_FAILED', `user:${req.user!.id}`, { reason: r.code });
    throw badRequest(r.code);
  }
  await audit(req, 'PASSKEY_REGISTERED', `user:${req.user!.id}`, { passkeyId: r.passkey.id, name: r.passkey.name, deviceType: r.passkey.deviceType });
  res.status(201).json({ passkey: passkeyView(r.passkey) });
});

const ownPasskey = async (userId: string, id: string) => {
  const p = await prisma.passkeyCredential.findUnique({ where: { id } });
  if (!p || p.userId !== userId) throw notFound('PASSKEY_NOT_FOUND');
  return p;
};

passkeysRouter.patch('/:id', manageLimiter, requireAuth, async (req, res) => {
  noImpersonation();
  const body = parse(z.object({ name: z.string().min(1).max(200) }), req.body ?? {});
  const p = await ownPasskey(req.user!.id, String(req.params.id));
  const updated = await prisma.passkeyCredential.update({ where: { id: p.id }, data: { name: cleanName(body.name, p.name) } });
  res.json({ passkey: passkeyView(updated) });
});

passkeysRouter.delete('/:id', manageLimiter, requireAuth, async (req, res) => {
  noImpersonation();
  const body = parse(z.object({ password }), req.body ?? {});
  const p = await ownPasskey(req.user!.id, String(req.params.id));
  await checkPassword(req.user!.id, body.password, 'PASSKEY_REMOVE_FAILED', req);
  await prisma.passkeyCredential.delete({ where: { id: p.id } });
  await audit(req, 'PASSKEY_REMOVED', `user:${req.user!.id}`, { passkeyId: p.id, name: p.name });
  res.json({ ok: true });
});

// ─── Sign-in ────────────────────────────────────────────────────────────

passkeysRouter.post('/login/options', loginLimiter, async (_req, res) => {
  res.json(await authenticationOptions());
});

passkeysRouter.post('/login/verify', loginLimiter, async (req, res) => {
  const body = parse(z.object({ token, response: credentialJson }), req.body ?? {});
  const r = await finishAuthentication(body.token, body.response as unknown as AuthenticationResponseJSON);
  if (!r.ok) {
    await audit({ user: undefined, ip: req.ip }, 'LOGIN_PASSKEY_FAILED', r.userId ? `user:${r.userId}` : undefined, { reason: r.code });
    throw new HttpError(401, r.code === 'PASSKEY_CHALLENGE_INVALID' ? r.code : 'PASSKEY_INVALID');
  }
  const user = await prisma.user.findUnique({ where: { id: r.userId } });
  if (!user || !user.isActive) {
    await audit({ user: undefined, ip: req.ip }, 'LOGIN_PASSKEY_FAILED', `user:${r.userId}`, { reason: 'inactive' });
    throw new HttpError(401, 'PASSKEY_INVALID');
  }
  if (!(await partnerContractAllowsLogin(user))) {
    await audit({ user: undefined, ip: req.ip }, 'LOGIN_REFUSED_CONTRACT', `user:${user.id}`);
    throw new HttpError(403, 'PARTNER_CONTRACT_INACTIVE');
  }
  await recordLoginSuccess(user.email);
  await audit({ user: undefined, ip: req.ip }, 'LOGIN_PASSKEY', `user:${user.id}`, { passkeyId: r.passkeyId });
  res.json(await startSession(req, res, user, { authMethod: 'passkey' }));
});
