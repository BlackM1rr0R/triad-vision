import type { Locale } from '@prisma/client';
import { prisma } from '../../db.js';
import { badRequest, conflict, forbidden, notFound } from '../http.js';
import { notifyUser } from '../notifications.js';
import { isImpersonating } from '../privacy/impersonationContext.js';
import { BIO_MAX, MESSAGE_MAX, cleanText, displayName, isEligible, normalizeContact, requestRefusal, type ContactKind } from './logic.js';
import { mentorTexts } from './texts.js';

const LINK = '/account/mentors';
const writeGuard = () => {
  if (isImpersonating()) throw forbidden('IMPERSONATION_READ_ONLY');
};

export const eligibleFor = async (userId: string) => {
  const [cases, arrival] = await Promise.all([
    prisma.case.findMany({ where: { clientId: userId }, select: { status: true } }),
    prisma.arrivalPlan.findFirst({ where: { clientId: userId, status: 'COMPLETED' }, select: { id: true } }),
  ]);
  return isEligible({ statuses: cases.map((c) => c.status), arrivalCompleted: !!arrival });
};

const helpedCount = (mentorId: string) => prisma.mentorRequest.count({ where: { mentorId, status: 'ACCEPTED' } });

/** The user's own profile (read only) + whether they may become a mentor. */
export const myProfile = async (userId: string) => {
  const [p, eligible] = await Promise.all([prisma.mentorProfile.findUnique({ where: { userId } }), eligibleFor(userId)]);
  return {
    eligible,
    profile: p ? { city: p.city, profession: p.profession, bio: p.bio, contactKind: p.contactKind, contactValue: p.contactValue, active: p.active, deactivatedByStaff: !!p.deactivatedAt, helped: await helpedCount(p.id) } : null,
  };
};

export interface ProfileInput {
  city: string;
  profession: string;
  bio: string;
  contactKind: ContactKind;
  contactValue: string;
  active: boolean;
}

export const saveProfile = async (userId: string, input: ProfileInput) => {
  writeGuard();
  if (!(await eligibleFor(userId))) throw forbidden('MENTOR_NOT_ELIGIBLE');
  const contactValue = normalizeContact(input.contactKind, input.contactValue);
  if (!contactValue) throw badRequest('MENTOR_BAD_CONTACT');
  const city = cleanText(input.city, 80);
  const profession = cleanText(input.profession, 120);
  const bio = cleanText(input.bio, BIO_MAX);
  if (!city || !profession || !bio) throw badRequest('MENTOR_FIELDS_REQUIRED');
  const existing = await prisma.mentorProfile.findUnique({ where: { userId }, select: { deactivatedAt: true } });
  if (existing?.deactivatedAt && input.active) throw forbidden('MENTOR_DEACTIVATED_BY_STAFF'); // only staff switch it back on
  await prisma.mentorProfile.upsert({
    where: { userId },
    create: { userId, city, profession, bio, contactKind: input.contactKind, contactValue, active: input.active },
    update: { city, profession, bio, contactKind: input.contactKind, contactValue, active: existing?.deactivatedAt ? false : input.active },
  });
};

/** Active mentors (never contact details), filtered by city / profession; own profile excluded. Read only. */
export const browse = async (userId: string, f: { city?: string; profession?: string }) => {
  const rows = await prisma.mentorProfile.findMany({
    where: {
      active: true,
      userId: { not: userId },
      ...(f.city ? { city: { contains: f.city } } : {}),
      ...(f.profession ? { profession: { contains: f.profession } } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 60,
    select: { id: true, city: true, profession: true, bio: true, user: { select: { firstName: true, lastName: true } }, _count: { select: { requests: { where: { status: 'ACCEPTED' } } } } },
  });
  const mine = await prisma.mentorRequest.findMany({ where: { menteeId: userId, mentorId: { in: rows.map((r) => r.id) } }, select: { mentorId: true, status: true } });
  const byMentor = new Map(mine.map((m) => [m.mentorId, m.status]));
  return rows.map((r) => ({
    id: r.id,
    name: displayName(r.user.firstName, r.user.lastName),
    city: r.city,
    profession: r.profession,
    bio: r.bio,
    helped: r._count.requests,
    myRequest: byMentor.get(r.id) ?? null,
  }));
};

export const createRequest = async (menteeId: string, mentorId: string, message: string) => {
  writeGuard();
  const text = cleanText(message, MESSAGE_MAX);
  if (text.length < 5) throw badRequest('MESSAGE_TOO_SHORT');
  const mentor = await prisma.mentorProfile.findUnique({ where: { id: mentorId }, select: { id: true, userId: true, active: true, user: { select: { locale: true } } } });
  if (!mentor) throw notFound('MENTOR_NOT_FOUND');
  const [pending, dup] = await Promise.all([
    prisma.mentorRequest.count({ where: { menteeId, status: 'PENDING' } }),
    prisma.mentorRequest.findUnique({ where: { mentorId_menteeId: { mentorId, menteeId } }, select: { id: true } }),
  ]);
  const refusal = requestRefusal({ self: mentor.userId === menteeId, mentorActive: mentor.active, pending, duplicate: !!dup });
  if (refusal) throw refusal === 'MENTOR_NOT_FOUND' ? notFound(refusal) : conflict(refusal);
  const mentee = await prisma.user.findUniqueOrThrow({ where: { id: menteeId }, select: { firstName: true, lastName: true } });
  let row;
  try {
    row = await prisma.mentorRequest.create({ data: { mentorId, menteeId, message: text } });
  } catch {
    throw conflict('REQUEST_EXISTS'); // lost a race on the unique (mentor, mentee) pair
  }
  const T = mentorTexts[mentor.user.locale as Locale];
  await notifyUser(mentor.userId, { type: 'MENTOR_REQUEST', title: T.newRequest.title, body: T.newRequest.body(displayName(mentee.firstName, mentee.lastName)), link: LINK });
  return row.id;
};

/** Requests I received as a mentor. The mentee's contact appears only after I accepted. */
export const incoming = async (userId: string) => {
  const p = await prisma.mentorProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!p) return [];
  const rows = await prisma.mentorRequest.findMany({
    where: { mentorId: p.id },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: { id: true, message: true, status: true, createdAt: true, mentee: { select: { firstName: true, lastName: true, phone: true, email: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    name: displayName(r.mentee.firstName, r.mentee.lastName),
    message: r.message,
    status: r.status,
    createdAt: r.createdAt,
    contact: r.status === 'ACCEPTED' ? (r.mentee.phone || r.mentee.email) : null,
  }));
};

/** Requests I sent. The mentor's contact appears only after they accepted. */
export const outgoing = async (userId: string) => {
  const rows = await prisma.mentorRequest.findMany({
    where: { menteeId: userId },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: { id: true, message: true, status: true, createdAt: true, mentor: { select: { city: true, contactKind: true, contactValue: true, user: { select: { firstName: true, lastName: true } } } } },
  });
  return rows.map((r) => ({
    id: r.id,
    name: displayName(r.mentor.user.firstName, r.mentor.user.lastName),
    city: r.mentor.city,
    message: r.message,
    status: r.status,
    createdAt: r.createdAt,
    contact: r.status === 'ACCEPTED' ? { kind: r.mentor.contactKind, value: r.mentor.contactValue } : null,
  }));
};

export const respond = async (userId: string, requestId: string, accept: boolean) => {
  writeGuard();
  const r = await prisma.mentorRequest.findUnique({
    where: { id: requestId },
    select: { id: true, menteeId: true, mentor: { select: { userId: true, user: { select: { firstName: true, lastName: true } } } }, mentee: { select: { locale: true } } },
  });
  if (!r || r.mentor.userId !== userId) throw notFound('REQUEST_NOT_FOUND'); // someone else's request looks like a missing one
  const { count } = await prisma.mentorRequest.updateMany({ where: { id: requestId, status: 'PENDING' }, data: { status: accept ? 'ACCEPTED' : 'DECLINED', respondedAt: new Date() } });
  if (!count) throw conflict('REQUEST_ANSWERED');
  const T = mentorTexts[r.mentee.locale as Locale];
  const who = displayName(r.mentor.user.firstName, r.mentor.user.lastName);
  const m = accept ? T.accepted : T.declined;
  await notifyUser(r.menteeId, { type: accept ? 'MENTOR_ACCEPTED' : 'MENTOR_DECLINED', title: m.title, body: m.body(who), link: LINK });
};

// ─── Staff ─────────────────────────────────────────────────────────────

/** Mentors + requests for /admin/mentors (no contact details at all). */
export const adminOverview = async () => {
  const [mentors, requests] = await Promise.all([
    prisma.mentorProfile.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: { id: true, city: true, profession: true, bio: true, active: true, deactivatedAt: true, deactivatedReason: true, createdAt: true, user: { select: { id: true, firstName: true, lastName: true } }, _count: { select: { requests: true } } },
    }),
    prisma.mentorRequest.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: { id: true, status: true, message: true, createdAt: true, respondedAt: true, mentorId: true, mentor: { select: { user: { select: { firstName: true, lastName: true } } } }, mentee: { select: { firstName: true, lastName: true } } },
    }),
  ]);
  const helped = new Map<string, number>();
  for (const r of requests) if (r.status === 'ACCEPTED') helped.set(r.mentorId, (helped.get(r.mentorId) ?? 0) + 1);
  return {
    mentors: mentors.map((m) => ({
      id: m.id,
      userId: m.user.id,
      name: `${m.user.firstName} ${m.user.lastName}`,
      city: m.city,
      profession: m.profession,
      bio: m.bio,
      active: m.active,
      deactivatedAt: m.deactivatedAt,
      deactivatedReason: m.deactivatedReason,
      createdAt: m.createdAt,
      requests: m._count.requests,
      helped: helped.get(m.id) ?? 0,
    })),
    requests: requests.map((r) => ({
      id: r.id,
      status: r.status,
      message: r.message,
      createdAt: r.createdAt,
      respondedAt: r.respondedAt,
      mentor: `${r.mentor.user.firstName} ${r.mentor.user.lastName}`,
      mentee: `${r.mentee.firstName} ${r.mentee.lastName}`,
    })),
  };
};

export const staffSetActive = async (id: string, active: boolean, reason: string | null) => {
  const p = await prisma.mentorProfile.findUnique({ where: { id }, select: { id: true, userId: true, user: { select: { locale: true } } } });
  if (!p) throw notFound('MENTOR_NOT_FOUND');
  await prisma.mentorProfile.update({
    where: { id },
    data: active ? { active: true, deactivatedAt: null, deactivatedReason: null } : { active: false, deactivatedAt: new Date(), deactivatedReason: reason },
  });
  if (!active && reason) {
    const T = mentorTexts[p.user.locale as Locale];
    await notifyUser(p.userId, { type: 'MENTOR_DEACTIVATED', title: T.deactivated.title, body: T.deactivated.body(reason), link: LINK });
  }
  return p.userId;
};
