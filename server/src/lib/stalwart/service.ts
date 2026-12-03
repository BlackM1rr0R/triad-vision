import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../../db.js';
import { HttpError } from '../http.js';
import { seal } from '../secretBox.js';
import { slugPart } from '../agents/referral.js';
import { StalwartError, createMailbox, findMailboxByAddress, setMailboxPassword, type Mailbox } from './client.js';
import { clientSettings, stalwartConfig, stalwartDomain, stalwartMailHost, type StalwartConfig } from './config.js';

/** Helpers shared by the admin and the self-service mailbox routes. */

/** The configuration or 503 MAIL_SERVER_NOT_CONFIGURED. */
export const requireStalwart = (): StalwartConfig => {
  const cfg = stalwartConfig();
  if (!cfg) throw new HttpError(503, 'MAIL_SERVER_NOT_CONFIGURED');
  return cfg;
};

const STATUS: Record<StalwartError['code'], number> = {
  MAIL_SERVER_UNREACHABLE: 502,
  MAIL_SERVER_TIMEOUT: 504,
  MAIL_SERVER_AUTH: 502,
  MAIL_SERVER_ERROR: 502,
  MAIL_DOMAIN_MISSING: 502,
  MAILBOX_NOT_FOUND: 404,
  MAILBOX_EXISTS: 409,
  MAILBOX_INVALID: 400,
  MAILBOX_PASSWORD_WRONG: 400,
};

/** Runs a Stalwart call and turns its errors into HTTP errors (never 401: that would end the web session). */
export const viaStalwart = async <T>(fn: () => Promise<T>): Promise<T> => {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof StalwartError) {
      if (STATUS[err.code] >= 500) console.warn('[stalwart]', err.code, err.detail ?? '');
      throw new HttpError(STATUS[err.code], err.code, err.detail);
    }
    throw err;
  }
};

// ─── Passwords ───────────────────────────────────────────────────────

/** Mailbox passwords: 10–128 characters with at least one letter and one digit. */
export const mailboxPassword = z
  .string()
  .min(10)
  .max(128)
  .refine((p) => /\p{L}/u.test(p) && /\d/.test(p), { message: 'PASSWORD_TOO_WEAK' })
  .refine((p) => !/[\u0000-\u001f\u007f]/.test(p), { message: 'PASSWORD_INVALID_CHARS' });

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/** 4 × 5 unambiguous characters joined by dashes (~114 bits), always with upper, lower and a digit. */
export const generatePassword = (): string => {
  for (;;) {
    const chars = Array.from({ length: 20 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]);
    const p = [0, 5, 10, 15].map((i) => chars.slice(i, i + 5).join('')).join('-');
    if (/[A-Z]/.test(p) && /[a-z]/.test(p) && /\d/.test(p)) return p;
  }
};

// ─── Addresses ───────────────────────────────────────────────────────

/** RFC-ish local part we allow for new mailboxes and aliases. */
export const localPartSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/, 'INVALID_LOCAL_PART')
  .refine((s) => !s.includes('..'), 'INVALID_LOCAL_PART');

/**
 * Role / system addresses (RFC 2142 and common no-reply names). New mailboxes and aliases may only use
 * them when the super admin explicitly allows it (allowReserved), so nobody grabs postmaster@ by accident.
 */
export const RESERVED_LOCAL_PARTS: readonly string[] = [
  'postmaster',
  'abuse',
  'admin',
  'administrator',
  'root',
  'hostmaster',
  'webmaster',
  'noreply',
  'no-reply',
  'donotreply',
  'do-not-reply',
  'mailer-daemon',
  'nobody',
  'security',
  'sysadmin',
  'ssladmin',
];

export const isReservedLocalPart = (localPart: string) => RESERVED_LOCAL_PARTS.includes(localPart.trim().toLowerCase());

export const isOurAddress = (address: string) => address.trim().toLowerCase().endsWith(`@${stalwartDomain()}`);

const fullAddress = (s: string) => {
  const v = s.trim().toLowerCase();
  return v.includes('@') ? v : `${v}@${stalwartDomain()}`;
};

/** The address the website sends its mail with (SMTP_USER); its password must never change from the UI. */
export const siteSenderAddress = () => (process.env.SMTP_USER ? fullAddress(process.env.SMTP_USER) : null);

/** The Stalwart admin login the API uses. */
const apiAdminAddress = () => (process.env.STALWART_ADMIN_USER ? fullAddress(process.env.STALWART_ADMIN_USER) : null);

export type Protection = 'SITE_SENDER' | 'MAIL_ADMIN' | null;

/** Why a mailbox may not be deleted / have its password reset, if at all. */
export const protectionOf = (m: { address: string; isAdmin: boolean }): Protection => {
  const a = m.address.toLowerCase();
  if (a === siteSenderAddress()) return 'SITE_SENDER';
  if (a === apiAdminAddress() || a === `admin@${stalwartDomain()}` || m.isAdmin) return 'MAIL_ADMIN';
  return null;
};

// ─── Workspace mail accounts ─────────────────────────────────────────

/** Workspace (IMAP/SMTP) accounts that log in to this mailbox on our own mail server. */
const workspaceWhere = (address: string) => {
  const host = stalwartMailHost();
  return { username: address.toLowerCase(), OR: [{ imapHost: host }, { smtpHost: host }] };
};

/**
 * After a password change every workspace account using this mailbox gets the new password
 * (encrypted), otherwise its sync starts failing. Returns how many rows were updated.
 */
export const reencryptWorkspaceAccounts = async (address: string, password: string) => {
  const where = workspaceWhere(address);
  const passwordEnc = seal(password);
  const [all] = await prisma.$transaction([
    prisma.mailAccount.updateMany({ where, data: { passwordEnc } }),
    // A sync that failed on the old password can retry right away.
    prisma.mailAccount.updateMany({ where: { ...where, syncStatus: 'ERROR' }, data: { syncStatus: 'IDLE', syncError: null } }),
  ]);
  return all.count;
};

/**
 * A deleted mailbox: every workspace account that logs in to it goes (folders, cached messages, labels, rules,
 * grants and hide-preferences cascade), so it no longer shows in anybody's mail selector. Returns the count.
 */
export const removeWorkspaceAccounts = async (address: string) => {
  const addr = address.toLowerCase();
  const where = { OR: [workspaceWhere(addr), { email: addr, OR: [{ imapHost: stalwartMailHost() }, { smtpHost: stalwartMailHost() }] }] };
  return (await prisma.mailAccount.deleteMany({ where })).count;
};

/** Pauses / resumes syncing of every workspace account that logs in to this mailbox (disable / enable). */
export const setWorkspaceSync = async (address: string, enabled: boolean) =>
  (await prisma.mailAccount.updateMany({ where: workspaceWhere(address), data: { syncEnabled: enabled, ...(enabled ? { syncStatus: 'IDLE', syncError: null } : {}) } })).count;

/** Staff users linked to mailboxes: by their login email, or by a workspace account on our server. */
export const linkedUsers = async (addresses: string[]) => {
  const list = addresses.map((a) => a.toLowerCase());
  if (!list.length) return { byEmail: new Map<string, LinkedUser>(), workspace: new Map<string, LinkedUser[]>() };
  const host = stalwartMailHost();
  const [users, accounts] = await Promise.all([
    prisma.user.findMany({ where: { email: { in: list } }, select: { id: true, email: true, firstName: true, lastName: true, role: true } }),
    prisma.mailAccount.findMany({
      where: { username: { in: list }, OR: [{ imapHost: host }, { smtpHost: host }] },
      select: { username: true, user: { select: { id: true, email: true, firstName: true, lastName: true, role: true } } },
    }),
  ]);
  const byEmail = new Map(users.map((u) => [u.email.toLowerCase(), u]));
  const workspace = new Map<string, LinkedUser[]>();
  for (const a of accounts) {
    const k = a.username.toLowerCase();
    const arr = workspace.get(k) ?? [];
    if (!arr.some((u) => u.id === a.user.id)) arr.push(a.user);
    workspace.set(k, arr);
  }
  return { byEmail, workspace };
};

export interface LinkedUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
}

/** Mailbox addresses on our domain that belong to this staff user (login email or workspace accounts). */
export const ownMailboxAddresses = async (userId: string, email: string) => {
  const host = stalwartMailHost();
  const accounts = await prisma.mailAccount.findMany({
    where: { userId, OR: [{ imapHost: host }, { smtpHost: host }] },
    select: { username: true },
  });
  const set = new Set<string>();
  if (isOurAddress(email)) set.add(email.toLowerCase());
  for (const a of accounts) if (isOurAddress(a.username)) set.add(a.username.toLowerCase());
  return [...set];
};

// ─── Auto-reply input ───────────────────────────────────────────────

export const autoReplySchema = z
  .object({
    enabled: z.boolean(),
    subject: z.string().trim().max(200).nullable().optional(),
    text: z.string().max(10_000).nullable().optional(),
    fromDate: z.string().datetime({ offset: true }).nullable().optional(),
    toDate: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .refine((v) => !v.enabled || !!v.text?.trim(), { message: 'AUTO_REPLY_TEXT_REQUIRED', path: ['text'] })
  .refine((v) => !v.fromDate || !v.toDate || new Date(v.fromDate) < new Date(v.toDate), { message: 'AUTO_REPLY_DATES', path: ['toDate'] })
  .transform((v) => ({
    enabled: v.enabled,
    subject: v.subject?.trim() || null,
    text: v.text?.replace(/\r\n/g, '\n').trim() || null,
    fromDate: v.fromDate ?? null,
    toDate: v.toDate ?? null,
  }));

// ─── Mailbox for a new staff account ─────────────────────────────────

/** "Əli", "Məmmədov" → "eli.memmedov" (Latin, lower case; a valid local part or "" when nothing is left). */
export const suggestLocalPart = (firstName: string, lastName: string) => {
  const part = (s: string) => slugPart(s).toLowerCase().replace(/-+/g, '-');
  const lp = [part(firstName), part(lastName)].filter(Boolean).join('.').slice(0, 64).replace(/[._-]+$/, '');
  return localPartSchema.safeParse(lp).success ? lp : '';
};

/** Workspace mail settings of a mailbox on our own server (IMAP 993 / SMTP 465, both implicit TLS). */
export const ownServerAccount = (address: string) => {
  const s = clientSettings();
  return { imapHost: s.imap.host, imapPort: s.imap.port, imapSecure: true, smtpHost: s.smtp.host, smtpPort: s.smtp.port, smtpSecure: true, username: address.toLowerCase() };
};

/** Before the staff account is created: the mail server is configured and the address is still free. */
export const preflightStaffMailbox = async (localPart: string) => {
  const cfg = requireStalwart();
  const address = `${localPart}@${stalwartDomain()}`;
  if (await viaStalwart(() => findMailboxByAddress(cfg, address))) throw new HttpError(409, 'MAILBOX_EXISTS');
  return { cfg, address };
};

/**
 * Creates the staff member's mailbox with a generated password and connects it in their workspace mail
 * (password stored encrypted, like any workspace account). The password is returned once, for the admin
 * to hand over; it is never logged.
 */
export const createStaffMailbox = async (
  cfg: StalwartConfig,
  user: { id: string; firstName: string; lastName: string },
  localPart: string,
): Promise<{ mailbox: Mailbox; password: string; workspaceAccountId: string | null }> => {
  const password = generatePassword();
  const mailbox = await viaStalwart(() =>
    createMailbox(cfg, { localPart, displayName: `${user.firstName} ${user.lastName}`.trim() || null, password, quotaBytes: null, aliases: [] }),
  );
  const workspaceAccountId = await connectWorkspaceMailbox(user.id, mailbox, password);
  return { mailbox, password, workspaceAccountId };
};

/**
 * Connects a mailbox of our server in a staff member's workspace mail (Poçt), password stored encrypted
 * with secretBox, so it shows up in their mail section without them typing anything. An existing
 * workspace account for the same address (e.g. left over from a deleted mailbox) gets the new settings.
 * Returns the workspace account id, or null when it could not be stored (the mailbox exists either way;
 * the staff member can still connect it with e-mail + password).
 */
export const connectWorkspaceMailbox = async (userId: string, mailbox: Pick<Mailbox, 'address' | 'displayName'>, password: string): Promise<string | null> => {
  try {
    const hasDefault = (await prisma.mailAccount.count({ where: { userId, isDefault: true } })) > 0;
    const settings = { ...ownServerAccount(mailbox.address), passwordEnc: seal(password) };
    const account = await prisma.mailAccount.upsert({
      where: { userId_email: { userId, email: mailbox.address } },
      create: { userId, email: mailbox.address, displayName: mailbox.displayName, provider: 'CUSTOM', ...settings, isDefault: !hasDefault },
      update: { ...settings, syncEnabled: true, syncStatus: 'IDLE', syncError: null },
      select: { id: true },
    });
    return account.id;
  } catch (err) {
    console.warn('[stalwart] workspace account for mailbox not connected', (err as Error).message);
    return null;
  }
};

/** Local part of an existing staff member's own address when it is on our domain, else the ad.soyad suggestion. */
export const defaultStaffLocalPart = (user: { email: string; firstName: string; lastName: string }) => {
  const e = user.email.trim().toLowerCase();
  if (isOurAddress(e)) {
    const lp = e.slice(0, e.lastIndexOf('@'));
    if (localPartSchema.safeParse(lp).success) return lp;
  }
  return suggestLocalPart(user.firstName, user.lastName);
};

/** Is this mailbox already connected as a workspace account of the user (own server host)? */
export const hasWorkspaceMailbox = async (userId: string, address: string) =>
  (await prisma.mailAccount.count({ where: { userId, ...workspaceWhere(address) } })) > 0;

/**
 * "Create / connect mailbox" for an EXISTING staff member. A mailbox that is not there yet is created (generated
 * password). One that already exists on the mail server cannot be connected without its password, which we do
 * not have: only with resetPassword a new random one is set on the server (and re-encrypted into every workspace
 * account that uses the mailbox) and connected. The password is returned once; never logged.
 */
export const connectStaffMailbox = async (
  cfg: StalwartConfig,
  user: { id: string; firstName: string; lastName: string },
  localPart: string,
  resetPassword: boolean,
): Promise<{ created: boolean; mailbox: Mailbox; password: string; workspaceAccountId: string | null }> => {
  const address = `${localPart}@${stalwartDomain()}`;
  const existing = await viaStalwart(() => findMailboxByAddress(cfg, address));
  if (!existing) {
    const r = await createStaffMailbox(cfg, user, localPart);
    return { created: true, ...r };
  }
  const protection = protectionOf(existing);
  if (protection) throw new HttpError(409, protection === 'SITE_SENDER' ? 'SITE_SENDER_PROTECTED' : 'MAIL_ADMIN_PROTECTED');
  if (!resetPassword) throw new HttpError(409, 'MAILBOX_PASSWORD_NEEDED');
  if ((await prisma.staffMailbox.findUnique({ where: { address: existing.address }, select: { disabledAt: true } }))?.disabledAt) throw new HttpError(409, 'MAILBOX_DISABLED');
  const password = generatePassword();
  await viaStalwart(() => setMailboxPassword(cfg, existing.id, password));
  await reencryptWorkspaceAccounts(existing.address, password);
  const workspaceAccountId = await connectWorkspaceMailbox(user.id, existing, password);
  return { created: false, mailbox: existing, password, workspaceAccountId };
};
