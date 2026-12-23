import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../../db.js';
import { requireMinRole } from '../../middleware/auth.js';
import { clearCache } from '../../lib/cache.js';
import { adminCasesRouter } from './cases.js';
import { adminCaseVisaRouter, adminVisasRouter } from './visas.js'; // visa scan + Vizalar list
import { adminContentRouter, adminSettingsRouter, adminUploadRouter } from './content.js';
import { adminUsersRouter } from './users.js';
import { adminInquiriesRouter } from './inquiries.js';
import { adminMailboxesRouter } from './mailboxes.js';
import { adminCompaniesRouter } from './companies.js';
import { adminEmployerReportsRouter } from './employerReports.js';
import { adminVacanciesRouter } from './vacancies.js';
import { adminCandidatesRouter } from './candidates.js';
import { adminBookingRouter } from './booking.js';
import { adminAvailabilityRouter } from './availability.js'; // office visit availability (own schedule STAFF, anyone ADMIN+)
import { adminInvoicesRouter } from './invoices.js';
import { adminReviewsRouter } from './reviews.js';
import { adminAnalyticsRouter } from './analytics.js';
import { adminToolAnalyticsRouter } from './toolAnalytics.js';
import { oversightRouter } from './oversight.js';
import { adminMessagingRouter } from './messaging.js';
import { adminRequirementsRouter } from './requirements.js';
import { adminJourneyRouter } from './journey.js';
import { adminGermanRouter } from './german.js';
import { adminOpsRouter } from './ops.js';
import { adminSignaturesRouter } from './signatures.js';
import { FINAL_STATUSES } from '../../lib/caseFlow.js';
import { adminAgentsRouter } from './agents.js';
import { adminTranslationsRouter } from './translations.js';
import { adminPrivacyRouter } from './privacy.js';
import { adminLegalRouter } from './legal.js';
import { adminWaitingRoomRouter } from './waitingRoom.js';
import { adminArrivalsRouter } from './arrivals.js';
import { adminArrivalCertificateRouter } from '../arrivalCertificate.js'; // revoke / restore arrival certificates
import { adminReadyRouter } from '../readyProgress.js'; // Germany Ready certificates (revoke / restore) + weekly challenge order
import { adminHousingRouter } from './housing.js'; // housing + Anmeldung, partner landlord listings
import { adminInterviewPrepRouter } from './interviewPrep.js';
import { adminFinanceRouter } from './finance.js';
import { adminSurveysRouter } from './surveys.js';
import { adminContractTemplatesRouter } from './contractTemplates.js';
import { adminCaseContractsRouter } from './caseContracts.js'; // Əmək müqaviləsi → İş müqaviləsi (Triad Vision signs first, staff approve)
import { adminCandidateRequestsRouter } from './candidateRequests.js';
import { adminCandidatePoolRouter } from './candidatePool.js'; // anonymous candidate pool: overview, interests, view log
import { adminPartnersRouter } from './partners.js';
import { adminPartnerCandidatesRouter } from './partnerCandidates.js'; // German partner firms: candidate decisions + interviews (lib/partnerFirms)
import { adminReferrersRouter } from './referrers.js'; // Baku referrers: tree, sub-referrer approvals (partners area)
import { adminPartnerRecordsRouter } from './partnerRecords.js'; // contracts, timeline, contact persons of employers + referral partners
import { adminPartnerSchoolsRouter } from './partnerSchools.js'; // colleges / language schools: categories + student records review
import { adminRegisterRouter } from './register.js';
import { adminDocumentExpiryRouter } from './documentExpiry.js';
import { adminSkillVideosRouter } from './skillVideos.js';
import { adminMentorsRouter } from './mentors.js'; // mentor programme (staff side)
import { adminSettlementsRouter } from './settlements.js';
import { adminTranslateRouter } from './translate.js';
import { adminAiStaffRouter } from './aiStaff.js';
import { adminCaseAiRouter } from './caseAi.js';
import { adminCaseNextRouter } from './caseNext.js';
import { adminCode95Router } from '../code95.js';
import { adminCaseStoriesRouter } from './caseStories.js'; // /cases/:id/story* success story with the client's consent (lib/caseStories)
import { adminAiEmployerRouter } from './aiEmployer.js';
import { adminMgmtRouter } from './aiMgmt.js';
import { adminMyWorkRouter } from './myWork.js';
import { adminClient360Router } from './client360.js'; // client 360° page
import { adminWorkloadRouter } from './workload.js'; // team workload board + assignment suggestion
import { adminTvDisplayRouter } from './tvDisplay.js'; // office TV mode: settings, display tokens, staff preview
import { adminOpsCalendarRouter } from './opsCalendar.js'; // embassy / operations calendar layer
import { adminCannedRepliesRouter } from './cannedReplies.js'; // canned replies ("/" picker)
import { adminCaseProcessingRouter } from './caseProcessing.js'; // team document workflow: Schon geschrieben → Fertig, Ablehnung
import { adminClientFoldersRouter } from './clientFolders.js'; // drive client folders: partner, bulk stage, Fertig → client portal
import { adminHistoryRouter } from './history.js';
import { adminAssignmentRouter, adminAutomationRouter } from './automation.js'; // no-code automation rules + automatic assignment
import { adminReportsRouter } from './reports.js';
import { adminProfitabilityRouter } from './profitability.js';
import { adminDuplicatesRouter } from './duplicates.js';
import { adminQuotesRouter } from './quotes.js';
import { adminSensitiveRouter } from './privacyTools.js';
import { adminCampaignsRouter } from './campaigns.js';
import { adminForumRouter } from './forum.js'; // İcma moderasiyası (client forum)
import { adminNewsletterRouter } from './newsletter.js'; // monthly newsletter (ADMIN+)
import { adminClientDataRouter } from './clientData.js';
import { adminTimeRouter } from './time.js'; // staff time tracking
import { adminCheckInsRouter } from './checkIns.js'; // post-arrival check-ins + retention
import { adminScreenHelpRouter } from '../screenHelp.js'; // live screen-share help: waiting sessions, join, signal
import { adminQueueRouter } from './queue.js'; // walk-in queue (today's list, call next, QR)
import { adminRenewalsRouter } from './renewals.js'; // residence-title renewal + probation end
import { adminPermitsRouter } from './permits.js'; // permit expiry reminders (residence permit / Blue Card, passport, insurance)
import { adminFourEyesRouter } from './fourEyes.js'; // four-eyes check of the embassy package
import { adminAccessLogRouter } from '../accessLog.js'; // client access log (ADMIN+)
import { adminAccessEmployersRouter } from './accessEmployers.js'; // Access Center › Employers (SUPER_ADMIN)
import { adminAccessMailboxesRouter } from './accessMailboxes.js'; // Access Center › Mailboxes: who may open which workspace mailbox (SUPER_ADMIN)
import { adminAccessSensitiveRouter } from './accessSensitive.js'; // Access Center › Sensitive fields (SUPER_ADMIN / manage access)
import { adminAccessPartnersRouter } from './accessPartners.js'; // Access Center › Partners: per-partner portal permissions, team members, messages
import { adminAccessAuditRouter } from './accessAudit.js'; // Access Center › Audit: who can see what, access reviews, anomaly alerts (manage access)
import { adminAccessLoginSecurityRouter } from './accessLoginSecurity.js'; // Access Center › Login security: 2FA, session lifetimes, partner contract
import { adminClientProcessRouter } from './clientProcess.js';
import { adminGrowthRouter } from './growth.js';
import { adminMarketingRouter } from './marketing.js'; // lead scoring, landing pages, cost calculator, origin analytics
import { adminCommandSearchRouter } from './commandSearch.js'; // Ctrl+K command palette search
import { adminPlacementRouter } from './placement.js'; // recognition, employer share links, evaluations, employment contracts
import { adminKpiRouter } from './kpi.js'; // staff KPI card + team leaderboard
import { adminYearReviewRouter } from '../visaStory.js'; // staff 'Year in review' (per-staff counts ADMIN+)
import { adminPublicApiKeysRouter } from './publicApiKeys.js'; // public vacancy API keys (ADMIN+)
import { adminQuarterlyReportRouter } from './quarterlyReport.js'; // quarterly labour mobility report (PDF, publish ADMIN+)
import { adminEmployerChecklistRouter } from './employerChecklist.js'; // employer arrival checklist: templates (ADMIN+ edit) + case card
import { adminRealSalariesRouter } from './realSalaries.js'; // real salary database: records, exclusions, group preview, recompute
import { adminStaffOpsRouter } from './staffOps.js'; // morning digest preference + backup restore test status
import { adminTrainingRouter } from './training.js'; // internal training courses / lessons / quizzes
import { adminShiftsRouter } from './shifts.js'; // team calendar: shifts, leave, handovers, coverage
import { adminHandoverNotesRouter } from './handoverNotes.js'; // handover notes + checklists for absence handovers
import { adminGuidesRouter } from './guides.js'; // topic guides (/guides) CMS, per-language versions
import { adminSearchConsoleRouter } from './searchConsole.js'; // Google Search Console performance (ADMIN+, lib/searchConsole.ts)
import { adminNavRouter } from './nav.js'; // role desks, favourites, recent pages, module toggles, page usage
import { adminClientBillingRouter } from './clientBilling.js'; // client invoices, payments, payment plans
import { adminCountersignRouter } from './countersign.js'; // Triad Vision countersignature of service contracts
import { adminTrustRouter } from './trust.js'; // Trust Center settings + AVV template approval / agreements
import { adminAccountingRouter } from './accounting.js'; // currencies, billing entities, exchange rates, DATEV export, XRechnung
import { adminPackagesRouter } from './packages.js'; // service packages + online orders
import { adminSiteFeaturesRouter } from './siteFeatures.js'; // search stats, job alert stats, story video upload, e-book lead magnets
import { adminDocTemplatesRouter } from './docTemplates.js'; // prefilled templates of a case: VIDEX preparation sheet, Lebenslauf, Anschreiben
import { adminOfficialFormsRouter } from './officialForms.js'; // official fillable PDFs: templates, mapping, case fills, employer declaration
import { adminAcceleratedRouter, adminRecognitionRouter } from './recognition.js'; // Anerkennung tracker + § 81a accelerated procedure
import { adminDashboardLayoutRouter } from './dashboardLayout.js'; // personal dashboard widget layout
import { adminPresenceRouter } from './presence.js'; // live "who is viewing this case / inquiry"
import { adminTelegramRouter } from './telegram.js'; // System → Telegram bot setup (SUPER_ADMIN)
import { adminBrandRouter, adminLicenseRouter, adminWhitelabelRouter } from './whitelabel.js'; // white-label: brand, licence, owner's customer list
import { adminOnboardingRouter, adminSaasLeadsRouter } from './saas.js'; // SaaS: demo-request pipeline (owner) + agency onboarding wizard
import { adminCourseRouter } from './course.js'; // pre-departure course: builder (ADMIN+), progress report + enroll (STAFF+)
import { adminCityCostsRouter } from './cityCosts.js'; // first-month budget: city cost table (Sayt → Şəhər xərcləri)
import { adminLifeRouter } from './life.js'; // Life in Germany: live numbers board toggle, Baku salary reference, CBAR rate
import { adminBrowserErrorsRouter } from './browserErrors.js'; // browser error log "Brauzer xətaları" (ADMIN+)
import { adminDataFreshnessRouter } from './dataFreshness.js'; // data freshness registry: yearly figures, review dates, mark reviewed (ADMIN+)
import { adminPastPlacementsRouter } from './pastPlacements.js'; // past placements: real historical numbers for the public map (STAFF read, ADMIN+ edit, audited)
import { adminStudyRouter } from './study.js'; // Study in Germany catalogue: CRUD (STAFF+, delete ADMIN+), CSV import / export, application files
import { adminGermanyJobsRouter } from './germanyJobs.js'; // Adzuna search status, CVs of "apply via Triad Vision" leads
import { adminExternalApplicationsRouter } from './externalApplications.js'; // apply via Triad Vision: status for the client, Anschreiben
import { adminEmailDeliveryRouter } from './emailDelivery.js'; // E-poçt göndərişi: deliverability, bounces, suppression list, SPF/DKIM/DMARC (ADMIN+)
import { adminCoverLetterTemplatesRouter } from './coverLetterTemplates.js'; // Anschreiben templates per job type
import { adminJobFeedsRouter } from './jobFeeds.js'; // external job boards: feed URLs + token, per-vacancy distribution, BA HR-BA-XML
import { adminStaffUiRouter } from './staffUi.js'; // saved views, table settings, "what's new" (Setting rows per user / team)
import { canWith, loadAccess, scopeWhere, withCaseScope } from '../../lib/access/index.js'; // staff permissions + case scope (dashboard)
import { adminBulkRouter } from './bulk.js'; // bulk actions on cases / inquiries / candidates (per-item results, audited)
import { adminReviewRouter } from './review.js'; // fast document review queue
import { adminInboxRouter } from './inbox.js'; // staff message inbox (phone "Mesajlar" tab)
import { adminAuthoritiesRouter } from './authorities.js'; // authorities catalogue: embassies, Ausländerbehörden, … (STAFF read, ADMIN+ edit)
import { adminUploadLinksRouter } from '../uploadLinks.js'; // "request documents via link": /cases/:id/upload-links*, /upload-links/:id/revoke
import { adminDataQualityRouter } from './dataQuality.js'; // data-quality panel: active cases with missing data, scored
import { adminSetupChecklistRouter, adminTrainingChecklistRouter, adminWhatsNewRouter } from './staffOnboarding.js'; // Yeniliklər feed, new staff training checklist, owner setup checklist
import { trainingTracker } from '../../lib/staffOnboarding/service.js'; // records training-checklist tasks from successful staff GETs
import { adminRuleChangesRouter } from './ruleChanges.js'; // rule-change notices: drafts STAFF+, publish ADMIN+
import { adminAccessStaffRouter, adminMePermissionsRouter } from './accessStaff.js'; // Access Center: staff role templates, overrides, case scope, teams, break-glass (lib/access)

/** Dashboard of a staff member without cases:view (lib/access): the same shape, no case data. */
const EMPTY_DASHBOARD = {
  counts: {}, newInquiries: 0, newClients30d: 0, recentEvents: [], waiting: [], docsPending: 0, casesNew7d: 0, appointments: [],
  waitingOverdue3d: 0, decided30d: {}, inquiriesByStatus: {}, myOpenCases: 0, unansweredClientMessages: 0, avgDaysToDecision: null,
};

/** "Unanswered client messages" within a restricted case scope (the open in-scope cases, then the same rule). */
const scopedUnanswered = async (cs: Prisma.CaseWhereInput): Promise<{ n: number }[]> => {
  const ids = (await prisma.case.findMany({ where: withCaseScope({ status: { notIn: FINAL_STATUSES } }, cs), select: { id: true }, take: 5000 })).map((c) => c.id);
  if (!ids.length) return [{ n: 0 }];
  return prisma.$queryRaw<{ n: number }[]>`
    SELECT COUNT(*) AS n FROM \`Case\` c
    JOIN CaseMessage m ON m.id = (SELECT id FROM CaseMessage WHERE caseId = c.id ORDER BY createdAt DESC, id DESC LIMIT 1)
    WHERE c.id IN (${Prisma.join(ids)}) AND m.authorId = c.clientId`;
};

export const adminRouter = Router();
adminRouter.use(requireMinRole('STAFF'));
adminRouter.use(trainingTracker); // new staff training checklist: detects opened cases, Ctrl+K, KB articles, ... (after the response)

adminRouter.get('/dashboard', async (req, res) => {
  // Staff permissions (lib/access): no case figures without cases:view; case figures follow the case scope ({} = all).
  const dashAccess = await loadAccess(req.user!);
  if (!canWith(dashAccess, 'cases', 'view')) return void res.json(EMPTY_DASHBOARD);
  const cs = scopeWhere(dashAccess);
  const scoped = Object.keys(cs).length > 0;
  const sc = (w: Prisma.CaseWhereInput) => withCaseScope(w, cs);
  const now = Date.now();
  const DAY = 24 * 60 * 60 * 1000;
  const monthAgo = new Date(now - 30 * DAY);
  const weekAgo = new Date(now - 7 * DAY);
  const [byStatus, newInquiries, clients, recentEvents, waiting, docsPending, casesNew7d, appointments, waitingOverdue, decided30d, inquiriesByStatus, myOpen, unansweredClientMessages, decidedAll] = await Promise.all([
    prisma.case.groupBy({ by: ['status'], where: sc({}), _count: { _all: true } }),
    prisma.inquiry.count({ where: { status: 'NEW' } }),
    prisma.user.count({ where: { role: 'CLIENT', createdAt: { gte: monthAgo } } }),
    prisma.caseEvent.findMany({
      where: scoped ? { case: cs } : {},
      orderBy: { createdAt: 'desc' },
      take: 15,
      include: {
        case: { select: { id: true, number: true } },
        actor: { select: { firstName: true, lastName: true, role: true } },
      },
    }),
    // cases waiting for a staff action
    prisma.case.findMany({
      where: sc({ status: { in: ['DOCUMENTS_REVIEW', 'CONTRACT_SIGNED', 'EMBASSY_REVIEW'] } }),
      orderBy: { updatedAt: 'asc' },
      take: 10,
      include: { client: { select: { firstName: true, lastName: true } } },
    }),
    // the same documents as the review queue (/admin/review): pending uploads of open cases
    prisma.document.count({ where: { status: 'PENDING', stage: { in: ['INITIAL', 'EMBASSY'] }, case: sc({ status: { notIn: FINAL_STATUSES } }) } }),
    prisma.case.count({ where: sc({ createdAt: { gte: weekAgo } }) }),
    // embassy appointments in the next 14 days
    prisma.case.findMany({
      where: sc({ status: 'APPOINTMENT_SCHEDULED', appointmentAt: { gte: new Date(now), lte: new Date(now + 14 * DAY) } }),
      orderBy: { appointmentAt: 'asc' },
      take: 8,
      select: { id: true, number: true, appointmentAt: true, appointmentPlace: true, client: { select: { firstName: true, lastName: true } } },
    }),
    prisma.case.count({ where: sc({ status: { in: ['DOCUMENTS_REVIEW', 'CONTRACT_SIGNED', 'EMBASSY_REVIEW'] }, updatedAt: { lt: new Date(now - 3 * DAY) } }) }),
    prisma.case.groupBy({ by: ['status'], where: sc({ status: { in: ['APPROVED', 'REJECTED'] }, decisionAt: { gte: monthAgo } }), _count: { _all: true } }),
    prisma.inquiry.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.case.count({ where: { assignedStaffId: req.user!.id, status: { notIn: FINAL_STATUSES } } }),
    // open cases whose latest message came from the client (someone should answer)
    scoped
      ? scopedUnanswered(cs)
      : prisma.$queryRaw<{ n: bigint | number }[]>`
      SELECT COUNT(*) AS n FROM \`Case\` c
      JOIN CaseMessage m ON m.id = (SELECT id FROM CaseMessage WHERE caseId = c.id ORDER BY createdAt DESC, id DESC LIMIT 1)
      WHERE c.status NOT IN ('APPROVED','REJECTED','CANCELLED') AND c.deletedAt IS NULL AND m.authorId = c.clientId`,
    // Average time to decision over every decided case: summed in the database for the full scope (no row per case
    // ever decided shipped to Node); a restricted scope keeps the Prisma where of the case scope.
    scoped
      ? prisma.case
          .findMany({ where: sc({ status: { in: ['APPROVED', 'REJECTED'] }, decisionAt: { not: null } }), select: { createdAt: true, decisionAt: true } })
          .then((rows) => ({ ms: rows.reduce((a, c) => a + (c.decisionAt!.getTime() - c.createdAt.getTime()), 0), n: rows.length }))
      : prisma.$queryRaw<{ us: unknown; n: unknown }[]>`
      SELECT SUM(TIMESTAMPDIFF(MICROSECOND, createdAt, decisionAt)) AS us, COUNT(*) AS n FROM \`Case\`
      WHERE status IN ('APPROVED','REJECTED') AND decisionAt IS NOT NULL AND deletedAt IS NULL`.then((r) => ({ ms: Number(String(r[0]?.us ?? 0)) / 1000, n: Number(String(r[0]?.n ?? 0)) })),
  ]);
  res.json({
    counts: Object.fromEntries(byStatus.map((b) => [b.status, b._count._all])),
    newInquiries,
    newClients30d: clients,
    recentEvents,
    waiting,
    docsPending,
    casesNew7d,
    appointments,
    waitingOverdue3d: waitingOverdue,
    decided30d: Object.fromEntries(decided30d.map((b) => [b.status, b._count._all])),
    inquiriesByStatus: Object.fromEntries(inquiriesByStatus.map((b) => [b.status, b._count._all])),
    myOpenCases: myOpen,
    unansweredClientMessages: Number(unansweredClientMessages[0]?.n ?? 0),
    avgDaysToDecision: decidedAll.n ? Math.round((decidedAll.ms / DAY / decidedAll.n) * 10) / 10 : null,
  });
});

adminRouter.use(adminNavRouter); // /me/nav*, /nav/* (desks, usage, modules)
adminRouter.use(adminMePermissionsRouter); // /me/permissions: own effective permissions (sidebar filter, lib/access)
adminRouter.use('/access', adminAccessStaffRouter); // /access/me, /access/break-glass, /access/staff/*, /access/scope/* (manage access)
adminRouter.use('/brand', requireMinRole('SUPER_ADMIN'), adminBrandRouter); // white-label brand (System → Brand)
adminRouter.use('/telegram', requireMinRole('SUPER_ADMIN'), adminTelegramRouter); // Telegram bot: paste the BotFather token (System → Telegram)
adminRouter.use('/license', requireMinRole('SUPER_ADMIN'), adminLicenseRouter); // white-label licence status (System → License)
adminRouter.use('/whitelabel', requireMinRole('SUPER_ADMIN'), adminWhitelabelRouter); // owner instance: customers / instances
adminRouter.use('/saas-leads', requireMinRole('SUPER_ADMIN'), adminSaasLeadsRouter); // owner instance: SaaS demo-request pipeline
adminRouter.use('/onboarding', requireMinRole('SUPER_ADMIN'), adminOnboardingRouter); // agency onboarding wizard (System → Onboarding)
adminRouter.use(adminDashboardLayoutRouter); // /me/dashboard (widget order, sizes, hidden widgets)
adminRouter.use(adminStaffUiRouter); // /me/saved-views, /me/table-prefs, /me/whats-new, /whats-new/overrides
adminRouter.use('/bulk', adminBulkRouter); // /bulk/cases/*, /bulk/inquiries/*, /bulk/candidates/*
adminRouter.use('/inbox', adminInboxRouter); // case threads awaiting the team's answer + recent threads
adminRouter.use('/review', adminReviewRouter); // /review/queue (pending uploads with AI findings + checklist)
adminRouter.use('/presence', adminPresenceRouter); // /presence/:kind/:id (join / heartbeat / leave)
adminRouter.use('/command-search', adminCommandSearchRouter); // staff command palette: cases, people, companies, vacancies, drive, tasks
adminRouter.use(adminSensitiveRouter); // /reveal, /sensitive/* (masked fields: reveal with reason, settings, reveal log)
adminRouter.use('/client-process', adminClientProcessRouter); // client tasks, office visits, ball-in-court ETA settings
adminRouter.use('/my-work', adminMyWorkRouter); // "my work today" queue + snooze / expiry remind
adminRouter.use('/clients', adminClient360Router); // client 360°: header, sections, timeline, tags
adminRouter.use('/workload', adminWorkloadRouter); // team workload board (ADMIN+ team, STAFF own row) + /suggest
adminRouter.use('/tv-display', adminTvDisplayRouter); // office TV mode (ADMIN+ settings + tokens; STAFF+ preview data / stream)
adminRouter.use('/ops-calendar', adminOpsCalendarRouter); // embassy appointments, interviews, arrivals, consultations
adminRouter.use('/canned-replies', adminCannedRepliesRouter); // personal + team canned replies, /picker with variables
adminRouter.use('/history', adminHistoryRouter); // field-level change history + one-click revert
adminRouter.use('/automation', adminAutomationRouter); // automation rules (ADMIN+)
adminRouter.use('/assignment', adminAssignmentRouter); // auto-assignment settings, load, rebalance, handovers
adminRouter.use('/forum', adminForumRouter); // client forum moderation, posts as "Triad Vision"
adminRouter.use('/newsletter', adminNewsletterRouter); // monthly newsletter: drafts, preview, approve, send
adminRouter.use('/campaigns', adminCampaignsRouter); // campaigns to client segments (ADMIN+)
adminRouter.use('/time', adminTimeRouter); // time tracking (STAFF: own entries; rates SUPER_ADMIN)
adminRouter.use('/kpi', adminKpiRouter); // staff KPI (own card STAFF; team + others ADMIN+)
adminRouter.use('/year-review', adminYearReviewRouter); // year in review: cases, professions, cities, fastest case (per-staff ADMIN+)
adminRouter.use('/quarterly-report', adminQuarterlyReportRouter); // quarterly report: aggregates k ≥ 3, intro, PDF (STAFF read, ADMIN+ edit / publish)
adminRouter.use('/employer-checklist', adminEmployerChecklistRouter); // employer arrival checklist templates (STAFF read, ADMIN+ edit) + checklist of a case
adminRouter.use('/real-salaries', adminRealSalariesRouter); // real salary database (STAFF exclude records, ADMIN+ recompute)
adminRouter.use('/public-api-keys', adminPublicApiKeysRouter); // public vacancy API keys of referral partners + usage (ADMIN+)
adminRouter.use('/staff-ops', adminStaffOpsRouter); // /digest (own morning e-mail opt-out), /backup-check (ADMIN+)
adminRouter.use('/training', adminTrainingRouter); // training: learn (STAFF), authoring + progress (ADMIN+)
adminRouter.use('/whats-new', adminWhatsNewRouter); // Yeniliklər: feed per role, seen per user, admin entries (ADMIN+)
adminRouter.use('/training-checklist', adminTrainingChecklistRouter); // new staff checklist: own tasks, team progress (ADMIN+)
adminRouter.use('/setup-checklist', requireMinRole('ADMIN'), adminSetupChecklistRouter); // owner setup checklist (ADMIN+, audited)
adminRouter.use('/course', adminCourseRouter); // pre-departure course (client LMS): builder ADMIN+, report STAFF+
adminRouter.use('/shifts', adminShiftsRouter); // team calendar (STAFF read, ADMIN+ edit)
adminRouter.use('/handover-notes', adminHandoverNotesRouter); // handover notes / checklists
adminRouter.use('/check-ins', adminCheckInsRouter); // post-arrival check-ins, retention
adminRouter.use('/screen-help', adminScreenHelpRouter); // "Ekranımı göstər": waiting sessions of clients in the staff scope
adminRouter.use('/queue', adminQueueRouter); // walk-in queue (QR /visit): today's list, call next / done / no-show
adminRouter.use('/renewals', adminRenewalsRouter); // residence-title renewal cases, probation reminders
adminRouter.use('/permits', adminPermitsRouter); // permit expiry reminders after arrival (90 / 60 / 30 days)
adminRouter.use('/recognition', adminRecognitionRouter); // Anerkennung: processes, checklist, letters, deficits, fee, deadlines
adminRouter.use('/accelerated', adminAcceleratedRouter); // § 81a beschleunigtes Fachkräfteverfahren: stepper, correspondence, deadlines
adminRouter.use('/authorities', adminAuthoritiesRouter); // Botschaft / Ausländerbehörde catalogue + case links
adminRouter.use(adminFourEyesRouter); // /cases/:id/four-eyes*, /four-eyes/* (embassy package review)
adminRouter.use(adminCaseProcessingRouter); // /cases/:id/processing, /case-processing/board (Schon geschrieben → Fertig, Ablehnung)
adminRouter.use('/client-folders', adminClientFoldersRouter); // /client-folders/partner, /processing, /ready-docs/send, /cases/:caseId/ready-docs
adminRouter.use('/access/mailboxes', adminAccessMailboxesRouter); // shared workspace mailboxes: grants READ / SEND (SUPER_ADMIN, lib/mail/access)
adminRouter.use('/access/employers', adminAccessEmployersRouter); // employer roles per company member (SUPER_ADMIN)
adminRouter.use('/access/sensitive', adminAccessSensitiveRouter); // mask groups × role / template / user, test as user
adminRouter.use('/access/partners', adminAccessPartnersRouter); // per-partner permissions (manage access), team members + messages (partners:view/edit)
adminRouter.use('/access/login-security', adminAccessLoginSecurityRouter);
adminRouter.use('/access/audit', adminAccessAuditRouter); // who can see what, quarterly reviews, anomaly thresholds (manage access) // 2FA per role / user, session lifetimes, contract-bound partner logins (manage access)
adminRouter.use('/access-log', adminAccessLogRouter); // "who viewed my documents" per client
adminRouter.use('/placement', adminPlacementRouter); // recognition, employer share links, interview evaluations, Arbeitsvertrag tracker
adminRouter.use('/growth', adminGrowthRouter); // events (Tədbirlər), calculator assumptions, placement map, client referrals
adminRouter.use('/city-costs', requireMinRole('ADMIN'), adminCityCostsRouter); // first-month budget city costs (ADMIN+, audited)
adminRouter.use('/life', requireMinRole('ADMIN'), adminLifeRouter); // Life in Germany settings (ADMIN+, audited)
adminRouter.use('/browser-errors', requireMinRole('ADMIN'), adminBrowserErrorsRouter); // browser error log: groups, status, nav badge (ADMIN+, audited)
adminRouter.use('/data-freshness', requireMinRole('ADMIN'), adminDataFreshnessRouter); // data freshness registry (ADMIN+, audited)
adminRouter.use('/past-placements', adminPastPlacementsRouter); // past placements for the public map (STAFF read, ADMIN+ edit, audited)
adminRouter.use('/marketing', adminMarketingRouter); // lead scoring, landing pages, cost calculator, origin → destination analytics
adminRouter.use('/oversight', oversightRouter);
adminRouter.use('/messaging', adminMessagingRouter);
adminRouter.use('/requirements', adminRequirementsRouter);
adminRouter.use('/journey', adminJourneyRouter);
adminRouter.use('/german', adminGermanRouter); // German progress per candidate + exam dates (İmtahan tarixləri)
adminRouter.use('/ops', adminOpsRouter);
adminRouter.use('/agents', adminAgentsRouter);
adminRouter.use('/translations', adminTranslationsRouter);
adminRouter.use('/privacy', adminPrivacyRouter);
adminRouter.use('/legal', adminLegalRouter); // versioned AGB / privacy / cookie texts (ADMIN+)
adminRouter.use('/waiting-room', adminWaitingRoomRouter); // client waiting room CMS (STAFF read, ADMIN+ edit)
adminRouter.use('/arrivals', adminArrivalsRouter);
adminRouter.use('/arrival-certificates', adminArrivalCertificateRouter); // "Welcome to Germany" certificates: view, revoke, restore
adminRouter.use('/ready', adminReadyRouter); // Germany Ready practice certificates (STAFF revoke / restore) + weekly challenge order (ADMIN+)
adminRouter.use('/housing', adminHousingRouter); // STAFF+; listing edits ADMIN+ (checked in the router)
adminRouter.use('/interview-prep', adminInterviewPrepRouter);
adminRouter.use('/finance', adminFinanceRouter);
adminRouter.use('/reports', adminReportsRouter); // report builder (ADMIN+)
adminRouter.use('/profitability', adminProfitabilityRouter); // profitability per case (ADMIN+)
adminRouter.use('/surveys', adminSurveysRouter);
adminRouter.use('/contract-templates', adminContractTemplatesRouter);
adminRouter.use('/case-contracts', adminCaseContractsRouter);
adminRouter.use('/candidate-requests', adminCandidateRequestsRouter);
adminRouter.use('/candidate-pool', adminCandidatePoolRouter);
adminRouter.use('/mentors', adminMentorsRouter); // mentor programme: list mentors + requests, deactivate with a reason
adminRouter.use('/skill-videos', adminSkillVideosRouter); // candidates' skill videos: review queue, approve / reject, view log
adminRouter.use('/partners', adminPartnersRouter);
adminRouter.use('/partner-candidates', adminPartnerCandidatesRouter); // partner firms' decisions, interview proposals, "Müsahibələr" (partners area)
adminRouter.use('/referrers', adminReferrersRouter); // referrer tree (pyramid, no commissions): view = staff, writes ADMIN+
adminRouter.use('/partner-records', adminPartnerRecordsRouter); // /contracts*, /activities*, /contacts* (owner: companyId | referralPartnerId)
adminRouter.use('/partner-schools', adminPartnerSchoolsRouter); // partner categories (ADMIN+ edit) + language-school records review (confirm → German level)
adminRouter.use('/register', adminRegisterRouter);
adminRouter.use('/settlements', adminSettlementsRouter);
adminRouter.use('/signatures', adminSignaturesRouter);
adminRouter.use('/translate', adminTranslateRouter);
adminRouter.use('/ai-staff', adminAiStaffRouter);
adminRouter.use('/mgmt', adminMgmtRouter); // weekly management report + security alerts (SUPER_ADMIN)
adminRouter.use('/ai/employer', adminAiEmployerRouter);
// Any successful CMS write (incl. vacancy, employer and review moderation) must be visible on the public site right away.
// The cache is cleared before the response is sent, so the admin's next public read is already fresh.
adminRouter.use(['/content', '/settings', '/vacancies', '/companies', '/reviews', '/guides', '/site-features'], (req, res, next) => {
  if (req.method !== 'GET') {
    const json = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode < 400) clearCache();
      return json(body);
    };
  }
  next();
});

adminRouter.use(adminCaseAiRouter); // /cases/:id/ai/*, /case-ai/settings
adminRouter.use(adminDocTemplatesRouter); // /cases/:id/doc-templates*
adminRouter.use(adminOfficialFormsRouter); // /official-forms/*, /cases/:id/official-forms*
adminRouter.use(adminCaseNextRouter); // /cases/:id/next-step*, /cases/:id/embassy-package*
adminRouter.use(adminCode95Router); // /cases/:id/code95* (Cod 95 after the visa, lib/code95)
adminRouter.use(adminCaseStoriesRouter); // /cases/:id/story* (success story + consent record, lib/caseStories)
adminRouter.use(adminClientDataRouter); // /case-forms/*, /cases/:id/forms*, /doc-guides*
adminRouter.use(adminDocumentExpiryRouter); // /cases/:caseId/documents/:docId/expiry, /expiring
adminRouter.use(adminUploadLinksRouter); // /cases/:id/upload-links*, /upload-links/:linkId/revoke (audited)
adminRouter.use(adminCaseVisaRouter); // /cases/:id/visa* (visa scan of an approved case, lib/visaScan)
adminRouter.use('/visas', adminVisasRouter); // Vizalar: issued visas list + CSV / Excel export (case scope)
adminRouter.use('/data-quality', adminDataQualityRouter); // active cases: missing profile fields / documents / expiry, score
adminRouter.use('/rule-changes', adminRuleChangesRouter); // rule changes → affected clients (portal + e-mail)
adminRouter.use('/cases', adminCasesRouter);
adminRouter.use('/users', adminUsersRouter);
adminRouter.use('/duplicates', requireMinRole('ADMIN'), adminDuplicatesRouter); // duplicate clients: review, not-a-duplicate, merge
adminRouter.use('/mailboxes', requireMinRole('ADMIN'), adminMailboxesRouter);
adminRouter.use('/email-delivery', requireMinRole('ADMIN'), adminEmailDeliveryRouter); // E-poçt göndərişi (ADMIN+)
adminRouter.use('/companies', adminCompaniesRouter);
adminRouter.use('/employer-reports', adminEmployerReportsRouter); // monthly employer report: preview, regenerate, send
adminRouter.use('/vacancies', adminVacanciesRouter);
adminRouter.use('/search-console', requireMinRole('ADMIN'), adminSearchConsoleRouter); // Search performance: GSC queries / pages, 28 days, cached 6 h
adminRouter.use('/job-feeds', requireMinRole('ADMIN'), adminJobFeedsRouter); // İş elanı kanalları (ADMIN+)
adminRouter.use('/study', adminStudyRouter); // Almaniyada təhsil: programme catalogue (STAFF+; delete ADMIN+)
adminRouter.use('/germany-jobs', adminGermanyJobsRouter); // Almaniya iş bazası: search status, application CVs (STAFF+)
adminRouter.use('/external-applications', adminExternalApplicationsRouter); // status timeline + Anschreiben of external-job leads (STAFF+)
adminRouter.use('/cover-letter-templates', requireMinRole('ADMIN'), adminCoverLetterTemplatesRouter); // Anschreiben templates (ADMIN+)
adminRouter.use('/candidates', adminCandidatesRouter);
adminRouter.use('/booking', adminBookingRouter);
adminRouter.use('/availability', adminAvailabilityRouter);
adminRouter.use('/invoices', requireMinRole('ADMIN'), adminInvoicesRouter);
adminRouter.use('/client-billing', adminClientBillingRouter); // case-level STAFF; list, CSV, settings ADMIN (per route)
adminRouter.use('/packages', requireMinRole('ADMIN'), adminPackagesRouter);
adminRouter.use('/countersign', requireMinRole('ADMIN'), adminCountersignRouter);
adminRouter.use('/trust', requireMinRole('ADMIN'), adminTrustRouter);
adminRouter.use('/accounting', requireMinRole('ADMIN'), adminAccountingRouter);
adminRouter.use('/quotes', requireMinRole('ADMIN'), adminQuotesRouter); // Angebote for employers
adminRouter.use('/reviews', adminReviewsRouter);
adminRouter.use('/analytics', adminAnalyticsRouter);
adminRouter.use('/tool-analytics', adminToolAnalyticsRouter); // per-tool views, interactions, result e-mails, attributed sign-ups (aggregates only)
adminRouter.use('/upload', requireMinRole('ADMIN'), adminUploadRouter);
adminRouter.use('/settings', requireMinRole('ADMIN'), adminSettingsRouter);
adminRouter.use('/content', requireMinRole('ADMIN'), adminContentRouter);
adminRouter.use('/guides', requireMinRole('ADMIN'), adminGuidesRouter);
adminRouter.use('/site-features', adminSiteFeaturesRouter); // read: staff; writes: ADMIN (checked per route)

adminRouter.use('/inquiries', adminInquiriesRouter); // leads: paged list, owner, notes, conversion (routes/admin/inquiries.ts)
