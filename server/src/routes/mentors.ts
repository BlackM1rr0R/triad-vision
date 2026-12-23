import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { audit } from '../lib/audit.js';
import { limiter, parse } from '../lib/http.js';
import { requireRole } from '../middleware/auth.js';
import { BIO_MAX, CONTACT_KINDS, MESSAGE_MAX } from '../lib/mentors/logic.js';
import { browse, createRequest, incoming, myProfile, outgoing, respond, saveProfile } from '../lib/mentors/service.js';

/**
 * Mentor programme (lib/mentors) — mounted at /api/account/mentors (CLIENT only):
 *   GET  /me                    my profile (or null) + whether I may become a mentor
 *   PUT  /me                    save my profile (eligible clients only: visa approved or arrived)
 *   GET  /?city=&profession=    active mentors: first name + surname initial, city, profession, bio, "helped N" — never contacts
 *   POST /:id/requests          { message } (max 3 pending per mentee, no duplicates) → the mentor is notified
 *   GET  /requests/incoming     requests to me (mentee contact only after I accepted)
 *   GET  /requests/outgoing     my requests (mentor contact only after they accepted)
 *   POST /requests/:id/accept | /decline
 */
export const accountMentorsRouter = Router();
accountMentorsRouter.use(requireRole('CLIENT'));

const profileSchema = z.object({
  city: z.string().trim().min(1).max(80),
  profession: z.string().trim().min(1).max(120),
  bio: z.string().trim().min(1).max(BIO_MAX),
  contactKind: z.enum(CONTACT_KINDS),
  contactValue: z.string().trim().min(1).max(80),
  active: z.boolean(),
});

accountMentorsRouter.get('/me', async (req, res) => {
  res.json(await myProfile(req.user!.id));
});

accountMentorsRouter.put('/me', async (req, res) => {
  await saveProfile(req.user!.id, parse(profileSchema, req.body ?? {}));
  await audit(req, 'MENTOR_PROFILE_SAVE', req.user!.id);
  res.json(await myProfile(req.user!.id));
});

accountMentorsRouter.get('/requests/incoming', async (req, res) => {
  res.json({ items: await incoming(req.user!.id) });
});

accountMentorsRouter.get('/requests/outgoing', async (req, res) => {
  res.json({ items: await outgoing(req.user!.id) });
});

for (const action of ['accept', 'decline'] as const) {
  accountMentorsRouter.post(`/requests/:id/${action}`, async (req, res) => {
    await respond(req.user!.id, String(req.params.id), action === 'accept');
    await audit(req, `MENTOR_REQUEST_${action.toUpperCase()}`, String(req.params.id));
    res.json({ ok: true });
  });
}

accountMentorsRouter.get('/', async (req, res) => {
  const q = parse(z.object({ city: z.string().trim().max(80).optional(), profession: z.string().trim().max(120).optional() }), req.query);
  res.json({ items: await browse(req.user!.id, q) });
});

accountMentorsRouter.post('/:id/requests', limiter({ windowMs: 60 * 60 * 1000, limit: 20, skip: () => config.isTest }), async (req, res) => {
  const body = parse(z.object({ message: z.string().trim().min(5).max(MESSAGE_MAX) }), req.body ?? {});
  const id = await createRequest(req.user!.id, String(req.params.id), body.message);
  await audit(req, 'MENTOR_REQUEST_CREATE', id);
  res.status(201).json({ id });
});
