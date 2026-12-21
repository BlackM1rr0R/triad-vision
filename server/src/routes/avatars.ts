import { Router } from 'express';
import { config } from '../config.js';
import { isStaff, requireAuth, requireRole } from '../middleware/auth.js';
import { avatarUpload } from '../middleware/upload.js';
import { HttpError, limiter, notFound } from '../lib/http.js';
import { audit } from '../lib/audit.js';
import { assertUserInScope } from '../lib/access/api.js';
import { deleteAvatar, saveAvatar, sendAvatar } from '../lib/avatar/index.js';

/**
 * Profile photos of clients — mounted at /api/avatars. Design: lib/avatar.
 *   POST   /me       (CLIENT) multipart "file": JPG / PNG / WebP / HEIC up to the document limit → { avatarUpdatedAt }
 *   DELETE /me       (CLIENT)
 *   GET    /:userId  the photo: the client's own, or staff with 2FA, "clients" permission (lib/access/routeMap) and the
 *                    client in their case scope. Employers, partners and other clients always get 404.
 */
export const avatarsRouter = Router();
avatarsRouter.use(requireAuth);

const uploadLimiter = limiter({ windowMs: 60 * 60 * 1000, limit: 20, keyGenerator: (req) => req.user?.id ?? 'anonymous', skip: () => config.isTest });

avatarsRouter.post('/me', requireRole('CLIENT'), uploadLimiter, avatarUpload.single('file'), async (req, res) => {
  const { avatarUpdatedAt, size } = await saveAvatar(req.user!.id, req.file);
  await audit(req, 'AVATAR_UPLOADED', `user:${req.user!.id}`, { size });
  res.status(201).json({ avatarUpdatedAt });
});

avatarsRouter.delete('/me', requireRole('CLIENT'), async (req, res) => {
  if (await deleteAvatar(req.user!.id)) await audit(req, 'AVATAR_DELETED', `user:${req.user!.id}`);
  res.json({ ok: true });
});

avatarsRouter.get('/:userId', async (req, res) => {
  const me = req.user!;
  const userId = req.params.userId === 'me' ? me.id : String(req.params.userId);
  if (userId !== me.id) {
    if (!isStaff(me)) throw notFound('AVATAR_NOT_FOUND');
    if (!me.twoFactorEnabled) throw new HttpError(403, 'TWO_FACTOR_ENROLLMENT_REQUIRED');
    await assertUserInScope(me, userId); // 403 OUT_OF_SCOPE
  }
  await sendAvatar(res, userId);
});
