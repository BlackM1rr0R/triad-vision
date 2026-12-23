import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { audit } from '../lib/audit.js';
import { limiter, parse } from '../lib/http.js';
import { requireRole } from '../middleware/auth.js';
import { currentSession, endSession, joinSession, listWaiting, relaySignal, sessionView, startSession } from '../lib/screenHelp/service.js';

/**
 * "Ekranımı göstər" live screen-share help (lib/screenHelp). The video is peer to peer (WebRTC); the API only keeps the
 * session row and relays offer / answer / ICE through the realtime bus (event help.signal), never storing them.
 *
 * Client (mounted at /api/account/help-sessions, CLIENT only):
 *   GET  /current         own open session or { session: null }
 *   POST /                { caseId? } → start (or return the open one); blocked in "view as client" by the DB guard
 *   POST /:id/signal      { type: offer | candidate | end, data }
 *   POST /:id/end
 * Staff (mounted at /api/admin/screen-help; STAFF+ with "cases" permission + case scope via routeMap / lib/access):
 *   GET  /                waiting sessions inside the staff member's case scope + own active ones
 *   POST /:id/join        take a waiting session (403 OUT_OF_SCOPE outside the scope)
 *   POST /:id/signal      { type: answer | candidate | end, data }
 *   POST /:id/end
 */
const signalLimiter = limiter({ windowMs: 60 * 1000, limit: 240, skip: () => config.isTest });
const startLimiter = limiter({ windowMs: 60 * 60 * 1000, limit: 20, skip: () => config.isTest });
const startSchema = z.object({ caseId: z.string().min(1).max(40).optional() });

export const accountHelpSessionsRouter = Router();
accountHelpSessionsRouter.use(requireRole('CLIENT'));

accountHelpSessionsRouter.get('/current', async (req, res) => {
  const s = await currentSession(req.user!.id);
  res.set('Cache-Control', 'no-store').json({ session: s ? sessionView(s) : null });
});

accountHelpSessionsRouter.post('/', startLimiter, async (req, res) => {
  const body = parse(startSchema, req.body ?? {});
  const { session, created } = await startSession(req.user!.id, body.caseId ?? null);
  if (created) await audit(req, 'HELP_SESSION_START', session.id, { caseId: session.caseId });
  res.status(created ? 201 : 200).json({ session: sessionView(session) });
});

accountHelpSessionsRouter.post('/:id/signal', signalLimiter, async (req, res) => {
  res.json(await relaySignal(req.user!.id, String(req.params.id), req.body));
});

accountHelpSessionsRouter.post('/:id/end', async (req, res) => {
  const s = await endSession(req.user!.id, String(req.params.id));
  res.json({ ok: true, status: s.status });
});

export const adminScreenHelpRouter = Router();

adminScreenHelpRouter.get('/', async (req, res) => {
  res.set('Cache-Control', 'no-store').json(await listWaiting(req.user!));
});

adminScreenHelpRouter.post('/:id/join', async (req, res) => {
  const s = await joinSession(req.user!, String(req.params.id));
  await audit(req, 'HELP_SESSION_JOIN', s.id, { clientId: s.clientId });
  res.json({ session: sessionView(s) });
});

adminScreenHelpRouter.post('/:id/signal', signalLimiter, async (req, res) => {
  res.json(await relaySignal(req.user!.id, String(req.params.id), req.body));
});

adminScreenHelpRouter.post('/:id/end', async (req, res) => {
  const id = String(req.params.id);
  const s = await endSession(req.user!.id, id);
  await audit(req, 'HELP_SESSION_END', id);
  res.json({ ok: true, status: s.status });
});
