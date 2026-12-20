import express, { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { forbidden, limiter, notFound, parse } from '../lib/http.js';
import { visitorIdSchema } from '../lib/marketing/leadScoring.js';
import { maskEmail } from '../lib/newsletter/logic.js';
import { accountSubscriber, confirmSubscriber, findByToken, setAccountSubscription, subscribePublic, subscriberView, unsubscribeSubscriber } from '../lib/newsletter/service.js';

/**
 * Monthly newsletter — mounted at /api/newsletter (design: lib/newsletter/service.ts):
 *   POST /subscribe            { email, consent: true, lng, website (honeypot), visitorId? } → confirmation e-mail (double opt-in)
 *   POST /confirm              { token }   (the e-mail link opens /newsletter?action=confirm, which posts here)
 *   GET  /status?token=        masked address + state (the unsubscribe page)
 *   POST /unsubscribe          { token }   page button
 *   POST /unsubscribe/:token   RFC 8058 one-click (List-Unsubscribe-Post from the mail client)
 *   GET  /mine, PUT /mine { subscribed, lng? }   signed-in clients: the cabinet checkbox (account address, no opt-in mail)
 */
export const newsletterRouter = Router();

const subscribeLimiter = limiter({ windowMs: 60 * 60 * 1000, limit: 6, skip: () => config.isTest });
const tokenLimiter = limiter({ windowMs: 10 * 60 * 1000, limit: 40, skip: () => config.isTest });
const mineLimiter = limiter({ windowMs: 60 * 1000, limit: 30, skip: () => config.isTest });

const noStore = (res: Response) => res.setHeader('Cache-Control', 'no-store, private');
const token = z.string().min(12).max(120);

newsletterRouter.post('/subscribe', subscribeLimiter, async (req, res) => {
  noStore(res);
  const body = parse(
    z.object({
      email: z.string().trim().toLowerCase().email().max(190),
      consent: z.literal(true),
      lng: z.string().max(5).optional(),
      website: z.string().max(200).optional(), // honeypot
      visitorId: visitorIdSchema.optional().catch(undefined),
    }),
    req.body ?? {},
  );
  // Bots fill the hidden field: answer like a success, send nothing. The answer never tells whether the address was known.
  if (!body.website) await subscribePublic({ email: body.email, lng: body.lng, visitorId: body.visitorId });
  res.status(201).json({ ok: true });
});

const byToken = async (raw: unknown) => {
  const s = await findByToken(raw);
  if (!s) throw notFound('LINK_INVALID');
  return s;
};

const pageView = (s: Parameters<typeof subscriberView>[0]) => ({ ...subscriberView(s), email: maskEmail(s.email) });

newsletterRouter.post('/confirm', tokenLimiter, async (req, res) => {
  noStore(res);
  const body = parse(z.object({ token }), req.body ?? {});
  const s = await byToken(body.token);
  // A link of an address that unsubscribed later must not silently subscribe it again.
  if (s.unsubscribedAt && s.confirmedAt) {
    res.json({ subscriber: pageView(s) });
    return;
  }
  res.json({ subscriber: pageView(await confirmSubscriber(s, req)) });
});

newsletterRouter.get('/status', tokenLimiter, async (req, res) => {
  noStore(res);
  res.json({ subscriber: pageView(await byToken(req.query.token)) });
});

const unsubscribe = async (req: Request, res: Response, raw: unknown, source: string) => {
  noStore(res);
  const s = await unsubscribeSubscriber(await byToken(raw), source, req);
  res.json({ ok: true, subscriber: pageView(s) });
};

newsletterRouter.post('/unsubscribe', tokenLimiter, async (req, res) => {
  const body = parse(z.object({ token }), req.body ?? {});
  await unsubscribe(req, res, body.token, 'UNSUBSCRIBE');
});

// One-click POSTs arrive as application/x-www-form-urlencoded ("List-Unsubscribe=One-Click").
newsletterRouter.post('/unsubscribe/:token', tokenLimiter, express.urlencoded({ extended: false, limit: '2kb' }), async (req, res) => {
  await unsubscribe(req, res, String(req.params.token), 'ONE_CLICK');
});

// ─── Signed-in clients (cabinet checkbox) ───────────────────────────────

const requireClient = (req: Request) => {
  if (req.user?.role !== 'CLIENT') throw forbidden('CLIENTS_ONLY');
};

newsletterRouter.get('/mine', requireAuth, mineLimiter, async (req, res) => {
  noStore(res);
  requireClient(req);
  const s = await accountSubscriber(req.user!);
  res.json(s ? subscriberView(s) : { subscribed: false, pending: false, locale: req.user!.locale, confirmedAt: null, unsubscribedAt: null });
});

newsletterRouter.put('/mine', requireAuth, mineLimiter, async (req, res) => {
  noStore(res);
  requireClient(req);
  const body = parse(z.object({ subscribed: z.boolean(), lng: z.string().max(5).optional() }), req.body ?? {});
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id }, select: { id: true, email: true, locale: true } });
  const s = await setAccountSubscription(user, body.subscribed, body.lng, req);
  res.json(s ? subscriberView(s) : { subscribed: false, pending: false, locale: user.locale, confirmedAt: null, unsubscribedAt: null });
});
