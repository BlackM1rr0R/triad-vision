import { Router } from 'express';
import QRCode from 'qrcode';
import { config } from '../../config.js';
import { audit } from '../../lib/audit.js';
import { notFound } from '../../lib/http.js';
import { applyAction, callNext, todayQueue, type QueueAction } from '../../lib/walkInQueue/service.js';

/**
 * Walk-in queue, staff side (mounted at /api/admin/queue; STAFF+ and the "cases" permission via routeMap):
 *   GET  /            today's tickets (first name, phone, status, times)
 *   POST /next        call the next waiting visitor
 *   POST /:id/call | /:id/done | /:id/no-show
 *   GET  /qr.svg      printable QR pointing to /visit
 */
export const adminQueueRouter = Router();

export const visitUrl = () => `${config.clientUrl.replace(/\/$/, '')}/visit`;

adminQueueRouter.get('/', async (_req, res) => {
  res.json({ ...(await todayQueue()), visitUrl: visitUrl() });
});

adminQueueRouter.get('/qr.svg', async (_req, res) => {
  const svg = await QRCode.toString(visitUrl(), { type: 'svg', margin: 2, errorCorrectionLevel: 'M' });
  res.type('image/svg+xml').set('Cache-Control', 'private, max-age=300').send(svg);
});

adminQueueRouter.post('/next', async (req, res) => {
  const t = await callNext(req.user!.id);
  if (!t) throw notFound('QUEUE_EMPTY');
  await audit(req, 'QUEUE_CALL', t.id, { number: t.number });
  res.json({ ok: true, number: t.number, id: t.id });
});

for (const action of ['call', 'done', 'no-show'] as const satisfies readonly QueueAction[]) {
  adminQueueRouter.post(`/:id/${action}`, async (req, res) => {
    const t = await applyAction(String(req.params.id), action, req.user!.id);
    await audit(req, `QUEUE_${action.toUpperCase().replace('-', '_')}`, t.id, { number: t.number });
    res.json({ ok: true, status: t.status });
  });
}
