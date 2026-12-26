// Importing these modules registers their jobs with the scheduler.
import './retention.js'; // DSGVO document retention
import './inquiryRetention.js'; // DSGVO anonymisation of old, closed, not converted leads
import './reminders.js'; // appointment / missing-documents / passport / staff-SLA reminders, review invitations
import './booking.js'; // consultation reminders
import './clientProcess.js'; // client task reminders (2 d / due day / overdue Ã—3), office visit reminders (24 h / 2 h)
import './invoices.js'; // overdue invoices
import './drive.js'; // recycle-bin purge
import './tasks.js'; // task deadline reminders
import './messaging.js'; // WhatsApp/SMS outbound retries and log pruning
import './ocr.js'; // passport OCR (MRZ) for new uploads
import './webhooks.js'; // partner webhook deliveries with retry
import './interviews.js'; // interview reminders (24 h / 1 h)
import './mail.js'; // mailbox sync (IMAP) and snooze wake-ups
import './calendar.js'; // event reminders
import './workspace.js'; // announcement expiry, poll closing, leave reminders
import './signatures.js'; // e-signature reminders (3 / 7 days), expiry, completion retries
import './agents.js'; // agent commission housekeeping
import './translations.js'; // translation order reminders
import './privacy.js'; // privacy request deadlines
import './vault.js'; // vault document expiry reminders
import './arrival.js'; // arrival / pickup reminders
import './housing.js'; // Anmeldung appointment reminders (3 d / 1 d / morning) + two-week deadline warnings
import './clientsExcel.js'; // super admin's Excel of all clients
import './surveys.js'; // satisfaction surveys after visa approval / case closure
import './screenHelp.js'; // live screen-share help: close waiting (10 min) / active (60 min) sessions
import './walkInQueue.js'; // walk-in queue: close tickets at end of Baku day, delete visitor rows after 30 days
import './googleReviews.js'; // one Google review request per client after approval / arrival (low survey score → staff task)
import './expiry.js'; // document expiry warnings (client, staff, daily admin digest)
import './workflowReturnRefused.js'; // data migration: cases of the removed Ablehnung stage are returned to the client folders
import './driveIndex.js'; // drive full-text index (text layer, DOCX, XLSX, OCR)
import './aiBriefing.js'; // daily AI briefing e-mail for opted-in admins (08:00 Baku)
import './originals.js'; // overdue physical originals (given out / apostille / courier) → assigned staff
import './retention-drive.js'; // DSGVO retention of drive client folders (archive, warnings, recycle bin)
import './aiMgmt.js'; // weekly management report (Monday 08:00 Baku) + security alert rules (every 10 min)
import './uploadAi.js'; // smart uploads: finish recognitions left pending by a restart
import './quotes.js'; // quotes (Angebote): expiry + reminder to the employer before expiry
import './campaigns.js'; // campaigns: scheduled start + throttled sending of the queue (every 10 s)
import './duplicates.js'; // duplicate client detection (nightly full scan)
import './reports.js'; // scheduled report e-mails (report builder)
import './german.js'; // German language: exam registration deadline, exam day-before, course start
import './growth.js'; // info-session reminders (24 h / 1 h) + client referral stages / rewards
import './jobAlerts.js'; // job alert digests (≤ 1 per alert per day) + purge of unconfirmed / unsubscribed alerts
import './timeCare.js'; // staff timer idle protection (10 / 12 h) + post-arrival check-ins (1 / 3 / 6 months)
import './postArrivalCare.js'; // churn risk (twice a day), residence-title renewal cases + probation-end reminders
import './permits.js'; // permit expiry reminders after arrival: residence permit / Blue Card, passport, health insurance (90 / 60 / 30 days)
import './calls.js'; // callback reminders (10 min before) + live chats nobody accepted in 2 min
import './automation.js'; // automation rules (event queue, delayed actions, time triggers) + absence handover
import './clientData.js'; // reminders for unsubmitted questionnaires
import './clientBilling.js'; // client invoices: DATE instalments, overdue + reminders (3 / 10 days) + staff task, package order activation retries
import './employerReports.js'; // monthly employer PDF report (1st of the month, 08:00 Baku) to the company's portal users
import './employerPipeline.js'; // weekly employer pipeline digest (Monday 08:00 Baku, opt-in per portal user)
import './recognition.js'; // Anerkennung + § 81a deadline reminders / escalation, signed Vollmacht pick-up
import './license.js'; // white-label licence re-check (daily)
import './course.js'; // pre-departure course: auto-enrollment + reminder after 7 days without progress
import './imageCache.js'; // daily: resized public image cache (/api/img) kept under its size cap
import './publicUploads.js'; // nightly: unreferenced public upload files (CMS, vacancy photos, logos) older than 7 days
import './jobFeeds.js'; // BA Jobbörse HR-BA-XML upload (off until partner id + certificate are entered)
import './partnerContracts.js'; // employer / partner contracts: lifecycle (active / expired / auto-renew) + expiry reminders; official-form extras → Company columns
import './phoneReminders.js'; // WhatsApp / SMS reminders before embassy appointments, German exams, bookings and interviews (configurable lead times)
import './employerArrival.js'; // employer arrival checklist: reminder to the company before the first work day when items are open
import './staffDigest.js'; // staff morning digest e-mail (08:00-12:00 Baku, once per day, from the own my-work queue; per-user opt-out)
import './caseNeedsStaff.js'; // "a case needs you": in-app notification when a case enters a staff-action state (once per case + step + status)
import './sitemapSubmit.js'; // weekly: the sitemap to Google again
import './searchKeywords.js'; // Search Console keyword tracker: daily history of the tracked keywords
import './indexNow.js'; // IndexNow: new / changed sitemap URLs pushed to Bing, Yandex & co. every 3 h
import './toolLeads.js'; // 'e-mail me my result': one follow-up 3 days after a confirmed opt-in + purge of old lead rows
import './germanyJobs.js'; // Germany job search: free Arbeitnow feed refreshed at most hourly (in memory + small file cache)
import './backupCheck.js'; // weekly backup restore test result (deploy/backup-verify.sh -> Setting ops:backupCheck) -> admin notification + e-mail, stale warning
import './realSalaries.js'; // real salary database: new public snapshot once per Baku month (ranges of groups with >= 3 workers)
import './dataFreshness.js'; // daily: data freshness registry — admin reminder 30 days before and on each review due date
import './futureLetters.js'; // letter to my future self: delivered once on arrival or the client's fallback date (every 3 h)
import './rateAlerts.js'; // EUR → AZN rate alerts: after the daily CBAR fetch, one e-mail per met alert (then paused), 6-month expiry, purge
import './accessAudit.js'; // Access Center › Audit: quarterly access review (days 1–7 of a quarter, once) + access anomaly alerts every 10 min
import './browserErrors.js'; // browser error log: daily digest of new error groups to the admins + 30-day retention
import './driveCaseLinks.js'; // drive: client folder marks, İş axını case links by name, left-behind client folders hidden from partners
import './docLink.js'; // linked case documents: matching accepted documents of the initial / embassy list filled into the other (once after start, then daily)
import './weeklyReport.js'; // Monday 07:00 Berlin: weekly KPI PDF to the super admins (once per ISO week)
import './newsletter.js'; // monthly newsletter: batched sending of approved issues, monthly draft (admin approves), DSGVO purge
import './appointmentPassed.js'; // embassy appointment time passed: staff asked to confirm the hand-in (one click → MARK_LODGED)
import './greetings.js'; // automatic client greetings: birthday, visa anniversary, first work day (09:00 Baku, once a year each)
import './messageFiles.js'; // case chat: unsent uploads older than a day, orphaned chat files / profile photos
import './cannedReplies.js'; // one-time starter set of team canned replies (only while the team has none)
