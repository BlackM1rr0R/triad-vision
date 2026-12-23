import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { badRequest, limiter, notFound, parse } from '../lib/http.js';
import { parsePhone } from '../lib/phone.js';
import { cleanFirstName } from '../lib/walkInQueue/logic.js';
import { createTicket, leaveTicket, ticketView } from '../lib/walkInQueue/service.js';

/**
 * Walk-in queue, visitor side (mounted at /api/visit; no login needed, a logged-in CLIENT is recognised):
 *   POST /tickets           { firstName, phone, website? } → today's ticket { token, number, ... } (website = honeypot)
 *   GET  /tickets/:token    own position + estimated wait (polled by the page)
 *   POST /tickets/:token/leave   leave the queue
 * The ticket secret is only in the visitor's browser; the database holds its sha256.
 */
export const visitRouter = Router();

const createLimiter = limiter({ windowMs: 60 * 60 * 1000, limit: 12, skip: () => config.isTest });
const readLimiter = limiter({ windowMs: 60 * 1000, limit: 90, skip: () => config.isTest });

const bodySchema = z.object({
  firstName: z.string().trim().max(60).optional(),
  phone: z.string().trim().max(40).optional(),
  website: z.string().max(200).optional(), // honeypot: real visitors never see this field
});

visitRouter.post('/tickets', createLimiter, async (req, res) => {
  const body = parse(bodySchema, req.body ?? {});
  if (body.website) {
    // A bot filled the hidden field: pretend it worked, store nothing.
    res.status(201).json({ token: crypto.randomBytes(32).toString('base64url'), number: 1, status: 'WAITING', ahead: 0, waitMinutes: 0, minutesEach: 0 });
    return;
  }
  const me = req.user?.role === 'CLIENT' ? await prisma.user.findUnique({ where: { id: req.user.id }, select: { id: true, firstName: true, phone: true } }) : null;
  const firstName = cleanFirstName(body.firstName || me?.firstName || '');
  const parsedPhone = parsePhone(body.phone || me?.phone || '', { country: 'AZ' });
  if (!firstName) throw badRequest('FIRST_NAME_REQUIRED');
  if (!parsedPhone.ok) throw badRequest('INVALID_PHONE');
  const { token, ticket } = await createTicket({ firstName, phone: parsedPhone.value, userId: me?.id ?? null });
  const view = await ticketView(token);
  res.status(201).json({ token, ...view, number: ticket.number });
});

visitRouter.get('/tickets/:token', readLimiter, async (req, res) => {
  const view = await ticketView(String(req.params.token));
  if (!view) throw notFound('TICKET_NOT_FOUND');
  res.set('Cache-Control', 'no-store').json(view);
});

visitRouter.post('/tickets/:token/leave', readLimiter, async (req, res) => {
  if (!(await leaveTicket(String(req.params.token)))) throw notFound('TICKET_NOT_FOUND');
  res.json({ ok: true });
});
