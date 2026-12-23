import crypto from 'node:crypto';
import type { CaseStatus } from '@prisma/client';

/**
 * Family tracking link (/track/:token) — pure logic: token, expiry, status → friendly stage.
 * The public page shows ONLY: the client's first name, the stage, a progress bar and the last update day.
 */
export const TRACK_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
export const MAX_ACTIVE_LINKS = 3;
export const LINK_TTL_DAYS = 90;
export const LABEL_MAX = 60;

export const newTrackToken = () => crypto.randomBytes(32).toString('base64url');
export const hashTrackToken = (token: string) => crypto.createHash('sha256').update(token, 'utf8').digest('hex');
export const expiryFrom = (now = new Date()) => new Date(now.getTime() + LINK_TTL_DAYS * 86_400_000);
export const linkActive = (l: { revokedAt: Date | null; expiresAt: Date }, now = new Date()) => !l.revokedAt && l.expiresAt.getTime() > now.getTime();

/** Friendly stages in order (translated on the page by key). CLOSED = refused / cancelled: no progress, neutral wording. */
export const STAGES = ['DOCUMENTS', 'REVIEW', 'CONTRACT', 'EMBASSY_DOCS', 'APPOINTMENT', 'DECISION', 'APPROVED'] as const;
export type TrackStage = (typeof STAGES)[number] | 'CLOSED';

const MAP: Record<CaseStatus, TrackStage> = {
  DOCUMENTS_PENDING: 'DOCUMENTS',
  DOCUMENTS_REVIEW: 'REVIEW',
  CONTRACT_SENT: 'CONTRACT',
  CONTRACT_SIGNED: 'CONTRACT',
  EMBASSY_DOCUMENTS: 'EMBASSY_DOCS',
  EMBASSY_REVIEW: 'EMBASSY_DOCS',
  APPOINTMENT_SCHEDULED: 'APPOINTMENT',
  DECISION_PENDING: 'DECISION',
  APPROVED: 'APPROVED',
  REJECTED: 'CLOSED',
  CANCELLED: 'CLOSED',
};

export const stageOf = (status: CaseStatus): TrackStage => MAP[status] ?? 'CLOSED';

/** 1-based step and percentage; CLOSED has no progress. */
export const progressOf = (stage: TrackStage) => {
  const i = (STAGES as readonly string[]).indexOf(stage);
  if (i < 0) return { step: 0, total: STAGES.length, percent: 0 };
  return { step: i + 1, total: STAGES.length, percent: Math.round(((i + 1) / STAGES.length) * 100) };
};

export const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] ?? '';
export const cleanLabel = (raw: string) => raw.replace(/\s+/g, ' ').trim().slice(0, LABEL_MAX);
