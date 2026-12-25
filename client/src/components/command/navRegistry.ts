import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  MonitorPlay,
  Sun,
  AtSign,
  Banknote,
  Bell,
  BarChart3,
  ChartNoAxesCombined,
  BookOpen,
  BookOpenText,
  BookUser,
  Bot,
  Briefcase,
  BriefcaseBusiness,
  Bug,
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  CalendarHeart,
  ClipboardList,
  Copy,
  Eye,
  FileBarChart2,
  FileImage,
  FileSearch,
  FileSignature,
  FileText,
  FolderKanban,
  FolderOpen,
  Gauge,
  Globe,
  GraduationCap,
  Handshake,
  HardDrive,
  HeartHandshake,
  Headset,
  HelpCircle,
  History,
  Hourglass,
  KanbanSquare,
  Languages,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  LifeBuoy,
  ListChecks,
  ListTodo,
  Mail,
  MailCheck,
  MailWarning,
  Megaphone,
  MessageCircleQuestion,
  MessageSquareQuote,
  MessageSquareText,
  MessagesSquare,
  Newspaper,
  Package,
  PanelsTopLeft,
  PenLine,
  PhoneCall,
  PlaneLanding,
  Medal,
  Plug,
  Receipt,
  Rocket,
  Route,
  Rss,
  Scale,
  Settings,
  Sheet,
  ShieldAlert,
  ShieldCheck,
  ShieldHalf,
  Smile,
  Sparkles,
  Star,
  Target,
  Timer,
  ToggleRight,
  TrendingUp,
  UserSearch,
  Users,
  UsersRound,
  Vault,
  Video,
  Wallet,
  Clapperboard,
  Wand2,
  Workflow,
  ScrollText,
  ClipboardCheck,
  BookOpenCheck,
  Signature as SignatureIcon,
  Palette,
  PieChart,
  BadgeCheck,
  Stamp,
  KeyRound,
  Send,
  Landmark,
  Store,
  ScanEye,
  Network,
} from 'lucide-react';
// Relative (not '@/'): the server unit tests load this module directly (tests/unit/adminNavRegistry.test.ts).
import { hasMinRole, type Role } from '../../lib/types';

/**
 * One list of every staff page (admin + workspace). The command palette (Ctrl+K) offers all of them under
 * "Go to"; the admin sidebar shows the user's desk (DESK_ITEMS), favourites, recent pages and the hubs (HUBS:
 * 12 sections whose pages appear as tabs above each page). Role rules match the routes in App.tsx
 * (`RequireAuth roles`): `adminOnly` = ADMIN+, `superOnly` = SUPER_ADMIN. `module` = optional feature a
 * SUPER_ADMIN can switch off (System → Modules); a disabled module hides the page everywhere in the menu.
 */

/** Former sidebar groups; still used as the sub-line of a page in Ctrl+K. */
export type NavGroupKey = 'today' | 'work' | 'clients' | 'employers' | 'comms' | 'finance' | 'site' | 'system';

export const NAV_GROUPS: { key: NavGroupKey; icon: LucideIcon }[] = [
  { key: 'today', icon: LayoutDashboard },
  { key: 'work', icon: FolderKanban },
  { key: 'clients', icon: Users },
  { key: 'employers', icon: Building2 },
  { key: 'comms', icon: MessageSquareText },
  { key: 'finance', icon: Wallet },
  { key: 'site', icon: Layers },
  { key: 'system', icon: Settings },
];

// ─── Modules (System → Modules, SUPER_ADMIN) ───────────────────────────

// MODULE_KEYS / ModuleKey live in ./moduleKeys.ts (the public /platform page imports them without this registry).
import { MODULE_KEYS, type ModuleKey } from './moduleKeys';
export { MODULE_KEYS, type ModuleKey };
export type ModuleFlags = Partial<Record<ModuleKey, boolean>>;

/** A module is on unless it was switched off explicitly (unknown / not loaded yet = on). */
export const moduleOn = (modules: ModuleFlags | undefined, key: ModuleKey | undefined) => !key || modules?.[key] !== false;

export interface StaffNavItem {
  /** Stable id: favourites, recents, usage statistics and synonyms refer to it. */
  id: string;
  to: string;
  /** Full i18n key of the label. */
  labelKey: string;
  icon: LucideIcon;
  area: 'admin' | 'workspace';
  /** Former sidebar group (sub-line in Ctrl+K). */
  group?: NavGroupKey;
  end?: boolean;
  adminOnly?: boolean;
  superOnly?: boolean;
  /** Live counter shown on the sidebar item. */
  badge?: 'today' | 'training' | 'inbox' | 'browserErrors' | 'cases' | 'users' | 'screenHelp';
  /** Optional feature (System → Modules); hidden when switched off. */
  module?: ModuleKey;
  /** White-label: only on the owner's own instance (INSTANCE_ROLE=owner), e.g. the list of customer agencies. */
  ownerOnly?: boolean;
  /** Staff permission area of the page (server lib/access): hidden without `view` on it. Cosmetic only — the API enforces. */
  perm?: PermArea;
  /** Access Center: SUPER_ADMIN, or an ADMIN granted "manage access". */
  manageAccessOnly?: boolean;
  /** Page kept for existing data (route + deep links work) but never shown in menus: the public site has one message form that lands in Mail. */
  retired?: boolean;
}

// ─── Staff permissions (GET /api/admin/me/permissions; navPrefs.ts sets them) ──────────────────────────

/** Areas of the server's permission engine (server/src/lib/access/types.ts). */
export type PermArea = 'cases' | 'clients' | 'documents' | 'finance' | 'employers' | 'partners' | 'content' | 'settings' | 'drive' | 'reports' | 'communications' | 'analytics';
export interface StaffPermissions {
  matrix: Partial<Record<PermArea, string[]>>;
  manageAccess: boolean;
}

// Unknown (not loaded yet) = everything visible, as before the permission engine.
let staffPerms: StaffPermissions | null = null;
export const setStaffPermissions = (p: StaffPermissions | null | undefined) => {
  staffPerms = p ?? null;
};

/** Page → permission area (pages not listed are personal / neutral and always shown). */
const PERM_OF: Record<string, PermArea> = {
  cases: 'cases', kanban: 'cases', recognition: 'cases', dataQuality: 'cases', accelerated: 'cases', authorities: 'cases', arrivals: 'cases', visas: 'cases',
  partnerHousing: 'cases', queue: 'cases', screenHelp: 'cases', checkIns: 'cases', familyReunion: 'cases', caseForms: 'cases', teamLoad: 'cases',
  review: 'documents', requirements: 'documents', signatures: 'documents', countersign: 'documents', officialForms: 'documents', expiring: 'documents',
  originals: 'documents', coverLetterTemplates: 'documents', translations: 'documents', contractTemplates: 'documents', docsAudit: 'documents',
  clientTasks: 'clients', germanyReady: 'clients', examDates: 'clients', candidates: 'clients', skillVideos: 'clients', mentors: 'clients', register: 'clients',
  duplicates: 'clients', privacyRequests: 'clients', bookings: 'clients',
  referralPartners: 'partners', referrers: 'partners', publicApiKeys: 'partners', agents: 'partners',
  companies: 'employers', employerChecklist: 'employers', realSalaries: 'employers', vacancies: 'employers', jobChannels: 'employers',
  candidateRequests: 'employers', candidatePool: 'employers', interviews: 'employers', employmentContracts: 'employers', interviewPrep: 'employers',
  inbox: 'communications', messaging: 'communications', mailboxes: 'communications', emailDelivery: 'communications', campaigns: 'communications', ruleChanges: 'communications', forum: 'communications', newsletter: 'communications',
  calls: 'communications', surveys: 'communications', 'ws.mail': 'communications', 'ws.chat': 'communications', 'ws.contacts': 'communications',
  'ws.liveChats': 'communications',
  invoices: 'finance', clientInvoices: 'finance', packages: 'finance', accounting: 'finance', settlements: 'finance', finance: 'finance',
  profitability: 'finance', quotes: 'finance', 'ws.settlements': 'finance',
  reports: 'reports', quarterlyReport: 'reports',
  overview: 'analytics', analytics: 'analytics', yearReview: 'analytics', bizAnalytics: 'analytics', weeklyReports: 'analytics',
  toolAnalytics: 'analytics', searchPerformance: 'analytics', oversight: 'analytics', tvDisplay: 'analytics',
  services: 'content', visaCategories: 'content', partners: 'content', visaSamples: 'content', testimonials: 'content', stats: 'content',
  faqs: 'content', posts: 'content', journey: 'content', events: 'content', reviews: 'content', docGuides: 'content', studyProgrammes: 'content',
  waitingRoom: 'content', preCourse: 'content', siteTools: 'content', cityCosts: 'content', dataFreshness: 'content', pastPlacements: 'content',
  landingPages: 'content', leadMagnets: 'content', guides: 'content', legal: 'content',
  users: 'settings', settings: 'settings', history: 'settings', automation: 'settings', integrations: 'settings', problemReports: 'settings', browserErrors: 'settings',
  'ws.drive': 'drive',
};

// White-label instance role from GET /admin/me/nav (navPrefs.ts sets it); unknown = not the owner's instance.
let ownerInstance = false;
export const setOwnerInstance = (v: boolean) => {
  ownerInstance = v;
};

const a = (id: string, to: string, icon: LucideIcon, group: NavGroupKey | undefined, extra: Partial<StaffNavItem> = {}): StaffNavItem => ({
  id,
  to,
  labelKey: `admin.nav.${id}`,
  icon,
  area: 'admin',
  group,
  ...(PERM_OF[id] ? { perm: PERM_OF[id] } : {}),
  ...extra,
});

const content = (id: string, resource: string, icon: LucideIcon): StaffNavItem =>
  a(id, `/admin/content/${resource}`, icon, 'site', { adminOnly: true });

const w = (id: string, path: string, icon: LucideIcon, module?: ModuleKey): StaffNavItem => ({
  id: `ws.${id}`,
  to: `/workspace/${path}`,
  labelKey: `workspace.nav.${id}`,
  icon,
  area: 'workspace',
  module,
  ...(PERM_OF[`ws.${id}`] ? { perm: PERM_OF[`ws.${id}`] } : {}),
});

export const STAFF_NAV: StaffNavItem[] = [
  // Bu gün
  a('today', '/admin/today', ListChecks, 'today', { badge: 'today' }),
  a('inbox', '/admin/inbox', MessagesSquare, 'today', { badge: 'inbox' }), // client conversations + client profile side by side (phone "Mesajlar" tab); badge = unanswered threads
  a('myDay', '/admin/my-day', Sun, 'today'),
  a('dashboard', '/admin/dashboard', LayoutDashboard, 'today', { end: true }),
  a('workspace', '/workspace/home', LayoutGrid, 'today'),
  // İşlər
  a('cases', '/admin/cases', FolderKanban, 'work', { badge: 'cases' }), // badge = open cases waiting for staff action (client signed, documents to review)
  a('review', '/admin/review', ScanEye, 'work'), // fast document review queue (J / K / A / R / S / Z)
  a('kanban', '/admin/kanban', KanbanSquare, 'work'),
  a('tasks', '/admin/tasks', ListTodo, 'work'),
  a('clientTasks', '/admin/client-tasks', ClipboardList, 'work'),
  a('requirements', '/admin/requirements', ListChecks, 'work'),
  a('signatures', '/admin/signatures', FileSignature, 'work'),
  a('countersign', '/admin/countersign', SignatureIcon, 'work', { adminOnly: true }), // Triad Vision countersignature of service contracts
  a('trust', '/admin/trust', ShieldCheck, 'system', { adminOnly: true }), // Trust Center facts + AVV template approval / agreements
  a('officialForms', '/admin/official-forms', FileText, 'work'), // official fillable PDFs: templates + mapping (ADMIN edits, STAFF uses)
  a('expiring', '/admin/expiring', Hourglass, 'work'),
  a('visas', '/admin/visas', Stamp, 'work'), // Vizalar: issued visas (approved cases), scans, validity, export
  a('recognition', '/admin/recognition', GraduationCap, 'work'), // Anerkennung procedures of all cases
  a('dataQuality', '/admin/data-quality', ClipboardCheck, 'work'), // active cases with missing data, scored worst first
  a('accelerated', '/admin/accelerated', Rocket, 'work'), // § 81a accelerated skilled-worker procedures
  a('authorities', '/admin/authorities', Landmark, 'work'), // authorities catalogue: Botschaft / Ausländerbehörde / … (STAFF read, ADMIN+ edit)
  a('originals', '/admin/originals', Vault, 'work', { module: 'originals' }),
  a('arrivals', '/admin/arrivals', PlaneLanding, 'work'),
  a('germanyReady', '/admin/germany-ready', Medal, 'work'), // Germany Ready practice certificates (revoke) + weekly challenge order (ADMIN+ edit)
  a('partnerHousing', '/admin/partner-housing', KeyRound, 'work'), // partner landlords (ADMIN+ edit, STAFF+ propose) + Anmeldung deadlines
  a('checkIns', '/admin/check-ins', HeartHandshake, 'work', { module: 'checkIns' }),
  a('queue', '/admin/queue', Users, 'work'), // walk-in queue (QR /visit)
  a('mentors', '/admin/mentors', HeartHandshake, 'clients'), // mentor programme: profiles + requests, deactivate with a reason
  a('screenHelp', '/admin/screen-help', MonitorPlay, 'work', { badge: 'screenHelp' }), // "Ekranımı göstər": client screen-share help requests
  a('familyReunion', '/admin/family-reunion', UsersRound, 'work'), // Familiennachzug: families with members joining later
  a('examDates', '/admin/exam-dates', CalendarClock, 'work', { module: 'examDates' }),
  a('journey', '/admin/journey', Route, 'work', { module: 'journey' }),
  a('shifts', '/admin/shifts', CalendarRange, 'work', { module: 'shifts' }), // team calendar: shifts, leave, handovers
  // Müştərilər
  a('users', '/admin/users', Users, 'clients', { badge: 'users' }), // badge = clients registered since this page was last opened
  a('candidates', '/admin/candidates', UserSearch, 'clients'),
  a('skillVideos', '/admin/skill-videos', Clapperboard, 'clients'), // candidates' skill videos: review queue (approve / reject)
  a('register', '/admin/register', Sheet, 'clients'),
  a('duplicates', '/admin/duplicates', Copy, 'clients', { adminOnly: true }),
  a('privacyRequests', '/admin/privacy-requests', ShieldHalf, 'clients', { adminOnly: true }),
  a('referralPartners', '/admin/partners', Handshake, 'clients', { module: 'referrals' }),
  a('referrers', '/admin/referrers', Network, 'clients', { module: 'referrals' }), // Baku referrers: tree (pyramid, no commissions) + sub-referrer approvals
  a('publicApiKeys', '/admin/public-api-keys', Plug, 'clients', { adminOnly: true }), // public vacancy API keys of partners + usage (ADMIN+)
  // İşəgötürənlər
  // Owner decision: "Şirkətlər" (employer companies) is hidden from the menus, hubs, Ctrl+K and work profiles (retired);
  // the route, data and links from other pages (vacancy, case, interview → company) keep working.
  a('companies', '/admin/companies', Building2, 'employers', { retired: true }),
  a('employerChecklist', '/admin/employer-checklist-templates', ClipboardCheck, 'employers'), // employer arrival checklist templates (STAFF read, ADMIN+ edit)
  a('realSalaries', '/admin/real-salaries', Banknote, 'employers'), // real salary database: contract records, exclusions (STAFF), recompute (ADMIN+)
  a('vacancies', '/admin/vacancies', BriefcaseBusiness, 'employers'),
  a('jobChannels', '/admin/job-channels', Rss, 'employers', { adminOnly: true }), // job board feeds: Indeed, StepStone, BA Jobbörse, generic XML
  a('candidateRequests', '/admin/candidate-requests', UsersRound, 'employers'),
  a('candidatePool', '/admin/candidate-pool', UserSearch, 'employers'), // anonymous candidate pool: consent, employer interest requests, view log
  a('quotes', '/admin/quotes', FileSignature, 'employers', { adminOnly: true, module: 'quotes' }),
  a('interviews', '/admin/interviews', Video, 'employers'),
  a('employmentContracts', '/admin/employment-contracts', FileText, 'employers'),
  a('interviewPrep', '/admin/interview-prep', MessageCircleQuestion, 'employers', { module: 'interviewPrep' }),
  // Ünsiyyət
  a('notifications', '/admin/notifications', Bell, undefined), // notification center history + settings (header bell "Bütün bildirişlər")
  a('messaging', '/admin/messaging', MessageSquareText, 'comms'),
  a('cannedReplies', '/admin/canned-replies', MessageSquareQuote, 'comms'), // canned replies for the "/" picker in composers
  a('coverLetterTemplates', '/admin/cover-letter-templates', PenLine, 'employers', { adminOnly: true }), // Anschreiben templates for "apply via Triad Vision"
  a('mailboxes', '/admin/mailboxes', AtSign, 'system', { adminOnly: true }), // our own @domain mailboxes (Team hub, next to users)
  a('emailDelivery', '/admin/email-delivery', MailWarning, 'comms', { adminOnly: true }), // deliverability: bounces, suppression list, SPF/DKIM/DMARC
  a('mailTriage', '/admin/ai/mail-triage', MailCheck, 'comms', { superOnly: true, module: 'aiAssistant' }),
  a('campaigns', '/admin/campaigns', Megaphone, 'comms', { adminOnly: true, module: 'campaigns' }),
  a('forum', '/admin/forum', UsersRound, 'comms'), // İcma moderasiyası: client forum reports, hide / lock / pin, bans (ADMIN+), posts as Triad Vision
  a('newsletter', '/admin/newsletter', Newspaper, 'comms', { adminOnly: true }), // monthly newsletter: auto draft, edit, preview, approve, batched sending
  a('ruleChanges', '/admin/rule-changes', Scale, 'comms'), // rule-change notices to affected clients (publish ADMIN+)
  a('calls', '/admin/calls', PhoneCall, 'comms', { module: 'calls' }),
  a('bookings', '/admin/bookings', CalendarClock, 'comms', { module: 'bookings' }),
  a('events', '/admin/events', CalendarHeart, 'comms', { module: 'events' }),
  a('announcements', '/admin/announcements', Megaphone, 'comms', { module: 'announcements' }),
  a('surveys', '/admin/surveys', Smile, 'comms', { module: 'surveys' }),
  a('reviews', '/admin/reviews', Star, 'comms', { module: 'reviews' }),
  // Maliyyə
  a('invoices', '/admin/invoices', Receipt, 'finance', { adminOnly: true }),
  a('clientInvoices', '/admin/client-invoices', Receipt, 'finance', { adminOnly: true }), // invoices + payments of private clients
  a('packages', '/admin/packages', Package, 'finance', { adminOnly: true }), // service packages + online orders
  a('accounting', '/admin/accounting', BookOpenCheck, 'finance', { adminOnly: true }), // DATEV export, currencies, billing entities, exchange rates
  a('settlements', '/admin/settlements', Banknote, 'finance', { module: 'settlements' }),
  a('finance', '/admin/finance', Wallet, 'finance', { adminOnly: true }),
  // Owner QA (finance): Maliyyə = Müştəri hesab-fakturaları + Hesablaşmalar + Maliyyə hesabatları. Gəlirlilik, Hesabat qurucusu and
  // Biznes analitikası duplicate those reports — hidden from the menus (retired), routes and deep links keep working.
  a('profitability', '/admin/profitability', TrendingUp, 'finance', { adminOnly: true, retired: true }),
  a('timeTracking', '/admin/time', Timer, 'finance', { module: 'timeTracking' }),
  a('reports', '/admin/reports', FileBarChart2, 'finance', { adminOnly: true, retired: true }),
  a('overview', '/admin/overview', PieChart, 'finance'), // analytics landing: trend, KPIs, funnel, cases that need a look, goal
  a('analytics', '/admin/analytics', BarChart3, 'finance'),
  a('quarterlyReport', '/admin/quarterly-report', FileBarChart2, 'finance'), // quarterly labour mobility report PDF (aggregates k ≥ 3; STAFF read-only, ADMIN+ publish)
  a('yearReview', '/admin/year-review', CalendarHeart, 'finance'), // year in review: cases, professions, cities, records (per-staff ADMIN+)
  a('bizAnalytics', '/admin/business-analytics', ChartNoAxesCombined, 'finance', { adminOnly: true, retired: true }), // stage times, partner performance, client funnel (management)
  a('weeklyReports', '/admin/weekly-reports', FileBarChart2, 'finance', { superOnly: true }),
  // Sayt
  content('services', 'services', Layers),
  content('visaCategories', 'visa-categories', Briefcase),
  content('partners', 'partners', Handshake),
  content('visaSamples', 'visa-samples', FileImage),
  content('testimonials', 'testimonials', MessageSquareQuote),
  content('stats', 'stats', TrendingUp),
  content('faqs', 'faqs', HelpCircle),
  content('posts', 'posts', Newspaper),
  a('kb', '/admin/kb', BookOpenText, 'site', { module: 'knowledgeBase' }),
  a('translations', '/admin/translations', Languages, 'site', { module: 'translations' }),
  a('docGuides', '/admin/doc-guides', BookOpen, 'site'),
  a('studyProgrammes', '/admin/study', GraduationCap, 'site'), // Study in Germany catalogue (/study): STAFF+ edit / CSV import, ADMIN+ delete
  a('waitingRoom', '/admin/waiting-room', Hourglass, 'site', { module: 'waitingRoom' }),
  a('preCourse', '/admin/course', GraduationCap, 'clients'), // pre-departure course for candidates: builder (ADMIN+), progress report (STAFF+)
  a('caseForms', '/admin/case-forms', ListChecks, 'site'),
  a('contractTemplates', '/admin/contract-templates', FileText, 'site'), // STAFF read (GET is STAFF+, the page hides editing below ADMIN)
  a('siteTools', '/admin/site-tools', Wand2, 'site'),
  a('cityCosts', '/admin/city-costs', Banknote, 'site', { adminOnly: true }), // first-month budget: city cost table (ADMIN+)
  a('dataFreshness', '/admin/data-freshness', CalendarClock, 'site', { adminOnly: true }), // data freshness registry: yearly figures, review dates (ADMIN+)
  a('pastPlacements', '/admin/past-placements', History, 'site'), // past placements: real historical numbers added to the public map (STAFF read, ADMIN+ edit)
  a('landingPages', '/admin/landing-pages', PanelsTopLeft, 'site', { module: 'landingPages' }),
  a('leadMagnets', '/admin/lead-magnets', BookOpen, 'site', { adminOnly: true, module: 'landingPages' }), // e-book lead magnets
  a('guides', '/admin/guides', BookOpen, 'site', { adminOnly: true, module: 'guides' }), // SEO topic guides (6 languages)
  a('toolAnalytics', '/admin/tool-analytics', ChartNoAxesCombined, 'site'), // public tools: views, interactions, result e-mails, attributed sign-ups (aggregates)
  a('searchPerformance', '/admin/search-performance', ChartNoAxesCombined, 'site', { adminOnly: true }), // Google Search Console: queries, pages, CTR (ADMIN+)
  a('problemReports', '/admin/problems', Bug, 'site', { adminOnly: true }),
  a('browserErrors', '/admin/browser-errors', Bug, 'site', { adminOnly: true, badge: 'browserErrors' }), // browser error log (ADMIN+); badge = new error groups in the last 24 h
  // Sistem
  a('settings', '/admin/settings', Settings, 'system', { adminOnly: true }),
  a('legal', '/admin/legal', ScrollText, 'system', { adminOnly: true }),
  a('security', '/admin/security', ShieldCheck, 'system'),
  a('securityAlerts', '/admin/security-alerts', ShieldAlert, 'system', { superOnly: true }),
  a('sensitiveAccess', '/admin/sensitive-access', ShieldHalf, 'system', { superOnly: true }),
  a('accessCenter', '/admin/access', KeyRound, 'system', { adminOnly: true, manageAccessOnly: true }), // Access Center: staff roles, case scope, partners, employers, … (SUPER_ADMIN + "manage access")
  a('history', '/admin/history', History, 'system', { adminOnly: true }),
  a('storage', '/admin/storage', HardDrive, 'system', { adminOnly: true }),
  a('automation', '/admin/automation', Workflow, 'system', { adminOnly: true }),
  a('integrations', '/admin/integrations', Plug, 'system'), // STAFF: own calendar feed + API docs; API keys / webhooks ADMIN+ (page and server)
  a('ai', '/admin/ai', Sparkles, 'system', { superOnly: true, module: 'aiAssistant' }),
  a('agents', '/admin/agents', Handshake, 'system', { adminOnly: true, module: 'agents' }),
  a('oversight', '/admin/oversight', Eye, 'system', { superOnly: true }),
  a('kpi', '/admin/kpi', Gauge, 'system', { adminOnly: true, module: 'kpi' }), // staff KPI leaderboard
  a('tvDisplay', '/admin/tv-settings', MonitorPlay, 'system', { adminOnly: true }), // office TV mode: display tokens + settings (the TV itself: /admin/tv)
  a('teamLoad', '/admin/team-load', Scale, 'system'), // workload board: ADMIN+ the team, STAFF their own card
  a('training', '/admin/training', GraduationCap, 'system', { badge: 'training', module: 'training' }), // internal training (badge: unfinished required courses)
  a('trainingChecklist', '/admin/training-checklist', ListChecks, 'system'), // new staff checklist: 10 real tasks, auto-detected (team progress ADMIN+)
  a('whatsNew', '/admin/whats-new', Sparkles, 'system'), // Yeniliklər: release notes per role (ADMIN+ manage)
  a('setupChecklist', '/admin/setup-checklist', Rocket, 'system', { adminOnly: true }), // owner setup checklist (ADMIN+)
  a('help', '/admin/help', LifeBuoy, 'system'),
  // Navigation settings: module toggles, page usage (SUPER_ADMIN), staff desks (ADMIN+)
  a('modules', '/admin/system/modules', ToggleRight, 'system', { superOnly: true }),
  a('usage', '/admin/system/usage', Activity, 'system', { superOnly: true }),
  a('designSystem', '/admin/design-system', Palette, 'system', { adminOnly: true }), // tokens + component catalogue
  // White-label: brand of this instance, its licence, and (owner instance only) the customer agencies.
  a('brand', '/admin/system/brand', BadgeCheck, 'system', { superOnly: true }),
  a('license', '/admin/system/license', KeyRound, 'system', { superOnly: true }),
  a('telegram', '/admin/system/telegram', Send, 'system', { superOnly: true }), // Telegram bot setup (token → webhook)
  a('customers', '/admin/system/customers', Store, 'system', { superOnly: true, ownerOnly: true }),
  a('onboarding', '/admin/system/onboarding', Rocket, 'system', { superOnly: true }), // setup wizard of a new agency instance (lib/saas/onboarding)
  // Sub-pages without a former sidebar entry
  a('docsAudit', '/admin/docs/audit', FileSearch, undefined),
  a('aiSettings', '/admin/ai/settings', Bot, undefined, { superOnly: true, module: 'aiAssistant' }),
  // Workspace
  w('home', 'home', LayoutDashboard),
  w('mail', 'mail', Mail),
  w('chat', 'chat', MessagesSquare),
  w('calendar', 'calendar', CalendarDays),
  w('drive', 'drive', FolderOpen),
  w('settlements', 'settlements', Banknote, 'settlements'),
  w('tasks', 'tasks', ListTodo),
  w('contacts', 'contacts', BookUser),
  w('team', 'team', Users),
  w('liveChats', 'live-chats', Headset, 'liveChat'),
];

/** Whether a role may open the item (mirrors the route guards). */
export const canSee = (item: Pick<StaffNavItem, 'adminOnly' | 'superOnly' | 'ownerOnly' | 'perm' | 'manageAccessOnly'>, role: Role | null | undefined) =>
  hasMinRole(role, 'STAFF') &&
  (!item.superOnly || hasMinRole(role, 'SUPER_ADMIN')) &&
  (!item.adminOnly || hasMinRole(role, 'ADMIN')) &&
  (!item.ownerOnly || ownerInstance) &&
  // Staff permissions (cosmetic; the API enforces): Access Center for managers, areas without `view` hidden.
  (!item.manageAccessOnly || hasMinRole(role, 'SUPER_ADMIN') || !!staffPerms?.manageAccess) &&
  (!item.perm || hasMinRole(role, 'SUPER_ADMIN') || !staffPerms || (staffPerms.matrix[item.perm] ?? []).includes('view'));

/** Link of a menu entry (one address per page for every role; /admin itself only redirects to the start page). */
export const hrefFor = (item: StaffNavItem, _role?: Role | null) => item.to;

/** The item whose route contains the pathname best (longest match; `end` items only match exactly). */
export const activeNavItem = (pathname: string, items: StaffNavItem[] = STAFF_NAV) => {
  let best: StaffNavItem | undefined;
  for (const item of items) {
    const exact = pathname === item.to || (item.id === 'dashboard' && pathname === '/admin');
    const prefix = !item.end && pathname.startsWith(`${item.to}/`);
    if ((exact || prefix) && (!best || item.to.length > best.to.length)) best = item;
  }
  return best;
};

// ─── Hubs ───────────────────────────────────────────────────────────────

export type HubKey = 'today' | 'cases' | 'clients' | 'employers' | 'comms' | 'finance' | 'site' | 'leads' | 'team' | 'compliance' | 'ai' | 'system';

/**
 * Hubs replace the long flat menu: each one is a sidebar entry (/admin/hub/<key> opens its last or first tab)
 * and its pages are shown as tabs above the page. Every admin page belongs to exactly one hub; the pages keep
 * their own URLs, so old links and bookmarks still open them. Labels: anav.hubs.<key>.
 */
export const HUBS: { key: HubKey; icon: LucideIcon; tabs: string[] }[] = [
  { key: 'today', icon: LayoutDashboard, tabs: ['today', 'inbox', 'myDay', 'dashboard', 'kanban', 'tasks', 'clientTasks'] },
  { key: 'cases', icon: FolderKanban, tabs: ['cases', 'review', 'requirements', 'docsAudit', 'expiring', 'visas', 'dataQuality', 'recognition', 'accelerated', 'authorities', 'originals', 'signatures', 'countersign', 'officialForms', 'caseForms', 'contractTemplates', 'translations'] },
  { key: 'clients', icon: Users, tabs: ['candidates', 'skillVideos', 'mentors', 'register', 'duplicates', 'checkIns', 'queue', 'screenHelp', 'arrivals', 'familyReunion', 'partnerHousing', 'journey', 'examDates', 'waitingRoom', 'preCourse', 'germanyReady'] },
  { key: 'employers', icon: Building2, tabs: ['companies', 'vacancies', 'jobChannels', 'candidateRequests', 'candidatePool', 'interviews', 'employmentContracts', 'interviewPrep', 'coverLetterTemplates', 'employerChecklist', 'realSalaries'] },
  { key: 'comms', icon: MessageSquareText, tabs: ['notifications', 'messaging', 'cannedReplies', 'calls', 'campaigns', 'newsletter', 'forum', 'emailDelivery', 'ruleChanges', 'announcements', 'surveys', 'reviews'] },
  { key: 'finance', icon: Wallet, tabs: ['clientInvoices', 'settlements', 'finance', 'invoices', 'packages', 'accounting', 'quotes', 'profitability', 'bizAnalytics', 'reports', 'quarterlyReport'] },
  { key: 'leads', icon: Target, tabs: ['bookings', 'overview', 'analytics', 'yearReview', 'referralPartners', 'referrers', 'publicApiKeys', 'agents'] },
  {
    key: 'site',
    icon: Globe,
    tabs: ['services', 'visaCategories', 'partners', 'visaSamples', 'testimonials', 'stats', 'faqs', 'posts', 'landingPages', 'leadMagnets', 'guides', 'studyProgrammes', 'searchPerformance', 'toolAnalytics', 'docGuides', 'events', 'siteTools', 'cityCosts', 'dataFreshness', 'pastPlacements'],
  },
  { key: 'team', icon: UsersRound, tabs: ['users', 'mailboxes', 'kpi', 'teamLoad', 'shifts', 'training', 'trainingChecklist', 'whatsNew', 'timeTracking', 'oversight', 'weeklyReports'] },
  { key: 'compliance', icon: Scale, tabs: ['privacyRequests', 'legal', 'history', 'security', 'securityAlerts', 'sensitiveAccess', 'storage'] },
  { key: 'ai', icon: Sparkles, tabs: ['ai', 'aiSettings', 'mailTriage'] },
  { key: 'system', icon: Settings, tabs: ['accessCenter', 'settings', 'trust', 'tvDisplay', 'integrations', 'automation', 'modules', 'usage', 'brand', 'license', 'telegram', 'customers', 'onboarding', 'setupChecklist', 'designSystem', 'kb', 'problemReports', 'browserErrors', 'help'] },
];

export const hubHref = (key: HubKey) => `/admin/hub/${key}`;

/** Sidebar / palette entries of the hubs (pinnable like any page: id `hub.<key>`). */
export const HUB_NAV: StaffNavItem[] = HUBS.map((h) => ({ id: `hub.${h.key}`, to: hubHref(h.key), labelKey: `anav.hubs.${h.key}`, icon: h.icon, area: 'admin' }));

const HUB_OF = new Map<string, HubKey>(HUBS.flatMap((h) => h.tabs.map((id) => [id, h.key] as const)));
export const hubOf = (navId: string | undefined): HubKey | undefined => (navId ? (navId.startsWith('hub.') ? hubByKey(navId.slice(4))?.key : HUB_OF.get(navId)) : undefined);
export const hubByKey = (key: string | undefined) => HUBS.find((h) => h.key === key);

/** Every page and hub, for favourites / recent lookups. */
export const ALL_NAV: StaffNavItem[] = [...STAFF_NAV, ...HUB_NAV];
export const navItemById = (id: string) => ALL_NAV.find((i) => i.id === id);

/** The tabs of a hub the user can open, in hub order. */
export const hubTabs = (key: string, role: Role | null | undefined, modules: ModuleFlags | undefined): StaffNavItem[] =>
  (hubByKey(key)?.tabs ?? [])
    .map((id) => STAFF_NAV.find((i) => i.id === id))
    .filter((i): i is StaffNavItem => !!i && !i.retired && canSee(i, role) && moduleOn(modules, i.module));

/** Role + module check of a page or hub (a hub is visible while one of its tabs is). */
export const isVisible = (item: StaffNavItem, role: Role | null | undefined, modules: ModuleFlags | undefined): boolean => {
  if (item.retired) return false;
  if (item.id.startsWith('hub.')) return hubTabs(item.id.slice(4), role, modules).length > 0;
  return canSee(item, role) && moduleOn(modules, item.module);
};

/** Pages of a module (System → Modules lists them; Usage offers "switch off" next to them). */
export const moduleItems = (key: ModuleKey) => STAFF_NAV.filter((i) => i.module === key);

// ─── Desks ──────────────────────────────────────────────────────────────

export const DESKS = ['MANAGER', 'FINANCE', 'MARKETING', 'ALL'] as const;
export type Desk = (typeof DESKS)[number];
export const isDesk = (v: unknown): v is Desk => typeof v === 'string' && (DESKS as readonly string[]).includes(v);

/** Desk until one is chosen (same rule as the server): admins see every hub, everyone else the case desk. */
export const defaultDeskFor = (role: Role | null | undefined): Desk => (hasMinRole(role, 'ADMIN') ? 'ALL' : 'MANAGER');

/**
 * The sidebar's first block per desk. Everything else stays one click away under "More" (the hubs), in
 * Ctrl+K and by URL. ALL (admins): "today" + the dashboard, then every hub as the main list.
 * Labels: anav.desks.<desk>.
 */
export const DESK_ITEMS: Record<Desk, string[]> = {
  MANAGER: ['today', 'cases', 'candidates', 'messaging', 'ws.mail', 'interviews', 'ws.calendar', 'ws.drive'],
  FINANCE: ['today', 'clientInvoices', 'settlements', 'finance', 'invoices', 'quotes', 'candidates'],
  MARKETING: ['today', 'ws.mail', 'campaigns', 'hub.site', 'landingPages', 'overview', 'analytics'],
  ALL: ['today', 'dashboard', 'overview'],
};

/** Favourites shown on top of the sidebar; recently opened pages listed under the desk. */
export const PINS_MAX = 8;
export const RECENT_SHOWN = 5;
