import type { Locale, PartnerCandidate, PartnerInterview, Prisma } from '@prisma/client';
import { config } from '../../config.js';
import { prisma } from '../../db.js';
import { badRequest, conflict, notFound } from '../http.js';
import { notifyStaff, notifyUser } from '../notifications.js';
import { renderEmail, sendMail } from '../mailer.js';
import { buildIcs } from '../ics.js';
import { anonymisedProfileSelect } from '../vacancies.js';
import { cvShared, employerSharingAllowed } from '../placement/shareLinks.js';
import { introVideoInfo } from '../placement/introVideo.js';
import { visaProgressForCase } from '../placement/visaProgress.js';
import { firmCandidateName, showsVisaProgress, slotsOf, visibleToFirm } from './rules.js';
import { berlinWhen, firmTexts, interviewTexts, staffTexts } from './texts.js';

/**
 * Partner-firm portal data (rules: ./rules.ts). A firm sees exactly:
 *   - cases staff proposed to it (PartnerCandidate, not WITHDRAWN) whose client did not refuse employer sharing, and
 *   - its own cases (Case.partnerId = firm; source ASSIGNED, no row needed until the first decision).
 * Everything else answers 404 CANDIDATE_NOT_FOUND (other firms' candidates are indistinguishable from unknown ids).
 */

const caseSelect = {
  id: true,
  number: true,
  status: true,
  clientId: true,
  partnerId: true,
  profession: true,
  createdAt: true,
  vacancy: { select: { id: true, title: true, city: true } },
  client: { select: { ...anonymisedProfileSelect, id: true, introVideoKey: true, recognitionStatus: true } },
} satisfies Prisma.CaseSelect;
type CaseRow = Prisma.CaseGetPayload<{ select: typeof caseSelect }>;

export interface FirmLink {
  row: PartnerCandidate | null;
  source: 'PROPOSED' | 'ASSIGNED';
  status: string;
}

/** The firm's link to a case, or null when the firm may not see it. */
export const firmLinkOf = async (partnerId: string, c: Pick<CaseRow, 'id' | 'partnerId' | 'clientId'>): Promise<FirmLink | null> => {
  const row = await prisma.partnerCandidate.findUnique({ where: { partnerId_caseId: { partnerId, caseId: c.id } } });
  if (row && !visibleToFirm(row.status)) return null;
  if (c.partnerId === partnerId) return { row, source: 'ASSIGNED', status: row?.status ?? 'NEW' };
  if (!row) return null;
  // Proposed candidates: only while the client allows sharing with employers (the share-link rule).
  if (!(await employerSharingAllowed(c.clientId))) return null;
  return { row, source: 'PROPOSED', status: row.status };
};

/** A case of the firm with its link, else 404. */
export const firmCaseOr404 = async (partnerId: string, caseId: string) => {
  const c = await prisma.case.findUnique({ where: { id: caseId.slice(0, 40) }, select: caseSelect });
  const link = c ? await firmLinkOf(partnerId, c) : null;
  if (!c || !link) throw notFound('CANDIDATE_NOT_FOUND');
  return { c, link };
};

const listRow = (c: CaseRow, link: FirmLink, interviews: PartnerInterview[]) => ({
  caseId: c.id,
  name: firmCandidateName(c.client, link.status),
  profession: c.client.profession ?? c.profession,
  germanLevel: c.client.germanLevel,
  experienceYears: c.client.experienceYears,
  city: c.client.city,
  vacancy: c.vacancy ? { title: c.vacancy.title, city: c.vacancy.city } : null,
  status: link.status,
  source: link.source,
  reason: link.row?.reason ?? null,
  decidedAt: link.row?.decidedAt ?? null,
  proposedAt: link.row?.createdAt ?? c.createdAt,
  interview: interviews.length ? interviewView(interviews[0]!) : null,
});

/** The firm's candidate list (newest first). */
export const listFirmCandidates = async (partnerId: string) => {
  const [rows, own] = await Promise.all([
    prisma.partnerCandidate.findMany({ where: { partnerId, status: { not: 'WITHDRAWN' } }, orderBy: { createdAt: 'desc' }, take: 500 }),
    prisma.case.findMany({ where: { partnerId, parentCaseId: null }, select: { id: true }, orderBy: { createdAt: 'desc' }, take: 500 }),
  ]);
  const ids = [...new Set([...rows.map((r) => r.caseId), ...own.map((c) => c.id)])];
  const [cases, interviews] = await Promise.all([
    prisma.case.findMany({ where: { id: { in: ids } }, select: caseSelect }),
    prisma.partnerInterview.findMany({ where: { partnerId, caseId: { in: ids } }, orderBy: { createdAt: 'desc' } }),
  ]);
  const rowOf = new Map(rows.map((r) => [r.caseId, r]));
  const out = [];
  for (const c of cases) {
    const row = rowOf.get(c.id) ?? null;
    let link: FirmLink | null;
    if (c.partnerId === partnerId) link = { row, source: 'ASSIGNED', status: row?.status ?? 'NEW' };
    else if (row && (await employerSharingAllowed(c.clientId))) link = { row, source: 'PROPOSED', status: row.status };
    else link = null;
    if (link) out.push(listRow(c, link, interviews.filter((i) => i.caseId === c.id)));
  }
  return out.sort((a, b) => new Date(b.proposedAt).getTime() - new Date(a.proposedAt).getTime());
};

/** Required documents of the case: titles + state only (no files, no notes). */
const documentStatus = async (caseId: string) => {
  const reqs = await prisma.documentRequirement.findMany({
    where: { caseId, required: true, stage: { in: ['INITIAL', 'EMBASSY'] } },
    orderBy: [{ stage: 'asc' }, { sortOrder: 'asc' }],
    select: { id: true, title: true, stage: true, documents: { select: { status: true } } },
  });
  const items = reqs.map((r) => ({
    id: r.id,
    title: r.title,
    stage: r.stage,
    state: r.documents.some((d) => d.status === 'ACCEPTED') ? 'approved' : r.documents.some((d) => d.status === 'PENDING') ? 'inReview' : 'missing',
  }));
  return { total: items.length, approved: items.filter((i) => i.state === 'approved').length, items };
};

export const interviewView = (i: PartnerInterview) => ({
  id: i.id,
  mode: i.mode,
  meetingUrl: i.meetingUrl,
  location: i.location,
  minutes: i.minutes,
  note: i.note,
  slots: slotsOf(i.slots).map((d) => d.toISOString()),
  status: i.status,
  startsAt: i.startsAt,
  pickedAt: i.pickedAt,
  createdByKind: i.createdByKind,
  cancelReason: i.cancelReason,
  createdAt: i.createdAt,
});

/** The candidate detail for the firm (anonymised; visa timeline only when accepted and the firm sees case stages). */
export const firmCandidateDetail = async (partnerId: string, caseId: string, opts: { caseStage: boolean }) => {
  const { c, link } = await firmCaseOr404(partnerId, caseId);
  const [documents, cv, video, interviews, visa] = await Promise.all([
    documentStatus(c.id),
    cvShared(c.clientId),
    introVideoInfo(c.client.introVideoKey),
    prisma.partnerInterview.findMany({ where: { partnerId, caseId: c.id }, orderBy: { createdAt: 'desc' }, take: 20 }),
    opts.caseStage && showsVisaProgress(link.status) ? visaProgressForCase(c.id) : null,
  ]);
  return {
    ...listRow(c, link, interviews),
    education: c.client.education,
    drivingLicence: c.client.drivingLicence,
    recognitionStatus: c.client.recognitionStatus,
    documents,
    cv: { available: cv },
    video: video ? { available: true, mimeType: video.mimeType } : { available: false },
    interviews: interviews.map(interviewView),
    visa,
  };
};

// ─── Decisions ─────────────────────────────────────────────────────────

/** Writes a decision (firm or staff override) on the (firm, case) row, creating it for assigned cases. */
export const saveDecision = async (input: { partnerId: string; caseId: string; clientId: string; source: 'PROPOSED' | 'ASSIGNED'; status: string; reason: string | null; actorId: string; kind: 'PARTNER' | 'STAFF' }) => {
  const data = { status: input.status, reason: input.reason, decidedAt: new Date(), decidedById: input.actorId, decidedByKind: input.kind };
  return prisma.partnerCandidate.upsert({
    where: { partnerId_caseId: { partnerId: input.partnerId, caseId: input.caseId } },
    create: { partnerId: input.partnerId, caseId: input.caseId, clientId: input.clientId, source: input.source, ...data },
    update: data,
  });
};

export const notifyStaffOfDecision = async (firmName: string, c: { id: string; number: string }, status: string) => {
  const t = staffTexts.decision(firmName, staffTexts.decisionLabel[status] ?? status, c.number);
  await notifyStaff(t.title, t.body, { caseId: c.id, link: `/admin/cases/${c.id}#partner-firms`, type: 'PARTNER_FIRM_DECISION' }).catch(() => undefined);
};

// ─── Interviews ────────────────────────────────────────────────────────

export interface NewInterview {
  partnerId: string;
  caseId: string;
  clientId: string;
  mode: 'VIDEO' | 'IN_PERSON';
  meetingUrl: string | null;
  location: string | null;
  minutes: number;
  note: string | null;
  slots: Date[];
  actorId: string;
  kind: 'PARTNER' | 'STAFF';
}

/** One open proposal per firm and case at a time (a new one replaces nothing: cancel the old one first). */
export const createInterview = async (input: NewInterview) => {
  const open = await prisma.partnerInterview.count({ where: { partnerId: input.partnerId, caseId: input.caseId, status: 'OPEN' } });
  if (open) throw conflict('INTERVIEW_ALREADY_OPEN');
  if (input.mode === 'VIDEO' && !input.meetingUrl) throw badRequest('MEETING_URL_REQUIRED');
  if (input.mode === 'IN_PERSON' && !input.location) throw badRequest('LOCATION_REQUIRED');
  return prisma.partnerInterview.create({
    data: {
      partnerId: input.partnerId,
      caseId: input.caseId,
      clientId: input.clientId,
      mode: input.mode,
      meetingUrl: input.mode === 'VIDEO' ? input.meetingUrl : null,
      location: input.mode === 'IN_PERSON' ? input.location : null,
      minutes: input.minutes,
      note: input.note,
      slots: input.slots.map((d) => d.toISOString()),
      createdById: input.actorId,
      createdByKind: input.kind,
    },
  });
};

const clientLocale = async (userId: string): Promise<{ email: string; locale: Locale } | null> =>
  prisma.user.findUnique({ where: { id: userId }, select: { email: true, locale: true } });

const firmLogins = async (partnerId: string) => {
  const p = await prisma.referralPartner.findUnique({ where: { id: partnerId }, select: { userId: true, name: true } });
  const members = await prisma.partnerMember.findMany({ where: { partnerId, active: true }, select: { userId: true } });
  const ids = [...new Set([...(p?.userId ? [p.userId] : []), ...members.map((m) => m.userId)])];
  const users = await prisma.user.findMany({ where: { id: { in: ids }, isActive: true }, select: { id: true, email: true, locale: true } });
  return { name: p?.name ?? '', users };
};

export const interviewIcs = (i: PartnerInterview, locale: Locale, cancelled = false) => {
  const t = interviewTexts[locale] ?? interviewTexts.az;
  const start = i.startsAt ?? new Date();
  return buildIcs({
    uid: `partner-interview-${i.id}@triad-vision.de`,
    start,
    end: new Date(start.getTime() + i.minutes * 60 * 1000),
    summary: t.icsSummary,
    description: t.icsDescription({ mode: t.modes[i.mode as 'VIDEO' | 'IN_PERSON'] ?? i.mode, where: i.meetingUrl ?? i.location ?? '' }),
    location: i.location ?? i.meetingUrl ?? undefined,
    status: cancelled ? 'CANCELLED' : 'CONFIRMED',
    sequence: cancelled ? 1 : 0,
  });
};

const ICS_TYPE = 'text/calendar; charset=utf-8';

/** The candidate: slots to pick (in-app + e-mail). Never throws. */
export const notifyCandidateProposed = async (i: PartnerInterview) => {
  try {
    const u = await clientLocale(i.clientId);
    if (!u) return;
    const t = interviewTexts[u.locale] ?? interviewTexts.az;
    const msg = t.proposed({ count: slotsOf(i.slots).length });
    await notifyUser(i.clientId, { type: 'PARTNER_INTERVIEW_PROPOSED', ...msg, link: '/account/interviews', caseId: i.caseId, ctaLabel: t.cta });
  } catch (err) {
    console.error('[partner-interview] candidate notify failed', i.id, err);
  }
};

/** Booked: the candidate, the firm's logins and staff, the first two with the .ics. Never throws. */
export const notifyBooked = async (i: PartnerInterview, caseNumber: string) => {
  try {
    const u = await clientLocale(i.clientId);
    const { name: firmName, users } = await firmLogins(i.partnerId);
    const at = i.startsAt!;
    if (u) {
      const t = interviewTexts[u.locale] ?? interviewTexts.az;
      const msg = t.booked({ when: berlinWhen(at, u.locale) });
      await notifyUser(i.clientId, { type: 'PARTNER_INTERVIEW_BOOKED', ...msg, link: '/account/interviews', caseId: i.caseId, email: false, ctaLabel: t.cta });
      void sendMail(u.email, `Triad Vision · ${msg.title}`, renderEmail(msg.title, msg.body, { label: t.cta, url: `${config.clientUrl}/account/interviews` }), [
        { filename: 'interview.ics', content: interviewIcs(i, u.locale), contentType: ICS_TYPE },
      ]).catch(() => undefined);
    }
    const candidate = await prisma.user.findUnique({ where: { id: i.clientId }, select: { firstName: true, lastName: true } });
    const row = await prisma.partnerCandidate.findUnique({ where: { partnerId_caseId: { partnerId: i.partnerId, caseId: i.caseId } }, select: { status: true } });
    const name = candidate ? firmCandidateName(candidate, row?.status) : '';
    for (const f of users) {
      const t = firmTexts[f.locale] ?? firmTexts.az;
      const msg = t.booked({ name, when: berlinWhen(at, f.locale) });
      await notifyUser(f.id, { type: 'PARTNER_INTERVIEW_BOOKED', ...msg, link: `/partner/candidates/${i.caseId}`, email: false, ctaLabel: t.cta });
      void sendMail(f.email, `Triad Vision · ${msg.title}`, renderEmail(msg.title, msg.body, { label: t.cta, url: `${config.clientUrl}/partner/candidates/${i.caseId}` }), [
        { filename: 'interview.ics', content: interviewIcs(i, f.locale), contentType: ICS_TYPE },
      ]).catch(() => undefined);
    }
    const s = staffTexts.interviewBooked(firmName, caseNumber, berlinWhen(at, 'az'));
    await notifyStaff(s.title, s.body, { caseId: i.caseId, link: `/admin/cases/${i.caseId}#partner-firms`, type: 'PARTNER_INTERVIEW_BOOKED' });
  } catch (err) {
    console.error('[partner-interview] booked notify failed', i.id, err);
  }
};

/** Cancelled: the candidate (with a cancelling .ics when a time was booked). Never throws. */
export const notifyCancelled = async (i: PartnerInterview) => {
  try {
    const u = await clientLocale(i.clientId);
    if (!u) return;
    const t = interviewTexts[u.locale] ?? interviewTexts.az;
    const msg = t.cancelled({ reason: i.cancelReason ?? '' });
    await notifyUser(i.clientId, { type: 'PARTNER_INTERVIEW_CANCELLED', ...msg, link: '/account/interviews', caseId: i.caseId, email: !i.startsAt, ctaLabel: t.cta });
    if (i.startsAt) {
      void sendMail(u.email, `Triad Vision · ${msg.title}`, renderEmail(msg.title, msg.body), [{ filename: 'interview.ics', content: interviewIcs(i, u.locale, true), contentType: ICS_TYPE }]).catch(() => undefined);
    }
  } catch (err) {
    console.error('[partner-interview] cancel notify failed', i.id, err);
  }
};

/** A newly proposed candidate: the firm's logins. Never throws. */
export const notifyFirmProposed = async (partnerId: string, caseId: string, candidate: { firstName: string; lastName: string }) => {
  try {
    const { users } = await firmLogins(partnerId);
    for (const f of users) {
      const t = firmTexts[f.locale] ?? firmTexts.az;
      await notifyUser(f.id, { type: 'PARTNER_CANDIDATE_PROPOSED', ...t.proposed({ name: firmCandidateName(candidate, 'NEW') }), link: `/partner/candidates/${caseId}`, ctaLabel: t.cta });
    }
  } catch (err) {
    console.error('[partner-firms] proposal notify failed', caseId, err);
  }
};

/** The candidate's own interviews for the cabinet (no firm name: the employer is shown only after the main contract). */
export const candidateInterviews = async (clientId: string) => {
  const rows = await prisma.partnerInterview.findMany({ where: { clientId, status: { in: ['OPEN', 'BOOKED', 'CANCELLED'] } }, orderBy: { createdAt: 'desc' }, take: 30 });
  return rows.map((i) => {
    const v = interviewView(i);
    // Video link only once a time is booked; the note is the firm's message to the candidate.
    return { id: v.id, mode: v.mode, minutes: v.minutes, note: v.note, slots: v.slots, status: v.status, startsAt: v.startsAt, location: v.location, meetingUrl: i.status === 'BOOKED' ? v.meetingUrl : null, cancelReason: v.cancelReason };
  });
};
