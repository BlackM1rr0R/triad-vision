import { Router } from 'express';
import { z } from 'zod';
import { hasMinRole, requireMinRole } from '../../middleware/auth.js';
import { prisma } from '../../db.js';
import { audit } from '../../lib/audit.js';
import { badRequest, forbidden, notFound, parse } from '../../lib/http.js';
import {
  DEFAULT_SLOT_MINUTES,
  SLOT_MINUTES_CHOICES,
  isDayKey,
  listTimeOff,
  normalizeWeekly,
  readAvailability,
  readResponsibleSetting,
  responsibleStaffIds,
  saveAvailability,
  saveResponsibleSetting,
} from '../../lib/officeAvailability.js';

/**
 * Office visit availability — /api/admin/availability (STAFF+).
 *
 *   GET  /office-staff · PUT   who receives office (payment) visits (ADMIN+); empty = anyone with a schedule
 *   GET  /:userId              working hours + blocks ("me" = own); own or ADMIN+
 *   PUT  /:userId              { weekly, slotMinutes }
 *   POST /:userId/time-off     { day, fromMin?, toMin?, note? } "Bu gün / bu saat məşğulam"
 *   DELETE /:userId/time-off/:id
 * Staff edit only their own schedule; admins edit anyone's.
 */
export const adminAvailabilityRouter = Router();

const staffTarget = async (req: Express.Request, raw: string) => {
  const me = req.user!;
  const id = raw === 'me' ? me.id : raw;
  if (id !== me.id && !hasMinRole(me.role, 'ADMIN')) throw forbidden();
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true, firstName: true, lastName: true } });
  if (!user || !hasMinRole(user.role, 'STAFF')) throw notFound('USER_NOT_FOUND');
  return user;
};

adminAvailabilityRouter.get('/office-staff', requireMinRole('ADMIN'), async (_req, res) => {
  const [userIds, effective, staff] = await Promise.all([
    readResponsibleSetting(),
    responsibleStaffIds(),
    prisma.user.findMany({
      where: { isActive: true, role: { in: ['STAFF', 'ADMIN', 'SUPER_ADMIN'] } },
      select: { id: true, firstName: true, lastName: true },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    }),
  ]);
  res.json({ userIds, effective, staff });
});

adminAvailabilityRouter.put('/office-staff', requireMinRole('ADMIN'), async (req, res) => {
  const { userIds } = parse(z.object({ userIds: z.array(z.string().min(1).max(40)).max(50) }), req.body);
  const valid = await prisma.user.findMany({ where: { id: { in: userIds }, isActive: true, role: { in: ['STAFF', 'ADMIN', 'SUPER_ADMIN'] } }, select: { id: true } });
  const ids = valid.map((u) => u.id);
  await saveResponsibleSetting(ids);
  await audit(req, 'OFFICE_STAFF_UPDATED', undefined, { userIds: ids });
  res.json({ userIds: ids, effective: await responsibleStaffIds() });
});

const view = async (userId: string) => {
  const [a, timeOff] = await Promise.all([readAvailability(userId), listTimeOff(userId)]);
  return {
    userId,
    custom: a.custom,
    weekly: a.weekly,
    slotMinutes: a.slotMinutes,
    slotChoices: SLOT_MINUTES_CHOICES,
    timeOff: timeOff.map((t) => ({ id: t.id, day: t.day, fromMin: t.fromMin, toMin: t.toMin, note: t.note })),
  };
};

adminAvailabilityRouter.get('/:userId', async (req, res) => {
  const u = await staffTarget(req, req.params.userId);
  res.json({ ...(await view(u.id)), name: `${u.firstName} ${u.lastName}`.trim() });
});

const weeklySchema = z.record(z.string(), z.array(z.object({ from: z.number().int().min(0).max(1440), to: z.number().int().min(0).max(1440) })).max(6));

adminAvailabilityRouter.put('/:userId', async (req, res) => {
  const u = await staffTarget(req, req.params.userId);
  const body = parse(z.object({ weekly: weeklySchema, slotMinutes: z.number().int().refine((n) => (SLOT_MINUTES_CHOICES as readonly number[]).includes(n), 'INVALID_SLOT_MINUTES').default(DEFAULT_SLOT_MINUTES) }), req.body);
  await saveAvailability(u.id, normalizeWeekly(body.weekly), body.slotMinutes);
  await audit(req, 'OFFICE_AVAILABILITY_UPDATED', u.id);
  res.json(await view(u.id));
});

adminAvailabilityRouter.post('/:userId/time-off', async (req, res) => {
  const u = await staffTarget(req, req.params.userId);
  const body = parse(
    z.object({
      day: z.string().refine(isDayKey, 'INVALID_DAY'),
      fromMin: z.number().int().min(0).max(1439).optional(),
      toMin: z.number().int().min(1).max(1440).optional(),
      note: z.string().trim().max(200).optional(),
    }),
    req.body,
  );
  if ((body.fromMin == null) !== (body.toMin == null)) throw badRequest('INVALID_RANGE');
  if (body.fromMin != null && body.toMin != null && body.fromMin >= body.toMin) throw badRequest('INVALID_RANGE');
  await prisma.staffTimeOff.create({ data: { userId: u.id, day: body.day, fromMin: body.fromMin ?? null, toMin: body.toMin ?? null, note: body.note ?? null } });
  res.status(201).json(await view(u.id));
});

adminAvailabilityRouter.delete('/:userId/time-off/:id', async (req, res) => {
  const u = await staffTarget(req, req.params.userId);
  const r = await prisma.staffTimeOff.deleteMany({ where: { id: req.params.id, userId: u.id } });
  if (!r.count) throw notFound('NOT_FOUND');
  res.json(await view(u.id));
});
