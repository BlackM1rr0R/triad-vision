import { prisma } from '../../db.js';
import { publicUser } from '../../routes/auth.js';
import { buildAccessLog } from './accessLog.js'; // "who viewed my documents"
import { housingExport } from '../housing/core.js'; // housing checklist, Anmeldung, partner listings
import { readinessExport } from '../readiness/service.js'; // Germany readiness score history + money self-check
import { readyExport } from '../readyProgress/service.js'; // Germany Ready practice results, certificate, weekly challenges
import { futureLetterExport } from '../futureLetter/service.js'; // letter to my future self (decrypted for the owner only)
import { studentRecordsExport } from '../partners/schools.js'; // language-school attendance / exam records about the client
import { partnerExportProfile } from '../partners/profile.js'; // referral partner logins: their partner profile
import { listFieldDefs } from '../partners/fieldDefs.js';
import { exportGermanyJobAlerts } from '../germanyJobs/alerts.js'; // Germany job search: alerts and saved listings
import { exportRateAlerts } from '../rateAlerts/service.js'; // EUR → AZN rate alerts
import { exportNewsletter } from '../newsletter/service.js'; // monthly newsletter subscription
import { exportForumData } from '../forum/service.js'; // client forum posts / reports / settings
import { listPasskeys, passkeyView } from '../passkeys/index.js'; // passkeys (names and dates, never key material)
import { exportVacancyRequests } from '../vacancyRequests/privacy.js'; // "Vakansiya sorğusu" requests
import { exportJobAlerts } from '../jobAlerts/privacy.js'; // our vacancy alerts + vacancy waitlist (with the notices sent)
import { exportSavedJobs } from '../germanyJobs/saved.js';
import { exportInquiries } from './inquiries.js'; // website contact / employer enquiries sent with this e-mail
import { cvPrivacyExport } from '../cv/privacy.js'; // CV builder, Lebenslauf versions, letters, external job applications

/** The user's AI assistant conversations: their questions, the answers and proposed actions (no tool internals). */
const aiAssistantExport = (userId: string) =>
  prisma.aiConversation.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' },
    select: {
      title: true,
      scope: true,
      archived: true,
      createdAt: true,
      messages: { where: { role: { in: ['user', 'assistant'] }, content: { not: null } }, orderBy: { createdAt: 'asc' }, select: { role: true, content: true, createdAt: true } },
      actions: { orderBy: { createdAt: 'asc' }, select: { tool: true, summary: true, status: true, createdAt: true, decidedAt: true } },
    },
  });

/** Adds kind / version / publication date of the accepted legal text to each consent row. */
const withLegalVersions = async <T extends { legalDocumentId: string | null }>(rows: T[]) => {
  const ids = Array.from(new Set(rows.map((r) => r.legalDocumentId).filter((v): v is string => !!v)));
  const docs = ids.length
    ? await prisma.legalDocument.findMany({ where: { id: { in: ids } }, select: { id: true, kind: true, version: true, publishedAt: true, effectiveAt: true } })
    : [];
  return rows.map(({ legalDocumentId, ...r }) => {
    const d = docs.find((x) => x.id === legalDocumentId);
    return { ...r, legalDocument: d ? { kind: d.kind, version: d.version, publishedAt: d.publishedAt, effectiveAt: d.effectiveAt } : null };
  });
};

/** The client's anonymous pool entry (lib/pool) with employer interest requests and the number of profile views. */
const poolExport = async (userId: string) => {
  const p = await prisma.candidatePoolProfile.findUnique({
    where: { userId },
    include: {
      interests: { orderBy: { createdAt: 'asc' }, select: { createdAt: true, status: true, positions: true, message: true, company: { select: { name: true } } } },
      _count: { select: { views: true } },
    },
  });
  if (!p) return null;
  return {
    code: p.code,
    consentAt: p.consentAt,
    consentVersion: p.consentVersion,
    withdrawnAt: p.withdrawnAt,
    professions: p.professions,
    languages: p.languages,
    regions: p.regions,
    earliestStart: p.earliestStart,
    availability: p.availability,
    skills: p.skills,
    track: p.track,
    hiddenByTeam: p.hidden,
    publicSummary: p.summary,
    profileViewsByEmployers: p._count.views,
    employerInterests: p.interests.map(({ company, ...i }) => ({ ...i, company: company.name })),
  };
};

/**
 * GDPR export (Art. 15 / 20): everything stored about the user, as plain JSON (file metadata only,
 * never file contents, password hashes, tokens or staff-internal notes). Shared by
 * GET /api/account/export and the privacy centre's GET /api/privacy/export.
 * Team chat and mailboxes belong to staff accounts (company data) and are not part of the export.
 */
export const buildUserExport = async (userId: string) => {
  const [user, cases, notifications, devices, translationOrders, interviews, applications, consents, privacyRequests, supportViews] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId } }),
    prisma.case.findMany({
      where: { clientId: userId },
      orderBy: { createdAt: 'asc' },
      include: {
        visaCategory: { select: { slug: true, title: true, visaLabel: true } },
        assignedStaff: { select: { firstName: true, lastName: true } },
        requirements: { orderBy: [{ stage: 'asc' }, { sortOrder: 'asc' }], select: { id: true, stage: true, title: true, required: true } },
        documents: {
          orderBy: { createdAt: 'asc' },
          select: { id: true, requirementId: true, stage: true, originalName: true, mimeType: true, size: true, status: true, reviewNote: true, createdAt: true },
        },
        contract: {
          select: { version: true, sentAt: true, signedAt: true, signerName: true, signerIp: true, signerUserAgent: true },
        },
        events: {
          where: { visibleToClient: true },
          orderBy: { createdAt: 'asc' },
          select: { type: true, fromStatus: true, toStatus: true, note: true, createdAt: true },
        },
        messages: {
          orderBy: { createdAt: 'asc' },
          select: { body: true, createdAt: true, files: { orderBy: { position: 'asc' }, select: { name: true, mimeType: true, size: true, createdAt: true, purgedAt: true } }, author: { select: { id: true, firstName: true, lastName: true, role: true } } },
        },
      },
    }),
    prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      select: { type: true, title: true, body: true, link: true, readAt: true, createdAt: true },
    }),
    prisma.pushDevice.findMany({ where: { userId }, select: { platform: true, createdAt: true, lastSeenAt: true } }),
    prisma.translationOrder.findMany({
      where: { clientId: userId },
      orderBy: { createdAt: 'asc' },
      select: {
        number: true,
        service: true,
        sourceLang: true,
        targetLang: true,
        documentTypes: true,
        pages: true,
        urgency: true,
        status: true,
        priceCents: true,
        currency: true,
        quoteNote: true,
        dueAt: true,
        deliveryMethod: true,
        deliveryAddress: true,
        trackingNumber: true,
        clientNote: true,
        acceptedAt: true,
        completedAt: true,
        createdAt: true,
        files: { orderBy: { createdAt: 'asc' }, select: { kind: true, filename: true, mimeType: true, size: true, createdAt: true } },
        events: { where: { visibleToClient: true }, orderBy: { createdAt: 'asc' }, select: { status: true, note: true, createdAt: true } },
      },
    }),
    prisma.interview.findMany({
      where: { candidateId: userId },
      orderBy: { startsAt: 'asc' },
      select: { startsAt: true, endsAt: true, status: true, meetingUrl: true, createdAt: true, company: { select: { name: true } } },
    }),
    prisma.vacancyApplication.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      select: { status: true, matchScore: true, message: true, createdAt: true, updatedAt: true, vacancy: { select: { slug: true, title: true, city: true } } },
    }),
    prisma.consentRecord.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      select: { type: true, granted: true, version: true, legalDocumentId: true, source: true, ip: true, userAgent: true, createdAt: true },
    }),
    prisma.privacyRequest.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      select: { type: true, status: true, message: true, decisionNote: true, dueAt: true, completedAt: true, createdAt: true },
    }),
    // Transparency: every time a team member opened the portal "as" this user (read-only support view).
    prisma.impersonationSession.findMany({
      where: { targetUserId: userId },
      orderBy: { startedAt: 'asc' },
      select: { startedAt: true, endedAt: true, reason: true, requestCount: true },
    }),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    service: 'Triad Vision',
    profile: { ...publicUser(user), isActive: user.isActive, updatedAt: user.updatedAt, profilePhoto: user.avatarUpdatedAt ? { uploadedAt: user.avatarUpdatedAt, format: 'image/webp' } : null },
    cases: cases.map(({ clientId: _clientId, assignedStaffId: _staffId, visaCategoryId: _visaId, messages, ...c }) => ({
      ...c,
      messages: messages.map((m) => ({
        body: m.body,
        createdAt: m.createdAt,
        // Photos / documents sent with the message (metadata; the files open in the chat).
        files: m.files.map(({ purgedAt, ...f }) => ({ ...f, deletedAt: purgedAt })),
        from: m.author.id === userId ? 'me' : 'Triad Vision',
        authorName: `${m.author.firstName} ${m.author.lastName}`,
      })),
    })),
    translationOrders: translationOrders.map((o) => ({ ...o, number: `TR-${String(o.number).padStart(4, '0')}` })),
    interviews: interviews.map(({ company, ...i }) => ({ ...i, company: company?.name ?? null })),
    vacancyApplications: applications,
    // Housing search checklist, Anmeldung (appointment, deadline, contract review) and partner listings.
    housing: await housingExport(userId),
    readiness: await readinessExport(userId),
    germanyReady: await readyExport(userId),
    futureLetter: await futureLetterExport(userId),
    // Attendance and exam results a partner language school recorded about the client (with review status).
    partnerSchoolRecords: await studentRecordsExport(userId),
    // Each consent with the legal text version it refers to (AGB / privacy / cookie policy).
    consents: await withLegalVersions(consents),
    privacyRequests,
    // Contact and employer enquiries sent from the website with this e-mail address.
    inquiries: await exportInquiries(user.email, userId),
    // Germany job search (/jobs/germany): job alerts of this account / e-mail address and saved listings.
    germanyJobAlerts: await exportGermanyJobAlerts(user.email, userId),
    savedGermanyJobs: await exportSavedJobs(userId),
    // Our vacancy alerts and the vacancy waitlist ("tell me when a matching vacancy opens"), with the vacancies notified.
    vacancyAlerts: await exportJobAlerts(user.email, userId),
    vacancyRequests: await exportVacancyRequests(user.email, userId),
    // EUR → AZN rate alerts of this account / e-mail address.
    rateAlerts: await exportRateAlerts(user.email, userId),
    // Monthly newsletter subscription, community forum (İcma) contributions, passkeys of the account.
    newsletter: await exportNewsletter(user.email, userId),
    forum: await exportForumData(userId),
    passkeys: (await listPasskeys(userId)).map(passkeyView),
    notifications,
    devices,
    supportViews: supportViews.map((v) => ({
      startedAt: v.startedAt,
      endedAt: v.endedAt,
      reason: v.reason,
      pagesViewed: v.requestCount,
      note: 'A Triad Vision team member viewed your portal read-only (no changes possible).',
    })),
    // Anonymous candidate pool: the opt-in (date, text version), pool details, the staff summary shown to employers,
    // and which employers asked about the profile (consent history: `consents`, type CANDIDATE_POOL).
    candidatePool: await poolExport(userId),
    // CV as entered, saved Lebenslauf PDFs (metadata), cover / motivation letters, "apply via Triad Vision" applications.
    cvAndApplications: await cvPrivacyExport(userId),
    // Questions to the AI assistant and its answers (deleted together with the account).
    aiAssistant: await aiAssistantExport(userId),
    // A referral partner's login: the partner profile kept about them (internal notes excluded).
    partnerProfile: await (async () => {
      const p = await prisma.referralPartner.findUnique({ where: { userId } });
      return p ? partnerExportProfile(p, await listFieldDefs()) : null;
    })(),
    // Who on the team accessed your documents and sensitive data (previews, downloads, reveals, checks).
    accessLog: (await buildAccessLog(userId)).days.flatMap((d) => d.items.map(({ id: _id, ...i }) => i)),
  };
};

export const exportFilename = () => `triad-vision-my-data-${new Date().toISOString().slice(0, 10)}.json`;
