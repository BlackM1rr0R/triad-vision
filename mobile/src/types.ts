// Shapes returned by the API (server/src). Copied from client/src/lib/types.ts and trimmed for mobile.

export type L10n = { az: string; de: string; en: string; ru: string };
export type L10nList = { az: string[]; de: string[]; en: string[]; ru: string[] };
export type Locale = 'az' | 'de' | 'en' | 'ru';
export type Role = 'CLIENT' | 'COMPANY' | 'AGENT' | 'STAFF' | 'ADMIN' | 'SUPER_ADMIN';

/** Staff roles (STAFF < ADMIN < SUPER_ADMIN) — mirror of server ROLE_RANK. */
export const STAFF_ROLES: readonly Role[] = ['STAFF', 'ADMIN', 'SUPER_ADMIN'];
export const isStaffRole = (role?: Role | null) => !!role && STAFF_ROLES.includes(role);

/** Why the server rejected a token (401 body / GET /auth/me reason). */
export type AuthFailure = 'SESSION_EXPIRED' | 'SESSION_REVOKED' | 'INVALID_TOKEN' | 'UNAUTHENTICATED';

export interface SessionInfo {
  id: string;
  expiresAt: string;
}

/** GET /auth/sessions item. */
export interface SessionListItem extends SessionInfo {
  client: string;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
}

export interface User {
  id: string;
  email: string;
  role: Role;
  firstName: string;
  lastName: string;
  phone: string | null;
  locale: Locale;
  /** Phone-channel preferences (messaging module); absent in the offline cache → treated as on. */
  whatsappOptIn?: boolean;
  smsNotifications?: boolean;
}

export interface VisaCategory {
  id: string;
  slug: string;
  icon: string;
  image: string;
  visaLabel: string;
  title: L10n;
  summary: L10n;
  items: L10nList;
  body: L10n;
  sortOrder: number;
}

export interface Service {
  id: string;
  slug: string;
  icon: string;
  image: string;
  audience: 'all' | 'company' | 'candidate';
  title: L10n;
  summary: L10n;
  body: L10n;
  features: L10nList;
  sortOrder: number;
}

export interface Faq {
  id: string;
  question: L10n;
  answer: L10n;
  audience: 'all' | 'company' | 'candidate';
  sortOrder: number;
}

export interface Stat {
  id: string;
  icon: string;
  value: number;
  prefix: string;
  suffix: string;
  label: L10n;
}

export interface Office {
  city: L10n;
  address: string;
  lat: number;
  lng: number;
}

export interface SiteSettings {
  contact?: { phone: string; whatsapp: string; email: string; hours: L10n; offices: Office[] };
  social?: Record<string, string>;
}

export interface SiteContent {
  stats: Stat[];
  visaCategories: VisaCategory[];
  services: Service[];
  faqs: Faq[];
  settings: SiteSettings;
}

// ─── Visa case workflow ────────────────────────────────────────────────

export type CaseStatus =
  | 'DOCUMENTS_PENDING'
  | 'DOCUMENTS_REVIEW'
  | 'CONTRACT_SENT'
  | 'CONTRACT_SIGNED'
  | 'EMBASSY_DOCUMENTS'
  | 'EMBASSY_REVIEW'
  | 'APPOINTMENT_SCHEDULED'
  | 'DECISION_PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED';

export type DocStage = 'INITIAL' | 'EMBASSY' | 'CONTRACT' | 'CONTRACT_SIGNED' | 'VISA' | 'OTHER';
export type DocStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

export interface CaseDocument {
  id: string;
  caseId: string;
  requirementId: string | null;
  stage: DocStage;
  originalName: string;
  mimeType: string;
  size: number;
  status: DocStatus;
  reviewNote: string | null;
  uploadedById: string;
  createdAt: string;
}

export interface Requirement {
  id: string;
  /** Stable identifier of the requirement template (e.g. 'PASSPORT'); null for custom ones. */
  key?: string | null;
  stage: DocStage;
  title: L10n;
  description: L10n | null;
  required: boolean;
  sortOrder: number;
  documents: CaseDocument[];
}

export interface CaseEvent {
  id: string;
  type: string;
  fromStatus: CaseStatus | null;
  toStatus: CaseStatus | null;
  note: string | null;
  visibleToClient: boolean;
  createdAt: string;
  actor: { firstName: string; lastName: string; role: Role } | null;
}

export type MessageChannel = 'app' | 'whatsapp' | 'sms';

export interface CaseMessage {
  id: string;
  body: string;
  createdAt: string;
  /** Set once the other side has opened the thread (read receipts). */
  readAt?: string | null;
  channel?: MessageChannel;
  author: { id: string; firstName: string; lastName: string; role: Role };
  /** Messaging plus: detected language (automatic translation) and voice message. */
  lang?: 'az' | 'de' | 'en' | 'ru' | null;
  voice?: VoiceInfo | null;
  /** Photos / documents sent with the message (sent and opened on the website; the app shows their names). */
  files?: { id: string; name: string }[];
}

/** Voice message (audio served by /api/messaging-plus/voice/:id; mobile plays it through a signed link). */
export interface VoiceInfo {
  id: string;
  mimeType: string;
  durationMs: number;
  transcriptStatus: string;
  transcript: string | null;
  transcriptLang?: 'az' | 'de' | 'en' | 'ru' | null;
}

export interface Contract {
  id: string;
  version: number;
  sentAt: string;
  signedAt: string | null;
  signerName: string | null;
  signerIp?: string | null;
  signerUserAgent?: string | null;
  file: CaseDocument | null;
  signedFile: CaseDocument | null;
  /** Set when the contract is signed online by all parties (web e-signature module). */
  signatureRequestId?: string | null;
}

export interface CaseSummary {
  id: string;
  number: string;
  profession: string;
  status: CaseStatus;
  createdAt: string;
  updatedAt: string;
  visaCategory: { title: L10n; visaLabel: string } | null;
}

export interface CaseDetail extends CaseSummary {
  staffNote: string | null;
  appointmentAt: string | null;
  appointmentPlace: string | null;
  decisionAt: string | null;
  decisionReason: string | null;
  visaValidFrom: string | null;
  visaValidTo: string | null;
  cancelReason: string | null;
  client: { id: string; firstName: string; lastName: string; email: string; phone: string | null; locale: string };
  assignedStaff: { id: string; firstName: string; lastName: string } | null;
  visaCategory: { id: string; slug: string; title: L10n; visaLabel: string } | null;
  requirements: Requirement[];
  otherDocuments: CaseDocument[];
  contract: Contract | null;
  events: CaseEvent[];
  messages: CaseMessage[];
}

export interface AdminCaseListItem extends CaseSummary {
  client: { firstName: string; lastName: string; email: string; phone: string | null };
  assignedStaff: { firstName: string; lastName: string } | null;
}

export interface AdminCaseList {
  items: AdminCaseListItem[];
  total: number;
  pageSize: number;
  counts: Partial<Record<CaseStatus, number>>;
}

export interface DashboardData {
  counts: Partial<Record<CaseStatus, number>>;
  newInquiries: number;
  newClients30d: number;
  recentEvents: (CaseEvent & { case: { id: string; number: string } })[];
  waiting: (CaseSummary & { client: { firstName: string; lastName: string } })[];
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  caseId?: string | null;
  readAt: string | null;
  createdAt: string;
}

/** Workflow action bodies accepted by POST /api/admin/cases/:id/actions. */
export type StaffAction =
  | { action: 'REQUEST_CHANGES'; note: string }
  | { action: 'REJECT_SIGNATURE'; note: string }
  | { action: 'CONFIRM_CONTRACT' }
  | { action: 'SCHEDULE_APPOINTMENT'; at: string; place: string; note?: string }
  | { action: 'MARK_LODGED' }
  | { action: 'DECIDE'; decision: 'APPROVED' | 'REJECTED'; reason?: string; validFrom?: string; validTo?: string }
  | { action: 'CANCEL'; reason: string }
  | { action: 'REOPEN'; to: 'DOCUMENTS_PENDING' | 'EMBASSY_DOCUMENTS'; note?: string };

// ─── Interviews (employer ↔ candidate, /api/interviews) ─────────────────

export type InterviewStatus = 'PROPOSED' | 'CONFIRMED' | 'CANCELLED' | 'DONE' | 'NO_SHOW';

/** Candidate view returned by GET /api/interviews/mine and /:id (mirror of server interviewView). */
export interface Interview {
  id: string;
  status: InterviewStatus;
  startsAt: string;
  endsAt: string;
  /** Jitsi room; null once cancelled. */
  meetingUrl: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  company: { id: string; name: string } | null;
  application: { id: string; status: string; vacancy: { id: string; title: L10n; slug: string } } | null;
  candidate: { id: string; name: string; profession: string | null };
  staff: { id: string; name: string } | null;
  createdBy: { id: string; name: string; role: Role } | null;
}

export interface MyInterviews {
  upcoming: Interview[];
  past: Interview[];
}

// ─── Passport OCR (/api/documents/:id/ocr) ──────────────────────────────

export interface Mrz {
  documentType: string;
  issuingCountry: string;
  surname: string;
  givenNames: string;
  documentNumber: string;
  nationality: string;
  /** YYYY-MM-DD */
  birthDate: string;
  sex: 'M' | 'F' | 'X';
  /** YYYY-MM-DD */
  expiryDate: string;
  valid: boolean;
}

export type OcrRecord =
  | { skipped: 'pdf' | 'unsupported'; at: string }
  | { error: string; at: string; mrz?: undefined }
  | { mrz: Mrz | null; raw: string; confidence: number; at: string; applied?: string[]; expiryWarning?: boolean; error?: 'MRZ_NOT_FOUND' };

export interface PassportProfile {
  passportNumber: string | null;
  passportExpiry: string | null;
  birthDate: string | null;
  nationality: string | null;
}

export interface OcrResponse {
  documentId: string;
  ocr: OcrRecord | null;
  ocrAt: string | null;
  requirementKey: string | null;
  profile: PassportProfile;
  available?: boolean;
}
