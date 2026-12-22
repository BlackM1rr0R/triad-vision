import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { HttpError } from '../lib/http.js';
import { loginPolicy, needsTwoFactorSetup, partnerContractAllowsLogin, sessionLifetimeFor } from '../lib/loginSecurity/index.js'; // Access Center → Login security

export const AUTH_COOKIE = 'tv_session';

export interface AuthUser {
  id: string;
  role: Role;
  email: string;
  firstName: string;
  lastName: string;
  locale: string;
  /** True once the user has completed TOTP enrollment (see the 2FA gate below). */
  twoFactorEnabled?: boolean;
  /** Login security (lib/loginSecurity): a non-staff user who must set up a second factor first. */
  twoFactorSetupRequired?: boolean;
  /** The session was signed in with a passkey (lib/passkeys). */
  passkeySession?: boolean;
}

export interface AuthSession {
  id: string;
  client: 'web' | 'mobile';
  expiresAt: Date;
}

/** Why a presented token was not accepted; surfaced as the 401 error code so the UI can explain. */
export type AuthFailure = 'SESSION_EXPIRED' | 'SESSION_REVOKED' | 'INVALID_TOKEN';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
      session?: AuthSession;
      authFailure?: AuthFailure;
      /** True when the session came from the cookie (CSRF checks apply) rather than a Bearer token. */
      cookieAuth?: boolean;
      /** Exact request bytes (set by the JSON parser) for webhook signature checks. */
      rawBody?: Buffer;
      /** A signed-in user who must set up 2FA first (lib/loginSecurity): outside /api/auth they count as anonymous. */
      twoFactorPending?: boolean;
    }
  }
}

// COMPANY (employer) sits at the client level: no staff powers. Client-only routes must check role === 'CLIENT'.
export const ROLE_RANK: Record<Role, number> = { CLIENT: 0, COMPANY: 0, AGENT: 0, STAFF: 1, ADMIN: 2, SUPER_ADMIN: 3 };
export const hasMinRole = (role: Role | undefined, min: Role) => role !== undefined && ROLE_RANK[role] >= ROLE_RANK[min];
export const isStaff = (user?: AuthUser) => hasMinRole(user?.role, 'STAFF');

/** Mobile apps can't rely on cookies, so they ask for the token in the response body. */
export const wantsBearerToken = (req: Request) => req.get('x-client') === 'mobile';

const sessionLifetime = (client: 'web' | 'mobile') => {
  const s = config.session;
  return client === 'mobile'
    ? { idleMs: s.mobileIdleDays * 24 * 60 * 60 * 1000, maxMs: s.mobileMaxDays * 24 * 60 * 60 * 1000 }
    : { idleMs: s.webIdleMinutes * 60 * 1000, maxMs: s.webMaxHours * 60 * 60 * 1000 };
};

/**
 * Country of a request when it came through Cloudflare (`cf-ipcountry`, ISO 3166-1 alpha-2). Without Cloudflare the
 * header is absent → null (no paid geo-IP). XX / T1 (unknown / Tor) are kept as Cloudflare sends them.
 */
export const cfCountry = (req: Pick<Request, 'get'>): string | null => {
  const v = req.get('cf-ipcountry')?.trim().toUpperCase();
  return v && /^[A-Z0-9]{2}$/.test(v) ? v : null;
};

/**
 * Creates a server-side session and returns the JWT that references it. The token is only a
 * pointer: revoking the session row invalidates the token immediately.
 */
export const issueSession = async (
  userId: string,
  meta: { client: 'web' | 'mobile'; ip?: string; userAgent?: string; authMethod?: 'passkey'; country?: string | null },
) => {
  // Lifetime per role / user (Access Center → Login security); without settings the server configuration.
  let { maxMs } = sessionLifetime(meta.client);
  try {
    const owner = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (owner) maxMs = sessionLifetimeFor(owner.role, userId, meta.client, await loginPolicy()).maxMs;
  } catch {
    // Settings unreadable: the server configuration (today's lifetime).
  }
  const expiresAt = new Date(Date.now() + maxMs);
  const session = await prisma.session.create({
    data: { userId, client: meta.client, ip: meta.ip ?? null, userAgent: meta.userAgent?.slice(0, 500) ?? null, country: meta.country ?? null, expiresAt, ...(meta.authMethod ? { authMethod: meta.authMethod } : {}) },
  });
  const token = jwt.sign({ sub: userId, sid: session.id }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: Math.floor(maxMs / 1000),
  });
  return { token, session, maxMs };
};

/** `maxMs`: the session's own lifetime (per role / user); default the server configuration. */
export const setSessionCookie = (res: Response, token: string, client: 'web' | 'mobile' = 'web', maxMs?: number) => {
  res.cookie(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd,
    path: '/',
    maxAge: maxMs && maxMs > 0 ? maxMs : sessionLifetime(client).maxMs,
  });
};

export const clearSessionCookie = (res: Response) => {
  res.clearCookie(AUTH_COOKIE, { httpOnly: true, sameSite: 'lax', secure: config.isProd, path: '/' });
};

export const revokeSession = (sessionId: string) =>
  prisma.session.updateMany({ where: { id: sessionId, revokedAt: null }, data: { revokedAt: new Date() } });

/** Revokes every live session of a user, optionally keeping the one making the request. */
export const revokeUserSessions = (userId: string, except?: string) =>
  prisma.session.updateMany({
    where: { userId, revokedAt: null, ...(except ? { id: { not: except } } : {}) },
    data: { revokedAt: new Date() },
  });

/** Deletes sessions that can never be used again (run periodically). */
export const purgeDeadSessions = () =>
  prisma.session.deleteMany({
    where: {
      OR: [{ expiresAt: { lt: new Date() } }, { revokedAt: { lt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } }],
    },
  });

const tokenFrom = (req: Request): { token: string; fromCookie: boolean } | undefined => {
  const header = req.get('authorization');
  if (header?.startsWith('Bearer ')) return { token: header.slice(7).trim(), fromCookie: false };
  const cookie = req.cookies?.[AUTH_COOKIE];
  return typeof cookie === 'string' && cookie ? { token: cookie, fromCookie: true } : undefined;
};

/** /api/auth/* (and /api/auth itself): reachable while a required 2FA set-up is pending. */
const isAuthPath = (url: string) => {
  const p = url.split('?')[0] ?? '';
  return p === '/api/auth' || p.startsWith('/api/auth/');
};

/** How often `lastSeenAt` is written back (every request would be a needless write per call). */
const TOUCH_INTERVAL_MS = 60 * 1000;

const SESSION_USER_SELECT = {
  id: true,
  role: true,
  email: true,
  firstName: true,
  lastName: true,
  locale: true,
  isActive: true,
  totpEnabledAt: true,
  emailOtpEnabledAt: true,
} as const;

/**
 * Attaches req.user/req.session when a valid, live session token is present. Never rejects by
 * itself; `requireAuth` turns a failure into a 401 with a specific code.
 */
export const loadUser = async (req: Request, _res: Response, next: NextFunction) => {
  const presented = tokenFrom(req);
  if (!presented) return next();

  let payload: { sub?: string; sid?: string };
  try {
    payload = jwt.verify(presented.token, config.jwtSecret, { algorithms: ['HS256'] }) as { sub?: string; sid?: string };
  } catch (err) {
    req.authFailure = (err as { name?: string }).name === 'TokenExpiredError' ? 'SESSION_EXPIRED' : 'INVALID_TOKEN';
    return next();
  }
  if (!payload.sid || !payload.sub) {
    req.authFailure = 'INVALID_TOKEN';
    return next();
  }

  try {
    // Runs on every authenticated request: only the user columns the checks below read (no Text / Json profile fields).
    const session = await prisma.session.findUnique({ where: { id: payload.sid }, include: { user: { select: SESSION_USER_SELECT } } });
    const now = Date.now();
    if (!session || session.userId !== payload.sub) {
      req.authFailure = 'INVALID_TOKEN';
      return next();
    }
    if (session.revokedAt) {
      req.authFailure = 'SESSION_REVOKED';
      return next();
    }
    if (session.expiresAt.getTime() <= now) {
      req.authFailure = 'SESSION_EXPIRED';
      return next();
    }
    // Idle timeout and maximum age per role / user (lib/loginSecurity; without settings the server configuration).
    const policy = await loginPolicy();
    const client = session.client === 'mobile' ? 'mobile' : 'web';
    const { idleMs, maxMs } = sessionLifetimeFor(session.user.role, session.user.id, client, policy);
    if (idleMs > 0 && now - session.lastSeenAt.getTime() > idleMs) {
      req.authFailure = 'SESSION_EXPIRED';
      await revokeSession(session.id);
      return next();
    }
    // A maximum age shortened after the session began applies to it as well.
    if (maxMs > 0 && session.createdAt instanceof Date && now - session.createdAt.getTime() > maxMs) {
      req.authFailure = 'SESSION_EXPIRED';
      await revokeSession(session.id);
      return next();
    }
    if (!session.user.isActive) {
      req.authFailure = 'SESSION_REVOKED';
      return next();
    }
    // Partner logins only while the partner's contract is active (when switched on).
    if (!(await partnerContractAllowsLogin(session.user, policy))) {
      req.authFailure = 'SESSION_REVOKED';
      await revokeSession(session.id);
      return next();
    }

    const passkeySession = session.authMethod === 'passkey';
    req.user = {
      id: session.user.id,
      role: session.user.role,
      email: session.user.email,
      firstName: session.user.firstName,
      lastName: session.user.lastName,
      locale: session.user.locale,
      // A passkey sign-in (user verification required, lib/passkeys) is phishing-resistant MFA: it satisfies the staff
      // 2FA gate and a required second factor of the Access Center for this session, even without TOTP.
      twoFactorEnabled: !!session.user.totpEnabledAt || passkeySession,
      ...(!passkeySession && needsTwoFactorSetup(session.user, policy) ? { twoFactorSetupRequired: true } : {}),
      ...(passkeySession ? { passkeySession: true } : {}),
    };
    req.session = { id: session.id, client: session.client === 'mobile' ? 'mobile' : 'web', expiresAt: session.expiresAt };
    req.cookieAuth = presented.fromCookie;

    // 2FA required by the Access Center but not set up yet (AGENT / COMPANY / CLIENT): only /api/auth (me, logout, 2FA set-up,
    // e-mail verification) sees the user; everywhere else the request is anonymous and protected routes answer 403
    // TWO_FACTOR_ENROLLMENT_REQUIRED (never 401, so the client does not log out). Staff keep their own gate below.
    if (req.user.twoFactorSetupRequired && !isAuthPath(req.originalUrl)) {
      req.user = undefined;
      req.session = undefined;
      req.cookieAuth = undefined;
      req.twoFactorPending = true;
      return next();
    }

    if (now - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
      // Best effort: a lost write only means the idle clock is slightly behind.
      void prisma.session
        .update({ where: { id: session.id }, data: { lastSeenAt: new Date(now) } })
        .catch(() => undefined);
    }
  } catch {
    // Database hiccup: treat as anonymous; protected routes answer 401 rather than 500.
    req.authFailure = 'INVALID_TOKEN';
  }
  next();
};

/** No user on a protected route: 403 while a required 2FA set-up is pending (see loadUser), else 401. */
const noUser = (req: Request) => (req.twoFactorPending ? new HttpError(403, 'TWO_FACTOR_ENROLLMENT_REQUIRED') : new HttpError(401, req.authFailure ?? 'UNAUTHENTICATED'));

export const requireAuth = (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) return next(noUser(req));
  next();
};

// ─── 2FA enrollment gate (legal & security stream) ─────────────────────
// Two-factor authentication is mandatory for staff roles. A staff member without completed TOTP
// enrollment can still log in, read /api/auth/me and enroll via /api/auth/2fa/*, but every route
// protected by a staff-level role check (all of /api/admin/* and /api/docs/*) answers
// 403 TWO_FACTOR_ENROLLMENT_REQUIRED until enrollment is finished.
const twoFactorGate = (req: Request) =>
  req.user && hasMinRole(req.user.role, 'STAFF') && !req.user.twoFactorEnabled
    ? new HttpError(403, 'TWO_FACTOR_ENROLLMENT_REQUIRED')
    : undefined;
// ─────────────────────────────────────────────────────────────────────────

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(noUser(req));
    if (!roles.includes(req.user.role)) return next(new HttpError(403, 'FORBIDDEN'));
    // 2FA gate: only when the check grants staff powers.
    if (roles.every((r) => hasMinRole(r, 'STAFF'))) {
      const gate = twoFactorGate(req);
      if (gate) return next(gate);
    }
    next();
  };

/** Allows the given role and every role above it (STAFF < ADMIN < SUPER_ADMIN). */
export const requireMinRole = (min: Role) => (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) return next(noUser(req));
  if (!hasMinRole(req.user.role, min)) return next(new HttpError(403, 'FORBIDDEN'));
  // 2FA gate: only when the check grants staff powers.
  if (hasMinRole(min, 'STAFF')) {
    const gate = twoFactorGate(req);
    if (gate) return next(gate);
  }
  next();
};

/**
 * CSRF defence in depth for cookie sessions: state-changing requests must come from an allowed
 * origin. Browsers always send Origin (or Sec-Fetch-Site) on cross-site POST/PUT/PATCH/DELETE;
 * Bearer-token clients (mobile) are not affected because a cookie is never attached to them.
 */
export const csrfGuard = (req: Request, _res: Response, next: NextFunction) => {
  if (!req.cookieAuth || ['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const fetchSite = req.get('sec-fetch-site');
  if (fetchSite === 'same-origin' || fetchSite === 'none') return next();
  const origin = req.get('origin') ?? (req.get('referer') ? safeOrigin(req.get('referer')!) : undefined);
  if (origin && config.allowedOrigins.includes(origin)) return next();
  next(new HttpError(403, 'CSRF_ORIGIN_REJECTED'));
};

const safeOrigin = (url: string) => {
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
};
