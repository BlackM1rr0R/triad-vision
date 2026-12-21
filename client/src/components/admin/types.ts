import type { CaseStatus, DocAccess, DocStatus, L10n, Role } from '@/lib/types';
import type { InquiryStatus } from './labels';
import type { NextStepSummary } from '@/components/caseNext/api';

export interface AdminCaseListItem {
  id: string;
  number: string;
  profession: string;
  status: CaseStatus;
  createdAt: string;
  updatedAt: string;
  client: { id: string; firstName: string; lastName: string; email: string; phone: string | null; avatarUpdatedAt?: string | null };
  assignedStaff: { firstName: string; lastName: string } | null;
  visaCategory: { title: L10n; visaLabel: string } | null;
  lastEvent: { type: string; createdAt: string; actor: { role: Role } | null } | null;
  messagesCount: number;
  pendingDocs: number;
  statusSince: string;
  daysInStatus: number;
  /** Usual days of the status (server TYPICAL_DAYS); the colour rule: lib/caseDelay.ts. */
  typicalDays?: number;
  appointmentAt?: string | null;
  ageDays: number;
  /** Top "next step" from the server rules (lib/caseNext), null for closed cases. */
  nextStep?: NextStepSummary | null;
  /** "Top kimdÉ™dir?" â€” who acts next (lib/clientProcess/ballInCourt). */
  ballInCourt?: import('@/components/clientProcess/api').BallInCourt | null;
  /** Waits for staff action (client signed / documents to review), server lib/staffAttention. */
  staffAttention?: 'CLIENT_SIGNED' | 'DOCS_REVIEW' | null;
  /** Team document workflow (Schon geschrieben → Fertig, lib/caseProcessing). */
  processing?: import('@/components/caseProcessing/api').ProcessingSummary | null;
}

export interface AdminCasesResponse {
  items: AdminCaseListItem[];
  total: number;
  pageSize: number;
  counts: Partial<Record<CaseStatus, number>>;
  processingCounts?: import('@/components/caseProcessing/api').StageCounts;
}

export interface DashboardEvent {
  id: string;
  type: string;
  note: string | null;
  fromStatus: CaseStatus | null;
  toStatus: CaseStatus | null;
  visibleToClient: boolean;
  createdAt: string;
  case: { id: string; number: string };
  actor: { firstName: string; lastName: string; role: Role } | null;
}

export interface DashboardWaiting {
  id: string;
  number: string;
  profession: string;
  status: CaseStatus;
  updatedAt: string;
  client: { firstName: string; lastName: string };
}

export interface DashboardAppointment {
  id: string;
  number: string;
  appointmentAt: string;
  appointmentPlace: string | null;
  client: { firstName: string; lastName: string };
}

export interface DashboardResponse {
  counts: Partial<Record<CaseStatus, number>>;
  newInquiries: number;
  newClients30d: number;
  recentEvents: DashboardEvent[];
  waiting: DashboardWaiting[];
  docsPending: number;
  casesNew7d: number;
  appointments: DashboardAppointment[];
  waitingOverdue3d: number;
  decided30d: Partial<Record<'APPROVED' | 'REJECTED', number>>;
  inquiriesByStatus: Partial<Record<InquiryStatus, number>>;
  myOpenCases: number;
  unansweredClientMessages: number;
  avgDaysToDecision: number | null;
}

/** The client's eight stages for staff (server lib/docProgress caseStagesForStaff). */
export interface CaseStages {
  percent: number | null;
  steps: { key: string; state: 'done' | 'current' | 'upcoming'; enteredAt: string | null; leftAt: string | null }[];
}

/** `stats` half of GET /admin/cases/:id: figures derived from the case, never stored. */
export interface CaseStats {
  ageDays: number;
  daysInStatus: number;
  /** Usual days of the current status (0 = final). */
  typicalDays?: number;
  stages?: CaseStages | null;
  statusSince: string;
  statusHistory: { status: CaseStatus; enteredAt: string; days: number; current: boolean }[];
  statusChanges: number;
  daysToDecision: number | null;
  documents: {
    total: number;
    pending: number;
    accepted: number;
    rejected: number;
    bytes: number;
    requiredTotal: number;
    requiredAccepted: number;
    lastUploadAt: string | null;
  };
  messages: {
    total: number;
    fromClient: number;
    fromStaff: number;
    lastClientAt: string | null;
    lastStaffAt: string | null;
    awaitingStaffReply: boolean;
  };
  lastActivity: { type: string; at: string; byRole: Role | null } | null;
  eventsTotal: number;
}

export interface StaffMember {
  id: string;
  firstName: string;
  lastName: string;
  role: Role;
}

export interface AdminUser {
  id: string;
  email: string;
  role: Role;
  firstName: string;
  lastName: string;
  phone: string | null;
  locale: string;
  isActive: boolean;
  /** ISO date the e-mail was verified; null = not verified. */
  emailVerifiedAt?: string | null;
  createdAt: string;
  lastSeenAt: string | null;
  lastLoginAt: string | null;
  online: boolean;
  liveSessions: number;
  logins30d: number;
  /** Set on a client account that was merged into another one (closed stub). */
  mergedIntoId?: string | null;
  /** Referral partner who owns this client (sign-up link / partner portal / admin). */
  ownerPartner?: { id: string; name: string } | null;
  _count: { cases: number; assignedCases: number; docFiles: number; messages: number };
}

export interface Inquiry {
  id: string;
  kind: string;
  companyName: string | null;
  contactName: string;
  email: string;
  phone: string | null;
  sector: string | null;
  workersNeeded: number | null;
  message: string;
  locale: string;
  status: InquiryStatus;
  createdAt: string;
  source?: string | null;
  /** Owner of the lead (server lib/inquiries). */
  assignedStaffId?: string | null;
  assignedAt?: string | null;
  assignedStaff?: { id: string; name: string } | null;
  /** Internal notes of the team (never shown to the lead). */
  staffNotes?: string | null;
  agentId?: string | null;
  agent?: { id: string; code: string; name: string } | null;
  partnerId?: string | null;
  partner?: { id: string; name: string } | null;
  convertedUserId?: string | null;
  convertedCompanyId?: string | null;
  convertedAt?: string | null;
  convertedUser?: { id: string; name: string; email: string; role: string } | null;
  convertedCompany?: { id: string; name: string } | null;
  /** Personal data removed after the retention period (GDPR). */
  anonymizedAt?: string | null;
  /** "Apply via Triad Vision" for an external listing (source "external-job:…"). */
  externalJob?: ExternalJobInfo | null;
  /** "Apply via Triad Vision" for a catalogue study programme (source "study-programme:<slug>"). */
  studyApplication?: StudyApplicationInfo | null;
}

/** Study facts of a study-programme lead (server lib/inquiries enrichInquiries; no stored file names). */
export interface StudyApplicationInfo {
  programmeId: string | null;
  programmeSlug: string;
  programmeName: string;
  university: string;
  currentDegree: string | null;
  fieldOfStudy: string | null;
  gpa: string | null;
  languageCertificate: string | null;
  languageLevel: string | null;
  desiredIntake: string | null;
  userId: string | null;
  cvOriginalName: string | null;
  cvSize: number | null;
  diplomaOriginalName: string | null;
  diplomaSize: number | null;
  createdAt: string;
}

/** Listing + candidate facts of an external-job lead (server lib/inquiries enrichInquiries; no stored file name). */
export interface ExternalJobInfo {
  provider: string;
  externalId: string | null;
  listingUrl: string;
  listingTitle: string | null;
  listingCompany: string | null;
  listingLocation: string | null;
  jobType: string | null;
  germanLevel: string | null;
  profession: string | null;
  experienceYears: number | null;
  userId: string | null;
  cvOriginalName: string | null;
  cvMime: string | null;
  cvSize: number | null;
  createdAt: string;
}

export interface InquiriesResponse {
  items: Inquiry[];
  total?: number;
  page?: number;
  pageSize?: number;
  summary: {
    total?: number;
    byStatus: Partial<Record<InquiryStatus, number>>;
    byKind: Partial<Record<string, number>>;
    new7d: number;
    hotOpen?: number;
    oldestOpenDays: number | null;
    workersRequested: number;
    mine?: number;
    unassigned?: number;
  };
  facets?: {
    sources: { key: string; count: number }[];
    agents: { id: string; code: string; name: string; count: number }[];
    partners: { id: string; name: string; count: number }[];
    staff: { id: string; name: string }[];
  };
}

// ─── Oversight (super admin) ───────────────────────────────────────────

export interface StaffWorkspaceSummary {
  folderId: string;
  slug: string;
  files: number;
  bytes: number;
  lastUploadAt: string | null;
}

export interface OversightStaffRow {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
  online: boolean;
  lastSeenAt: string | null;
  logins30d: number;
  activeMinutes7d: number;
  activeMinutes30d: number;
  activeDays30d: number;
  caseActions30d: number;
  documentsReviewed30d: number;
  messages30d: number;
  workspaceUploads30d: number;
  adminActions30d: number;
  assignedOpen: number;
  assignedClosed: number;
  workspace: StaffWorkspaceSummary | null;
}

export interface OversightSummary {
  generatedAt: string;
  users: {
    byRole: Partial<Record<Role, number>>;
    total: number;
    clientsNew7d: number;
    clientsNew30d: number;
    clientsActive7d: number;
    clientsActive30d: number;
    clientsOnline: number;
    staffOnline: number;
    sessionsLive: number;
  };
  cases: {
    byStatus: Partial<Record<CaseStatus, number>>;
    total: number;
    new7d: number;
    new30d: number;
    decided30d: Partial<Record<'APPROVED' | 'REJECTED', number>>;
    approvalRate: number | null;
    avgDaysToDecision: number | null;
    appointmentsNext7d: number;
    waitingOverdue3d: number;
  };
  inquiries: { byStatus: Partial<Record<InquiryStatus, number>>; byKind: Partial<Record<string, number>> };
  documents: { byStatus: Partial<Record<DocStatus, number>>; total: number };
  workspaces: { folders: number; files: number; bytes: number };
  emails30d: Partial<Record<'SENT' | 'FAILED' | 'CONSOLE', number>>;
  security: { loginFailed24h: number; auditEntries30d: number };
  staff: OversightStaffRow[];
}

export interface ActivityPoint {
  day: string;
  logins: number;
  caseEvents: number;
  messages: number;
  documents: number;
  inquiries: number;
  newClients: number;
  newCases: number;
  workspaceUploads: number;
  failedLogins: number;
  staffActiveMinutes: number;
}

export interface ActivityResponse {
  days: number;
  since: string;
  series: ActivityPoint[];
}

export interface StaffSession {
  id: string;
  client: 'web' | 'mobile';
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
  expiresAt: string;
  activeMinutes: number;
  live: boolean;
}

export interface StaffCaseEvent {
  id: string;
  type: string;
  fromStatus: CaseStatus | null;
  toStatus: CaseStatus | null;
  note: string | null;
  createdAt: string;
  case: { id: string; number: string; client: { firstName: string; lastName: string } };
}

export interface StaffAuditEntry {
  id: string;
  action: string;
  target: string | null;
  details: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
}

export interface StaffAssignedCase {
  id: string;
  number: string;
  status: CaseStatus;
  profession: string;
  updatedAt: string;
  createdAt: string;
  client: { firstName: string; lastName: string };
}

export interface StaffDetailResponse {
  user: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    role: Role;
    isActive: boolean;
    locale: string;
    createdAt: string;
  };
  totals: { assignedCases: number; events: number; messages: number; documents: number; docFiles: number; auditLogs: number; sessions: number };
  online: boolean;
  lastSeenAt: string | null;
  activeMinutes30d: number;
  dailyActive: { day: string; minutes: number }[];
  hourHistogram: number[];
  sessions: StaffSession[];
  eventTypes30d: Record<string, number>;
  documentsReviewed: Partial<Record<'DOCUMENT_ACCEPTED' | 'DOCUMENT_REJECTED', number>>;
  events: StaffCaseEvent[];
  audit: StaffAuditEntry[];
  assignedCases: { open: StaffAssignedCase[]; closed: StaffAssignedCase[] };
  workspace:
    | (StaffWorkspaceSummary & {
        sharedWith: { access: DocAccess; user: { id: string; firstName: string; lastName: string } }[];
        accessTo: { access: DocAccess; folder: { id: string; slug: string; owner: { firstName: string; lastName: string } } }[];
      })
    | null;
}
