import crypto from 'node:crypto';
import { bakuDayWindow } from '../tvDisplay/mask.js';

/**
 * Walk-in queue (QR /visit) — pure logic: tokens, day keys, queue position, wait estimate.
 * The ticket secret is a random 32-byte value given to the visitor's browser; only its sha256 is stored.
 */
export const TICKET_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
export const OPEN_STATUSES = ['WAITING', 'CALLED'] as const;
export const TICKET_STATUSES = ['WAITING', 'CALLED', 'DONE', 'NO_SHOW', 'EXPIRED', 'LEFT'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export const RETENTION_DAYS = 30;
/** Estimated minutes per visitor when nobody has been served yet today; clamped otherwise. */
export const DEFAULT_MINUTES = 8;
export const MIN_MINUTES = 3;
export const MAX_MINUTES = 25;

export const newTicketToken = () => crypto.randomBytes(32).toString('base64url');
export const hashTicketToken = (token: string) => crypto.createHash('sha256').update(token, 'utf8').digest('hex');
/** Queue day (Asia/Baku calendar day) of an instant: tickets close at its end. */
export const queueDayKey = (now = new Date()) => bakuDayWindow(now).key;

export const isOpen = (status: string) => (OPEN_STATUSES as readonly string[]).includes(status);

export const nextNumber = (lastNumber: number | null | undefined) => (lastNumber && lastNumber > 0 ? lastNumber + 1 : 1);

/** Average service minutes from today's served tickets (calledAt → doneAt), clamped; the default without data. */
export const averageMinutes = (served: { calledAt: Date | null; doneAt: Date | null }[]) => {
  const spans = served.flatMap((t) => (t.calledAt && t.doneAt && t.doneAt > t.calledAt ? [(t.doneAt.getTime() - t.calledAt.getTime()) / 60000] : []));
  if (!spans.length) return DEFAULT_MINUTES;
  const avg = spans.reduce((a, b) => a + b, 0) / spans.length;
  return Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Math.round(avg)));
};

/** People ahead of a ticket: open WAITING tickets with a lower number (CALLED ones are already being served). */
export const peopleAhead = (myNumber: number, openTickets: { number: number; status: string }[]) =>
  openTickets.filter((t) => t.status === 'WAITING' && t.number < myNumber).length;

export const estimateWait = (ahead: number, minutesEach: number) => Math.max(0, ahead) * minutesEach;

/** Whether the 30-day retention cut-off has passed for a ticket created at `createdAt`. */
export const retentionExpired = (createdAt: Date, now = new Date()) => now.getTime() - createdAt.getTime() > RETENTION_DAYS * 86_400_000;

/** First name only, trimmed and capped: the queue never needs a surname. */
export const cleanFirstName = (raw: string) => raw.replace(/\s+/g, ' ').trim().slice(0, 60);
