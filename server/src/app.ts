import express from 'express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config.js';
import { csrfGuard, loadUser } from './middleware/auth.js';
import { errorHandler, limiter, noStore, requestId } from './lib/http.js';
import { imageProxyHandler } from './lib/imageProxy.js'; // /api/img: same-origin resized WebP of public photos
import { RENDER_API_PATHS } from './lib/seo.js';
import { auditsSettled } from './lib/audit.js';
import { aiBotGuard } from './lib/botPolicy.js'; // AI training crawlers + honeypot-banned IPs → 403 (robots.txt policy)
import { authRouter } from './routes/auth.js';
import { casesRouter } from './routes/cases.js';
import { scanPdfRouter, scanUploadRouter } from './routes/scanUpload.js';
import { companyTeamRouter } from './routes/companyTeam.js';
import { companyAccessRouter } from './routes/companyAccess.js'; // employer roles: own permissions
import { companyAccessGuard } from './lib/companyAccess/guard.js'; // employer roles: server-side enforcement
import { devicesRouter } from './routes/devices.js';
import { toursRouter } from './routes/tours.js'; // guided-tour progress per user (first-login tours)
import { filesRouter } from './routes/files.js';
import { notificationsRouter } from './routes/notifications.js';
import { publicRouter } from './routes/public.js';
import { publicApiCors, publicApiRouter } from './routes/publicApi.js'; // public vacancy API for partners (/api/public/v1)
import { adminRouter } from './routes/admin/index.js';
import { impersonationRouter } from './routes/admin/privacyTools.js';
import { impersonation } from './lib/privacy/impersonation.js';
import { maskResponses } from './lib/privacy/mask.js';
import { staffAccessGuard } from './lib/access/guard.js';
import { recordTouchMiddleware } from './lib/accessAudit/recordTouch.js';
import { accountRouter } from './routes/account.js';
import { accountPlusRouter } from './routes/accountPlus.js';
import { accountGermanyRouter } from './routes/accountGermany.js';
import { accountReadinessRouter } from './routes/accountReadiness.js'; // Germany readiness score (own data)
import { quarterlyReportsRouter } from './routes/quarterlyReports.js'; // published quarterly labour mobility reports (public list + PDF)
import { accountBillingRouter } from './routes/billing.js'; // client portal: invoices, receipts, payment plan
import { packagesRouter } from './routes/packages.js'; // public service packages + online order
import { messagingRouter } from './routes/messaging.js';
import { avatarsRouter } from './routes/avatars.js'; // optional client profile photos (client + staff in scope)
import { messagingPlusRouter } from './routes/messagingPlus.js';
import { documentsRouter } from './routes/documents.js';
import { journeyRouter } from './routes/journey.js';
import { familyRouter } from './routes/family.js';
import { germanRouter } from './routes/german.js';
import { interviewsRouter } from './routes/interviews.js';
import { interviewCalendarRouter } from './routes/interviewCalendar.js';
import { partnerRouter } from './routes/partner.js';
import { calendarRouter } from './routes/calendar.js';
import { mailRouter } from './routes/mail.js';
import { mailboxRouter } from './routes/mailbox.js';
import { mailAutoconfigRouter } from './routes/mailAutoconfig.js';
import { chatRouter } from './routes/chat.js';
import { eventsRouter } from './routes/events.js';
import { contactsRouter } from './routes/contacts.js';
import { workspaceRouter } from './routes/workspace.js';
import { agentPortalRouter } from './routes/agentPortal.js';
import { partnerPortalRouter } from './routes/partnerPortal.js';
import { partnerSharingRouter } from './routes/partnerSharing.js';
import { privacyRouter } from './routes/privacy.js';
import { legalRouter } from './routes/legal.js';
import { waitingRoomRouter } from './routes/waitingRoom.js';
import { learningProgressRouter } from './routes/learningProgress.js';
import { cvRouter } from './routes/cv.js';
import { vaultRouter } from './routes/vault.js';
import { arrivalRouter } from './routes/arrival.js';
import { housingRouter } from './routes/housing.js'; // housing search checklist + Anmeldung (client)
import { interviewPrepRouter } from './routes/interviewPrep.js';
import { surveysRouter } from './routes/surveys.js';
import { stagePulseRouter } from './routes/stagePulse.js';
import { checkInsRouter } from './routes/checkIns.js'; // post-arrival check-ins (answer side)
import { accountHelpSessionsRouter } from './routes/screenHelp.js'; // "Ekranımı göstər" screen-share help, client side
import { visitRouter } from './routes/visit.js'; // walk-in queue (QR /visit), visitor side
import { accountFamilyLinksRouter, familyTrackRouter } from './routes/familyTrack.js'; // family tracking links (client cabinet + public /track page data)
import { accountTelegramRouter, telegramWebhookRouter } from './routes/telegram.js'; // Telegram bot: client link card + webhook
import { accountMentorsRouter } from './routes/mentors.js'; // mentor programme (client side)
import { publicSuccessFeedRouter } from './routes/successFeed.js'; // anonymised success ticker (public)
import { accessLogRouter } from './routes/accessLog.js'; // "who viewed my documents"
import { companyRequestsRouter } from './routes/companyRequests.js';
import { companyPoolRouter } from './routes/companyPool.js'; // anonymous candidate pool (employer side)
import { accountPoolRouter } from './routes/accountPool.js'; // anonymous candidate pool (client opt-in)
import { twoFactorRouter } from './routes/twoFactor.js';
import { passkeysRouter } from './routes/passkeys.js'; // passkeys (WebAuthn): registration in the profile, passwordless sign-in
import { companyRouter } from './routes/company.js';
import { companyInvoicesRouter } from './routes/companyInvoices.js';
import { companyQuotesRouter, quotePublicRouter } from './routes/quotes.js';
import { vacanciesRouter } from './routes/vacancies.js';
import { jobMatchRouter } from './routes/jobMatch.js'; // public "Sizə uyğun iş" quiz
import { bookingRouter } from './routes/booking.js';
import { reviewsRouter } from './routes/reviews.js';
import { trackRouter } from './routes/track.js';
import { professionHubsRouter } from './routes/professionHubs.js'; // /for/:slug hubs: vacancies of the hub's professions
import { careerPagesRouter } from './routes/careerPages.js'; // career pages (lib/careerPages)
import { countryPagesRouter } from './routes/countryPages.js'; // international candidates pages (lib/countryPages)
import { accountPartnerInterviewsRouter } from './routes/accountPartnerInterviews.js'; // partner-firm interview slots (cabinet)
import { toolsRouter } from './routes/tools.js'; // public tools: analytics beacon, 'e-mail me my result'
import { seoRouter } from './routes/seo.js';
import { guidesRouter } from './routes/guides.js';
import { driveRouter } from './routes/drive.js';
import { driveCreateRouter } from './routes/driveCreate.js';
import { pdfToolsRouter } from './routes/pdfTools.js';
import { driveIntelRouter } from './routes/driveIntel.js';
import { driveCollabRouter } from './routes/driveCollab.js';
import { shareRouter } from './routes/share.js';
import { fileLockedHandler } from './lib/driveCollab/lock.js';
import { sheetsRouter } from './routes/sheets.js';
import { tasksRouter } from './routes/tasks.js';
import { signRouter, signaturesRouter } from './routes/signatures.js';
import { photoCheckRouter } from './routes/photoCheck.js'; // on-demand biometric passport photo check
import { nameCheckRouter } from './routes/nameCheck.js'; // name transliteration checker (passport MRZ vs. typed name)
import { aiRouter } from './routes/ai.js';
import { aiWritingRouter } from './routes/aiWriting.js';
import { companyAiRouter } from './routes/companyAi.js';
import { companyFormsRouter } from './routes/companyForms.js'; // official forms the employer completes and signs
import { companyAvvRouter } from './routes/companyAvv.js'; // AVV (Art. 28 DSGVO): company signs, Triad Vision countersigns
import { trustRouter } from './routes/trust.js'; // public Trust Center data
import { candidateCatalogueRouter } from './routes/candidateCatalogue.js'; // public anonymous candidate catalogue (/kandidaten)
import { companyWorkersRouter } from './routes/companyWorkers.js';
import { companyReportsRouter } from './routes/companyReports.js';
import { companyPipelineRouter } from './routes/companyPipeline.js'; // employer candidate pipeline (board / list / arrivals strip, weekly digest)
import { companyConfiguratorRouter, configuratorPublicRouter } from './routes/configurator.js'; // package configurator (catalogue prices → lead / draft quote)
import { publicAiRouter } from './routes/publicAi.js';
import { aiDocsRouter } from './routes/aiDocs.js';
import { originalsRouter } from './routes/originals.js';
import { campaignPublicRouter } from './routes/campaignPublic.js';
import { aiMailRouter } from './routes/aiMail.js';
import { uploadAiRouter } from './routes/uploadAi.js';
import { clientDataRouter } from './routes/clientData.js';
import { clientProcessRouter } from './routes/clientProcess.js';
import { code95Router } from './routes/code95.js';
import { docProgressRouter } from './routes/docProgress.js'; // client portal: "Sənədlərimin vəziyyəti" process overview
import { siteRouter } from './routes/site.js';
import { growthRouter } from './routes/growth.js';
import { landingRouter } from './routes/landing.js'; // public landing pages (/l/:slug)
import { historyMiddleware } from './lib/history/context.js';
import { callsRouter } from './routes/calls.js';
import { callWebhooksRouter } from './routes/callWebhooks.js';
import { callbackRouter } from './routes/callback.js';
import { livechatRouter } from './routes/livechat.js';
import { candidateShareRouter } from './routes/candidateShare.js';
import { introVideoRouter } from './routes/introVideo.js';
import { skillVideosRouter } from './routes/skillVideos.js'; // candidate skill videos (record / upload, consent)
import { companySkillVideosRouter } from './routes/companySkillVideos.js'; // employer side of the skill videos
import { searchRouter } from './routes/search.js';
import { germanyJobsRouter } from './routes/germanyJobs.js';
import { studyRouter } from './routes/study.js';
import { glossaryRouter } from './routes/glossary.js';
import { externalApplicationsRouter } from './routes/externalApplications.js';
import { compareRouter } from './routes/compare.js';
import { visaChecklistRouter } from './routes/visaChecklist.js';
import { leadMagnetsRouter } from './routes/leadMagnets.js';
import { jobAlertsRouter } from './routes/jobAlerts.js';
import { vacancyRequestsRouter } from './routes/vacancyRequests.js';
import { accountRecognitionRouter } from './routes/accountRecognition.js'; // client portal: recognition status card
import { accountDocTemplatesRouter } from './routes/accountDocTemplates.js'; // client cabinet: prefilled VIDEX sheet, Lebenslauf, Anschreiben (read-only)
import { accountCaseContractsRouter } from './routes/accountCaseContracts.js'; // client portal: Əmək / İş müqaviləsi states
import { accountAuthoritiesRouter } from './routes/accountAuthorities.js'; // client portal: embassy / Ausländerbehörde info (catalogue)
import { accountPermitsRouter } from './routes/accountPermits.js'; // client portal: own permit / passport / insurance expiry dates
import { accountSuccessShareRouter, publicSuccessShareRouter } from './routes/successShare.js'; // "visa approved" share cards + /success/:token
import { accountVisaStoryRouter } from './routes/visaStory.js'; // client 'Your visa story' (Triad Wrapped) + share card
import { googleReviewPublicRouter } from './routes/googleReview.js'; // Google review request: tracked redirect + opt-out
import { budgetRouter } from './routes/budget.js'; // first-month budget calculator (/budget): config, estimate, PDF, portal prefill
import { lifeRouter } from './routes/life.js'; // "Life in Germany" simulator, CBAR EUR→AZN rate, live numbers board
import { forumRouter } from './routes/forum.js'; // client community forum "İcma" (CLIENT only)
import { newsletterRouter } from './routes/newsletter.js'; // monthly newsletter: double opt-in, one-click unsubscribe, cabinet checkbox
import { rateAlertsRouter } from './routes/rateAlerts.js'; // EUR → AZN rate alerts (double opt-in, portal alerts, one-click unsubscribe)
import { pocketGuideRouter } from './routes/pocketGuide.js'; // printable Germany pocket guide PDF (public per language + personalised in the portal)
import { whenInGermanyRouter } from './routes/whenInGermany.js'; // "When could I be in Germany?" estimator (case-history percentiles, daily cache)
import { changes2027Router } from './routes/changes2027.js'; // "What changes on 1 January 2027" (public, from the data freshness registry)
import { rentalDisclosureRouter } from './routes/rentalDisclosure.js'; // Mieterselbstauskunft PDF (DSK-permissible fields, nothing stored) + client prefill
import { realSalariesRouter } from './routes/realSalaries.js'; // real salary database (public ranges, groups with >= 3 workers, monthly snapshot)
import { platformRouter } from './routes/platform.js'; // /platform: product page of the platform for other agencies (status, demo request)
import { familyCheckRouter } from './routes/familyCheck.js'; // public family reunification self-check (rules of lib/family/legal.ts, nothing stored)
import { jobFeedsRouter } from './routes/jobFeeds.js'; // /feeds/*.xml: job board feeds (Indeed, StepStone, generic) behind a secret token
import { brandTextResponses, registerBrandApp } from './lib/brand/index.js'; // white-label brand (API JSON follows it)
import './lib/brand/pdfPatch.js'; // white-label brand in every generated PDF
import { licenseGuard } from './middleware/license.js'; // white-label licence: read-only mode for staff
import { tvRouter } from './routes/tv.js'; // office TV mode: dashboard data + stream behind a read-only display token
import { accountArrivalCertificateRouter, publicArrivalCertificateRouter } from './routes/arrivalCertificate.js'; // "Welcome to Germany" arrival certificate + public check
import { accountReadyRouter, companyReadinessRouter, publicReadyCertificateRouter } from './routes/readyProgress.js'; // Germany Ready: synced practice results, certificate, weekly challenge, employer readiness card
import { futureLetterRouter } from './routes/futureLetter.js'; // letter to my future self (sealed, owner-only)
import { certificatePublicRouter, courseRouter } from './routes/course.js'; // pre-departure course (client) + public certificate verification
import { uploadLinksRouter } from './routes/uploadLinks.js'; // login-free case upload links (/upload/:token), staff side on the admin router
import { accountRuleChangesRouter } from './routes/accountRuleChanges.js'; // client portal: "Qayda dəyişiklikləri" (published rule changes)

type RequestWithRawBody = import('express').Request & { rawBody?: Buffer };

/** Builds the Express app without listening, so tests can drive it with supertest. */
export const createApp = () => {
  const app = express();
  registerBrandApp(app);
  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');
  app.set('etag', 'weak');
  app.use(requestId);
  // Tests only: a response is finished once the audit rows its request fired (void audit) are written, so
  // assertions on AuditLog right after a request never race the write (lib/audit.ts).
  if (config.isTest) {
    app.use((_req, res, next) => {
      const end = res.end.bind(res) as (...a: unknown[]) => typeof res;
      res.end = ((...args: unknown[]) => {
        void auditsSettled().then(() => end(...args));
        return res;
      }) as typeof res.end;
      next();
    });
  }
  app.use(brandTextResponses); // white-label brand in text responses (no-op for the default brand)
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      // The API only returns JSON and files; a strict CSP stops any of it being rendered as a page.
      contentSecurityPolicy: { useDefaults: false, directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      // Same as Caddy (deploy/Caddyfile): 2 years, subdomains, preload-ready.
      hsts: config.isProd ? { maxAge: 63072000, includeSubDomains: true, preload: true } : false,
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );
  app.use(compression());
  // AI training / bulk-copy crawlers and IPs caught by the honeypot get 403 (robots.txt, ai.txt, TDM files and the
  // legal pages stay open). Caddy refuses the same user agents for the pages and assets (deploy/Caddyfile @aibots).
  app.use(aiBotGuard);
  // Public vacancy API for partners: CORS for any origin (no credentials), preflights answered here.
  app.use('/api/public/v1', publicApiCors);
  // Mobile apps send no Origin header, so CORS only applies to browsers.
  app.use(cors({ origin: config.allowedOrigins, credentials: true, maxAge: 600 }));

  // Public CMS images: static, cacheable, no session lookup. The CSP stops an uploaded SVG from running scripts.
  app.use(
    '/uploads',
    express.static(config.uploads.publicDir, {
      maxAge: '7d',
      index: false,
      dotfiles: 'deny',
      setHeaders: (res) => {
        res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    }),
  );

  // Resized WebP copies of the public photos (CMS covers, heroes, stock photos), cached on disk and immutable:
  // before the session / CSRF / no-store middlewares (anonymous, cacheable). lib/imageProxy.ts.
  app.get('/api/img/:w/:file', limiter({ windowMs: 60 * 1000, limit: 300, skip: () => config.isTest }), imageProxyHandler);

  // Keep the raw body: webhook providers (WhatsApp/Meta) sign the exact bytes they sent.
  app.use(express.json({ limit: '3mb', verify: (req, _res, buf) => { (req as RequestWithRawBody).rawBody = buf; } }));
  // Telephony provider webhooks (Twilio / sipgate / fake): no session, no CSRF — each request is signature-checked.
  app.use('/api/calls/webhooks', callWebhooksRouter);
  app.use(cookieParser());
  app.use(loadUser);
  // Responses for a signed-in user (personal data, private files) may only be embedded by our own site: another
  // site cannot pull them in as <img>/<script>/<video> (cross-origin read / Spectre-style leaks). Anonymous
  // responses keep helmet's cross-origin policy (public images in e-mails, OG cards, partner sites).
  app.use((req, res, next) => {
    if (req.user || req.cookieAuth) res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    next();
  });
  app.use(impersonation); // "view as client": req.user = viewed user, read-only (lib/privacy/impersonation.ts)
  app.use(licenseGuard); // licence expired / invalid on a customer instance: staff read-only, clients unaffected
  app.use(csrfGuard);
  app.use(historyMiddleware); // field history: actor / source / request id for every Prisma update
  app.use(maskResponses); // sensitive fields masked for STAFF / ADMIN per settings (lib/privacy/mask.ts)
  app.use(companyAccessGuard); // employer roles (lib/companyAccess): COMPANY logins only, no-op for everyone else
  // A broad per-IP ceiling for everything; sensitive routes add their own tighter limits.
  // (Skipped in tests: hundreds of requests go through one in-process app there.)
  app.use('/api', limiter({ windowMs: 60 * 1000, limit: 600, skip: () => config.isTest }));
  // Bulk copying of the public data by anonymous clients: at most 1500 API calls per 5 minutes per IP (a visitor's
  // page makes a handful). Signed-in users (staff, clients, employers, partners) are not counted.
  app.use('/api', limiter({ windowMs: 5 * 60 * 1000, limit: 1500, skip: (req) => config.isTest || Boolean(req.user) }));
  app.use('/api', noStore);
  // Search engines may read the public answers to render pages (lib/seo.ts RENDER_API_PATHS) but never list them.
  app.use(RENDER_API_PATHS.map((p) => p.replace(/\/$/, '')), (_req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex');
    next();
  });
  app.use('/api', staffAccessGuard); // staff permissions per area × action + case scope (lib/access; defaults = today's access)
  app.use('/api', recordTouchMiddleware); // opened case / client records per hour (anomaly alerts, lib/accessAudit)

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/tv', tvRouter); // office wall TV: display token only (lib/tvDisplay), no session
  app.use('/api/auth/2fa', twoFactorRouter);
  app.use('/api/auth/passkeys', passkeysRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/public/v1', publicApiRouter); // public vacancy API for partners (tvp_ keys, per-key rate limit, CORS *); docs /developers
  app.use('/api/public', publicRouter);
  app.use('/api/cases', scanUploadRouter); // POST /:caseId/documents/scan (before the cases router)
  app.use('/api/scan', scanPdfRouter); // POST /pdf: scanner pages → one PDF for any upload spot
  app.use('/api/cases', casesRouter);
  app.use('/api/files', filesRouter);
  app.use('/api/avatars', avatarsRouter); // optional client profile photo (lib/avatar)
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/devices', devicesRouter);
  app.use('/api/tours', toursRouter);
  app.use('/api/drive/sheets', sheetsRouter);
  app.use('/api/drive/create', driveCreateRouter);
  app.use('/api/drive/pdf-tools', pdfToolsRouter);
  app.use('/api/drive/intel', driveIntelRouter);
  app.use('/api/drive/collab', driveCollabRouter);
  app.use('/api/drive', driveRouter);
  app.use('/api/tasks', tasksRouter);
  app.use('/api/sign', signRouter);
  app.use('/api/photo-check', photoCheckRouter); // "check my passport photo" (signed in, nothing stored)
  app.use('/api/name-check', nameCheckRouter); // Azerbaijani name → MRZ / German spellings, vs. the passport MRZ on file
  app.use('/api/angebot', quotePublicRouter); // public quote link (accept / decline)
  app.use('/api/packages', packagesRouter); // service packages: list, order, order status (token)
  app.use('/api/configurator', configuratorPublicRouter); // public package configurator for employers (catalogue prices, request → lead)
  app.use('/api/share', shareRouter);
  app.use('/api/candidate-share', candidateShareRouter); // employer share link of a candidate (no login)
  app.use('/api/intro-video', introVideoRouter); // candidate's video introduction for employers
  app.use('/api/skill-videos', skillVideosRouter); // candidate's skill videos (staff review, employer consent)
  app.use('/api/signatures', signaturesRouter);
  app.use('/api/admin/impersonate', impersonationRouter); // before the staff-only admin router (req.user is the client then)
  app.use('/api/admin', adminRouter);
  app.use('/api/account/billing', accountBillingRouter); // before the account router
  app.use('/api/account/recognition', accountRecognitionRouter); // read-only Anerkennung status of the own case
  app.use('/api/account/doc-templates', accountDocTemplatesRouter); // prefilled document templates of the own case (lib/docTemplates)
  app.use('/api/account/case-contracts', accountCaseContractsRouter); // two-step case contracts of the own case (lib/caseContracts)
  app.use('/api/account/rule-changes', accountRuleChangesRouter); // rule changes sent to the client (lib/ruleChanges)
  app.use('/api/account/authorities', accountAuthoritiesRouter); // read-only authorities (catalogue) of the own case
  app.use('/api/account/permits', accountPermitsRouter); // residence permit / Blue Card, insurance, passport: days left
  app.use('/api/account/arrival-certificate', accountArrivalCertificateRouter); // arrival certificate PDF (own arrived cases)
  app.use('/api/account/ready', accountReadyRouter); // Germany Ready: practice results sync, points, weekly challenge, certificate PDF
  app.use('/api/account/future-letter', futureLetterRouter); // letter to my future self (sealed; no staff endpoint)
  app.use('/api/account/partner-interviews', accountPartnerInterviewsRouter); // interview times proposed by German partner firms: pick one (lib/partnerFirms)
  app.use('/api/account/success-share', accountSuccessShareRouter); // visa approved: share card (consent, revoke)
  app.use('/api/account/visa-story', accountVisaStoryRouter); // visa approved: 'Your visa story' slides + share card (own case only)
  app.use('/api/account/candidate-pool', accountPoolRouter); // anonymous candidate pool: opt-in + pool details
  app.use('/api/account/readiness', accountReadinessRouter); // Germany readiness score 0–100: sub-scores, next steps, daily snapshots (own data only)
  app.use('/api/account/germany', accountGermanyRouter); // My Germany day (countdown, weather, packing), arrival card, badges
  app.use('/api/account/plus', accountPlusRouter); // family switcher, countdown cards + weather, offline pack (lib/clientPlus)
  app.use('/api/account', accountRouter);
  app.use('/api/company/invoices', companyInvoicesRouter);
  app.use('/api/company/quotes', companyQuotesRouter);
  app.use('/api/company/requests', companyRequestsRouter);
  app.use('/api/company/pool', companyPoolRouter); // anonymous candidate pool: search, profile, shortlist, interest requests
  app.use('/api/company/ai', companyAiRouter);
  app.use('/api/company/skill-videos', companySkillVideosRouter); // approved + consented skill videos of presented candidates
  app.use('/api/company/forms', companyFormsRouter); // Erklärung zum Beschäftigungsverhältnis: complete + sign
  app.use('/api/company/avv', companyAvvRouter); // AVV: hidden until the owner approved the template
  app.use('/api/company/workers', companyWorkersRouter); // "my workers" panel, worker drawer, CSV / Excel export
  app.use('/api/company/readiness-profile', companyReadinessRouter); // consent-gated readiness card (own workers) + pool bands
  app.use('/api/company/access', companyAccessRouter); // employer roles: GET /me (own role + permissions)
  app.use('/api/company/team', companyTeamRouter); // employer team: invite / list / deactivate colleagues (owner)
  app.use('/api/company/reports', companyReportsRouter); // monthly employer reports (list, PDF, e-mail opt-out)
  app.use('/api/company/pipeline', companyPipelineRouter); // candidate pipeline + weekly digest preference
  app.use('/api/company/configurator', companyConfiguratorRouter); // package configurator → DRAFT quote for staff review
  app.use('/api/company', companyRouter);
  app.use('/api/vacancies', vacanciesRouter);
  app.use('/api/job-match', jobMatchRouter); // public quiz → matching open vacancies (no employer names)
  app.use('/api/booking', bookingRouter);
  app.use('/api/guides', guidesRouter); // public topic guides (SEO)
  app.use('/api/search', searchRouter); // public site search (guides, visas, services, FAQ, news, jobs, events, tools)
  app.use('/api/reports', quarterlyReportsRouter); // published quarterly labour mobility reports: list + PDF (aggregates k ≥ 3 only)
  app.use('/api/study', studyRouter); // Study in Germany: programme catalogue (curated by staff) + "apply via Triad Vision"
  app.use('/api/glossary', glossaryRouter); // German bureaucracy glossary (static terms, lib/glossary)
  app.use('/api/trust', trustRouter); // Trust Center (public)
  app.use('/api/candidate-catalogue', candidateCatalogueRouter); // anonymous k-anonymous candidate groups (public)
  app.use('/api/germany-jobs', germanyJobsRouter); // German job / Ausbildung search (external listings: the candidate applies directly; /apply answers 410)
  app.use('/api/compare-visas', compareRouter); // "which visa fits me?" comparison table + FAQ
  app.use('/api/visa-checklist', visaChecklistRouter); // public document checklist generator (/visa-document-checklist)
  app.use('/api/lead-magnets', leadMagnetsRouter); // e-book lead magnets: form → Inquiry + signed download link
  app.use('/api/vacancy-requests', vacancyRequestsRouter); // "Vakansiya sorğusu" (guests + clients)
  app.use('/api/job-alerts', jobAlertsRouter); // "notify me about new jobs" (double opt-in, digests)
  app.use('/api/growth', growthRouter); // start-date calculator, placement map, info sessions, client referrals
  app.use('/api/budget', budgetRouter); // first-month budget in Germany (public + client portal prefill)
  app.use('/api/life', lifeRouter); // Life in Germany simulator + live numbers board (public)
  app.use('/api/forum', forumRouter); // client community forum (lib/forum)
  app.use('/api/newsletter', newsletterRouter); // monthly newsletter (lib/newsletter)
  app.use('/api/rate-alerts', rateAlertsRouter); // EUR → AZN rate alerts (public double opt-in + client portal)
  app.use('/api/pocket-guide', pocketGuideRouter); // Germany pocket guide PDF: A5 pages / A4 booklet (public), personalised (/mine, clients)
  app.use('/api/platform', platformRouter); // platform for other agencies: demo request → SaaS lead (owner instance only)
  app.use('/api/when-in-germany', whenInGermanyRouter); // arrival-month estimator (public, aggregates only)
  app.use('/api/changes-2027', changes2027Router); // "what changes on 1 January 2027" (public, registry-based, no DB)
  app.use('/api/rental-disclosure', rentalDisclosureRouter); // Mieterselbstauskunft generator (public PDF, client prefill)
  app.use('/api/real-salaries', realSalariesRouter); // real salaries of placed workers (public, k-anonymous ranges only)
  app.use('/api/family-check', familyCheckRouter); // family reunification self-check (public, no case)
  app.use('/api/landing', landingRouter); // landing pages: page, view counter, form → Inquiry
  app.use('/api/reviews', reviewsRouter);
  app.use('/api/track', trackRouter);
  app.use('/api/career', careerPagesRouter); // career pages: hub SEO blocks, /ausbildung/:slug, /cities/:slug (public, lib/careerPages)
  app.use('/api/countries', countryPagesRouter); // international candidates: /countries hub + country pages (public, en/de/ru, lib/countryPages)
  app.use('/api/profession-hubs', professionHubsRouter); // profession hubs (/for/:slug): open vacancies by canonical profession
  app.use('/api/tools', toolsRouter); // tool counters (cookie-less), 'e-mail me my result' + confirm / unsubscribe (lib/toolLeads)
  app.use('/api/messaging-plus', messagingPlusRouter); // translation, three-party threads, voice messages
  app.use('/api/messaging', messagingRouter);
  app.use('/api/documents', documentsRouter);
  app.use('/api/journey', journeyRouter);
  app.use('/api/family', familyRouter); // family members (Familiennachzug): details + checklists per member
  app.use('/api/german', germanRouter); // German language progress: goal, courses, exams, certificate
  app.use('/api/interview-calendar', interviewCalendarRouter); // employer free hours, candidate picks the interview time
  app.use('/api/interviews', interviewsRouter);
  app.use('/api/v1', partnerRouter);
  app.use('/api/calendar', calendarRouter);
  app.use('/api/mail', mailRouter);
  app.use('/api/mailbox', mailboxRouter);
  app.use('/api/mail-autoconfig', mailAutoconfigRouter); // public: Thunderbird autoconfig + Outlook autodiscover (Caddy routes them here)
  app.use('/api/chat', chatRouter);
  app.use('/api/events', eventsRouter);
  app.use('/api/contacts', contactsRouter);
  app.use('/api/workspace', workspaceRouter);
  app.use('/api/agent', agentPortalRouter);
  app.use('/api/partner', partnerPortalRouter);
  app.use('/api/partner-sharing', partnerSharingRouter); // client: consent to share data with the owning partner
  app.use('/api/legal', legalRouter); // versioned AGB / privacy / cookie texts, re-acceptance, cookie consent log
  app.use('/api/waiting-room', waitingRoomRouter); // client "while you wait" lessons, exercises, checklists
  app.use('/api/learning-progress', learningProgressRouter); // interview simulator, German course, life guide progress
  app.use('/api/privacy/access-log', accessLogRouter); // before the privacy centre router
  app.use('/api/privacy', privacyRouter);
  app.use('/api/cv', cvRouter);
  app.use('/api/external-applications', externalApplicationsRouter); // client portal: earlier "apply via Triad Vision" applications (read-only history)
  app.use('/api/vault', vaultRouter);
  app.use('/api/arrival', arrivalRouter);
  app.use('/api/housing', housingRouter);
  app.use('/api/interview-prep', interviewPrepRouter);
  app.use('/api/surveys', surveysRouter);
  app.use('/api/pulse', stagePulseRouter); // short stage survey, client side (own cases only)
  app.use('/api/check-ins', checkInsRouter);
  app.use('/api/account/help-sessions', accountHelpSessionsRouter); // client asks staff to look at their screen (WebRTC signalling relay)
  app.use('/api/visit', visitRouter); // walk-in queue tickets (no login, honeypot + per-IP limits)
  app.use('/api/account/family-links', accountFamilyLinksRouter); // client creates / revokes read-only family tracking links
  app.use('/api/family-track', familyTrackRouter); // public: first name + stage + progress only
  app.use('/api/account/telegram', accountTelegramRouter); // client links / unlinks the Telegram bot (CLIENT only)
  app.use('/api/telegram', telegramWebhookRouter); // Telegram webhook (secret in the path + header; no session)
  app.use('/api/account/mentors', accountMentorsRouter); // mentor programme: browse, request, answer (CLIENT only)
  app.use('/api/public/success-feed', publicSuccessFeedRouter); // anonymised recent visa / arrival events (cached)
  app.use('/api/ai-docs', aiDocsRouter);
  app.use('/api/ai-mail', aiMailRouter);
  app.use('/api/upload-ai', uploadAiRouter); // smart uploads: recognition proposals + scan quality
  app.use('/api/client-data', clientDataRouter); // questionnaires, data confirmation, document guides (portal)
  app.use('/api/client-process', clientProcessRouter); // ball in court, client tasks, office visits (portal / app)
  app.use('/api/code95', code95Router); // "Cod 95 müraciəti" after the visa: own cases only (lib/code95)
  app.use('/api/doc-progress', docProgressRouter); // own cases only: steps, documents per status, team stage (informational)
  app.use('/api/ai', aiRouter);
  app.use('/api/ai-writing', aiWritingRouter);
  app.use('/api/public-ai', publicAiRouter);
  app.use('/api/calls', callsRouter); // click-to-call, call log, notes / AI summary, callback requests (staff)
  app.use('/api/callback', callbackRouter); // public / portal "call me back" requests
  app.use('/api/livechat', livechatRouter); // AI advisor → human live chat (visitor token + staff queue)
  app.use('/api/originals', originalsRouter); // physical originals, QR labels, drive retention + storage report
  app.use('/api/site', siteRouter); // web push (PWA), public status check, "Problem bildir" reports
  app.use('/api/success', publicSuccessShareRouter); // public success share page data, card PNGs, lead form
  app.use('/api/ready-certificates', publicReadyCertificateRouter); // public Germany Ready check (initials, date, level, activity count)
  app.use('/api/r/review', googleReviewPublicRouter); // Google review link (click counter) + opt-out
  app.use('/api/course', courseRouter); // pre-departure course: lessons, video, quizzes, certificate PDF (CLIENT)
  app.use('/api/arrival-certificates', publicArrivalCertificateRouter); // public arrival certificate check (number, first name + initial, date)
  app.use('/api/certificates', certificatePublicRouter); // public course certificate check (initials, course, date)
  app.use('/api/upload-links', uploadLinksRouter); // public login-free upload page data + file upload (token, rate limited)
  app.use('/api', campaignPublicRouter); // campaigns: /o/:token.gif, /c/:token/:link, /unsubscribe/:token

  app.use('/feeds', jobFeedsRouter); // job board XML feeds (Caddy forwards /feeds/* here)
  // /sitemap.xml, /robots.txt and /api/seo/* (Caddy forwards the first two here).
  app.use(seoRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'NOT_FOUND' });
  });
  app.use(fileLockedHandler);
  app.use(errorHandler);
  return app;
};
