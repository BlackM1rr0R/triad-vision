import { createContext, lazy, Suspense, useContext, useEffect, useRef, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { api, onSessionLost, onTwoFactorRequired, setImpersonation, type ImpersonationState, type SessionLostReason } from './api';
import { isStaffRole, type Role, type SessionInfo, type User } from './types';
import { Spinner } from '@/components/ui/Spinner';
import { clearOffline } from './offlineDocs'; // offline documents (PWA cache) go on logout
import { clearChosenCase } from './caseContext'; // family switcher choice
import { clearAllDrafts } from './formDraft'; // in-progress form drafts
import { clearSharedActivity, IDLE_ACTIVITY_KEY, latestActivity, readSharedActivity, SHARED_WRITE_THROTTLE_MS, writeSharedActivity } from './idleSync'; // idle time shared by all tabs

interface AuthState {
  user: User | null;
  loading: boolean;
  setUser: (u: User | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

/** Security flags every user payload from the API carries (GET /auth/me, login, register). */
export interface SecurityFlags {
  emailVerified?: boolean;
  twoFactorEnabled?: boolean;
  /** Staff roles must use 2FA; until enrolled the admin API answers 403 TWO_FACTOR_ENROLLMENT_REQUIRED. */
  twoFactorRequired?: boolean;
  /** Candidates / employers: two-step login with a code sent by email. */
  emailOtpEnabled?: boolean;
  /** Partners / employers / clients for whom the Access Center requires 2FA but who have none yet: the portal shows the set-up. */
  twoFactorSetupNeeded?: boolean;
  /** Effective web idle timeout in minutes (Access Center or server setting; 0 = off); absent (older API) = the default. */
  sessionIdleMinutes?: number;
}
export const securityOf = (u: User | null | undefined): SecurityFlags => (u ?? {}) as SecurityFlags;
/** Staff member who still has to finish the 2FA enrollment wizard. */
export const needsTwoFactorEnrollment = (u: User | null | undefined) => {
  const s = securityOf(u);
  return !!u && isStaffRole(u.role) && !!s.twoFactorRequired && !s.twoFactorEnabled;
};
export const TWO_FACTOR_SETUP_PATH = '/admin/security';
/** Non-staff account that must set up a second factor before using its portal (Access Center › Login security). */
export const needsTwoFactorSetup = (u: User | null | undefined) => !!u && !isStaffRole(u.role) && !!securityOf(u).twoFactorSetupNeeded;
// Lazy: the gate renders the e-mail code card, which imports this module.
const TwoFactorSetupGate = lazy(() => import('@/components/auth/TwoFactorSetupGate'));

/** Answer of POST /auth/login when the account has 2FA: no session yet, only a short-lived challenge. */
export interface TwoFactorChallenge {
  twoFactorRequired: true;
  challenge: string;
  /** 'totp' = authenticator app; 'email' = a code was emailed (to the masked `email`). */
  method?: 'totp' | 'email';
  /** Other ways to finish this login ('email' = "send a code to my email instead"). */
  alternatives?: ('email' | 'recovery')[];
  email?: string;
  /** Email method: false when the send throttle kept us from mailing a fresh code. */
  emailSent?: boolean;
  /** Seconds until another code may be requested. */
  retryAfter?: number | null;
}
export const isTwoFactorChallenge = (d: unknown): d is TwoFactorChallenge =>
  !!d && typeof d === 'object' && (d as { twoFactorRequired?: unknown }).twoFactorRequired === true && typeof (d as { challenge?: unknown }).challenge === 'string';

/**
 * Logout: the client portal's device data goes — offline documents (Cache Storage, lib/offlineDocs) and the family
 * switcher's remembered case (lib/caseContext) and the in-progress form drafts (lib/formDraft).
 */
const forgetDevicePortalData = () => {
  void clearOffline().catch(() => undefined);
  clearChosenCase();
  clearAllDrafts();
  clearSharedActivity();
};

/** Query keys holding public CMS data that is safe to keep after logout. */
const PUBLIC_QUERY_KEYS = new Set(['content', 'posts', 'post', 'visa', 'service']);

/** Web sessions expire after this much inactivity (mirrors the server's idle timeout). */
const IDLE_LIMIT_MS = 30 * 60 * 1000;
/** A warning toast is shown this long before the idle logout. */
const IDLE_WARN_MS = 2 * 60 * 1000;
/** Activity events are sampled at most once per this interval. */
const ACTIVITY_THROTTLE_MS = 1000;
const ACTIVITY_EVENTS = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'] as const;

const SESSION_TOAST_ID = 'session-lost';
const IDLE_TOAST_ID = 'idle-warning';

/** Where to send the user back after logging in again: path + query + hash of the current page. */
export const currentHref = (loc: { pathname: string; search: string; hash: string }) => `${loc.pathname}${loc.search}${loc.hash}`;

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const qc = useQueryClient();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { data, isLoading } = useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      const d = (await api.get<{ user: User | null; session?: SessionInfo; impersonation?: ImpersonationState }>('/auth/me')).data;
      // "View as client": the portal renders as the viewed user, read-only (components/privacyTools).
      setImpersonation(d.user ? (d.impersonation ?? null) : null);
      return d.user;
    },
    staleTime: 5 * 60 * 1000,
  });

  const setUser = (u: User | null) => qc.setQueryData(['me'], u);
  const dropPrivateQueries = () =>
    qc.removeQueries({ predicate: (q) => !PUBLIC_QUERY_KEYS.has(String(q.queryKey[0])) && q.queryKey[0] !== 'me' });

  /**
   * Logs out instantly: the UI switches to "logged out" before the server round-trip, and only
   * private data is dropped (public site content stays cached, so the next page renders at once).
   */
  const logout = async () => {
    qc.setQueryData(['me'], null);
    dropPrivateQueries();
    forgetDevicePortalData();
    try {
      // This browser stops getting the user's push notifications (shared computers). Needs the session, so first.
      await import('./pwa').then((m) => m.forgetPush()).catch(() => undefined);
      await api.post('/auth/logout');
    } catch {
      // cookie is short-lived anyway; the UI is already logged out
    }
  };

  const user = data ?? null;

  // Mandatory 2FA for staff: until enrolled, every admin page leads to the enrollment wizard.
  const mustEnroll = needsTwoFactorEnrollment(user);
  useEffect(() => {
    const staffArea = location.pathname.startsWith('/admin') || location.pathname.startsWith('/workspace');
    if (mustEnroll && staffArea && location.pathname !== TWO_FACTOR_SETUP_PATH) {
      navigate(TWO_FACTOR_SETUP_PATH, { replace: true });
    }
  }, [mustEnroll, location.pathname, navigate]);

  // Latest values for the long-lived listeners below (they are registered once per login).
  const latest = useRef({ location, t, i18n, user });
  latest.current = { location, t, i18n, user };

  /** Translated "session ended" text; the admin panel is Azerbaijani-only regardless of the site language. */
  const sessionMessage = (key: 'sessionExpired' | 'sessionRevoked' | 'sessionInvalid' | 'idleWarning' | 'idleLoggedOut') => {
    const { location: loc, t: tr, i18n: i } = latest.current;
    return loc.pathname.startsWith('/admin') ? i.getFixedT('az')(`auth.${key}`) : tr(`auth.${key}`);
  };

  /** Drops the session on the client, tells the user once, and sends them to the login page. */
  const sessionLost = (reason: SessionLostReason | 'IDLE') => {
    const { location: loc } = latest.current;
    const wasLoggedIn = !!qc.getQueryData(['me']);
    qc.setQueryData(['me'], null);
    dropPrivateQueries();
    if (!wasLoggedIn) return;
    const key = reason === 'IDLE' ? 'idleLoggedOut' : reason === 'SESSION_REVOKED' ? 'sessionRevoked' : reason === 'INVALID_TOKEN' ? 'sessionInvalid' : 'sessionExpired';
    toast.dismiss(IDLE_TOAST_ID);
    toast.error(sessionMessage(key), { id: SESSION_TOAST_ID });
    if (loc.pathname !== '/login') navigate('/login', { replace: true, state: { from: currentHref(loc) } });
  };
  const sessionLostRef = useRef(sessionLost);
  sessionLostRef.current = sessionLost;

  // 401 on any protected request → the session is gone server-side.
  useEffect(() => {
    onSessionLost((reason) => sessionLostRef.current(reason));
    return () => onSessionLost(null);
  }, []);

  // 2FA switched on for this account mid-session (403 TWO_FACTOR_ENROLLMENT_REQUIRED): reload the user once, so
  // RequireAuth shows the set-up instead of generic errors. At most every 30 s (several requests fail together).
  useEffect(() => {
    let last = 0;
    onTwoFactorRequired(() => {
      const now = Date.now();
      if (now - last < 30_000) return;
      last = now;
      void qc.invalidateQueries({ queryKey: ['me'] });
    });
    return () => onTwoFactorRequired(null);
  }, [qc]);

  // Client-side idle logout: one timer, activity only updates a timestamp (no re-render per event). The timestamp is
  // shared by every tab of this login (lib/idleSync): a tab in the background never logs out while another one is used.
  const userId = user?.id;
  // Effective idle timeout of this account (the server sends it; 0 = off; absent = the default).
  const idleMinutes = securityOf(user).sessionIdleMinutes;
  useEffect(() => {
    if (!userId || idleMinutes === 0) return;
    const IDLE_LIMIT = idleMinutes && idleMinutes > 0 ? idleMinutes * 60 * 1000 : IDLE_LIMIT_MS;
    let lastActivity = Date.now();
    let lastSample = 0;
    let lastShared = 0;
    let warned = false;
    let timer = 0;

    const share = (at: number, force = false) => {
      if (!force && at - lastShared < SHARED_WRITE_THROTTLE_MS) return;
      lastShared = at;
      writeSharedActivity(userId, at);
    };
    /** Idle time of the whole browser: since the latest activity in any tab of this login. */
    const idleFor = () => Date.now() - latestActivity(lastActivity, readSharedActivity(userId));
    const unwarn = () => {
      warned = false;
      toast.dismiss(IDLE_TOAST_ID);
    };

    const schedule = () => {
      window.clearTimeout(timer);
      const next = (warned ? IDLE_LIMIT : IDLE_LIMIT - IDLE_WARN_MS) - idleFor();
      timer = window.setTimeout(tick, Math.max(next, 1000));
    };
    const tick = () => {
      const elapsed = idleFor();
      if (elapsed >= IDLE_LIMIT) {
        window.clearTimeout(timer);
        void api.post('/auth/logout').catch(() => undefined);
        forgetDevicePortalData(); // idle logout on a shared computer: offline documents go too
        sessionLostRef.current('IDLE');
        return;
      }
      if (elapsed >= IDLE_LIMIT - IDLE_WARN_MS && !warned) {
        warned = true;
        toast.warning(sessionMessage('idleWarning'), { id: IDLE_TOAST_ID, duration: IDLE_WARN_MS });
      } else if (warned && elapsed < IDLE_LIMIT - IDLE_WARN_MS) {
        unwarn(); // the user came back in another tab
      }
      schedule();
    };
    const onActivity = () => {
      const now = Date.now();
      if (now - lastSample < ACTIVITY_THROTTLE_MS) return;
      lastSample = now;
      lastActivity = now;
      share(now, warned);
      if (warned) {
        unwarn();
        schedule();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      // Timers are throttled in background tabs: re-check the clock first, then count the return as activity.
      if (idleFor() >= IDLE_LIMIT) tick();
      else onActivity();
    };
    // Activity in another tab: drop this tab's warning and plan the next check from the shared time.
    const onStorage = (e: StorageEvent) => {
      if (e.key !== IDLE_ACTIVITY_KEY) return;
      if (warned && idleFor() < IDLE_LIMIT - IDLE_WARN_MS) unwarn();
      schedule();
    };

    for (const ev of ACTIVITY_EVENTS) window.addEventListener(ev, onActivity, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('storage', onStorage);
    share(lastActivity, true);
    schedule();
    return () => {
      window.clearTimeout(timer);
      for (const ev of ACTIVITY_EVENTS) window.removeEventListener(ev, onActivity);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('storage', onStorage);
      toast.dismiss(IDLE_TOAST_ID);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, idleMinutes]);

  return (
    <AuthContext.Provider value={{ user, loading: isLoading, setUser, logout }}>{children}</AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
};

export const RequireAuth = ({ roles, children }: { roles?: Role[]; children: ReactNode }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <Spinner className="size-10 border-4 text-brand-600" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: currentHref(location) }} />;
  // Staff who land on a client-only page (or vice versa) go to their own area instead of a dead end.
  if (roles && !roles.includes(user.role)) return <Navigate to={landingAfterLogin(user.role)} replace />;
  // 2FA required by the Access Center but not set up: guided set-up instead of the portal (never a lock-out).
  if (needsTwoFactorSetup(user))
    return (
      <Suspense fallback={<div className="grid min-h-[60vh] place-items-center"><Spinner className="size-10 border-4 text-brand-600" /></div>}>
        <TwoFactorSetupGate />
      </Suspense>
    );
  return <>{children}</>;
};

/** Where a freshly logged-in user goes: back to the page they were bounced from, if it belongs to their area. */
export const landingAfterLogin = (role: Role, from?: unknown) => {
  const staff = isStaffRole(role);
  if (role === 'COMPANY') return typeof from === 'string' && (from === '/company' || from.startsWith('/company/')) ? from : '/company';
  // AGENT logins: referral partners use /partner, the agent programme /agent. The partner portal sends a
  // login without a partner link on to /agent (and the agent portal sends partner-only logins to /partner).
  if (role === 'AGENT') return typeof from === 'string' && /^\/(agent|partner)(\/|\?|$)/.test(from) ? from : '/partner';
  // Staff: /admin opens the own start page, "Bu gün" without a choice (pages/admin/AdminIndex).
  const home = staff ? '/admin' : '/account';
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//')) return home;
  const adminTarget = /^\/(admin|workspace)(\/|\?|$)/.test(from);
  if (staff) return adminTarget ? from : home;
  // Clients: other portals (employer, partner, agent) would only bounce them again.
  return adminTarget || /^\/(company|partner|agent)(\/|\?|$)/.test(from) ? home : from;
};
