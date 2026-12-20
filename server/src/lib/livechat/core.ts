import crypto from 'node:crypto';
import type { LiveChat, LiveChatMessage } from '@prisma/client';
import { config } from '../../config.js';
import { prisma } from '../../db.js';
import { outsideImpersonation } from '../privacy/impersonationContext.js';
import { publish, subscriberCount } from '../messaging/realtime.js';
import { STAFF_ROLES } from '../workspace/team.js';
import { getOfficeHours, isOpen, nextOpening } from '../calls/hours.js';
import { callTexts } from '../calls/texts.js';

/**
 * AI advisor → human live chat. Visitors are anonymous: they hold a signed visitor token (HMAC of the chat id
 * with the server secret) and listen on the realtime hub under the pseudo user `livechat:<id>`. Staff count as
 * online while they have an open realtime stream (same presence as the workspace team page) and are not on
 * leave. A chat nobody accepts within ACCEPT_TIMEOUT_MS becomes MISSED and the visitor gets the contact form.
 */

export const ACCEPT_TIMEOUT_MS = 2 * 60 * 1000;
/**
 * Offline handover: outside office hours / with nobody online the visitor can still open a chat. It waits in the
 * staff queue (WAITING, reason "offline") without the 2-minute timeout, the AI advisor answers meanwhile
 * (lib/livechat/offlineAi.ts) and the first colleague who comes online accepts it. Missed after OFFLINE_TTL_MS.
 */
export const OFFLINE_REASON = 'offline';
export const OFFLINE_TTL_MS = 72 * 60 * 60 * 1000;
export const isOfflineChat = (c: Pick<LiveChat, 'reason'>) => c.reason === OFFLINE_REASON;

export const visitorChannel = (chatId: string) => `livechat:${chatId}`;

const sig = (chatId: string) => crypto.createHmac('sha256', config.jwtSecret).update(`livechat-visitor:${chatId}`).digest('base64url').slice(0, 43);
export const visitorToken = (chatId: string) => `${chatId}.${sig(chatId)}`;

/** Chat id of a valid token for `chatId`, else null. */
export const verifyVisitorToken = (chatId: string, token: unknown) => {
  if (typeof token !== 'string' || token.length > 120) return false;
  const expected = Buffer.from(visitorToken(chatId));
  const got = Buffer.from(token);
  return expected.length === got.length && crypto.timingSafeEqual(expected, got);
};

/** Active staff with a live realtime stream who are not on approved leave right now. */
export const onlineStaffIds = async (now = new Date()) => {
  const staff = await prisma.user.findMany({ where: { role: { in: STAFF_ROLES }, isActive: true }, select: { id: true } });
  const live = staff.map((s) => s.id).filter((id) => subscriberCount(id) > 0);
  if (!live.length) return [];
  const away = await prisma.leaveRequest.findMany({ where: { userId: { in: live }, status: 'APPROVED', startsAt: { lte: now }, endsAt: { gte: now } }, select: { userId: true } });
  const off = new Set(away.map((a) => a.userId));
  return live.filter((id) => !off.has(id));
};

export const allStaffIds = async () => (await prisma.user.findMany({ where: { role: { in: STAFF_ROLES }, isActive: true }, select: { id: true } })).map((u) => u.id);

export const availability = async (now = new Date()) => {
  const hours = await getOfficeHours();
  const open = isOpen(hours, now);
  const online = open ? (await onlineStaffIds(now)).length : 0;
  return { available: open && online > 0, officeOpen: open, staffOnline: online, nextOpen: open ? null : (nextOpening(hours, now)?.toISOString() ?? null) };
};

export type ChatWithMessages = LiveChat & { messages: LiveChatMessage[] };

export const messageDto = (m: LiveChatMessage, staffNames: Map<string, string>) => ({
  id: m.id,
  author: m.author,
  staffName: m.staffId ? (staffNames.get(m.staffId) ?? null) : null,
  body: m.body,
  createdAt: m.createdAt,
});

const names = async (ids: (string | null)[]) => {
  const list = [...new Set(ids.filter((x): x is string => !!x))];
  const rows = list.length ? await prisma.user.findMany({ where: { id: { in: list } }, select: { id: true, firstName: true, lastName: true } }) : [];
  return new Map(rows.map((r) => [r.id, `${r.firstName} ${r.lastName}`.trim()]));
};

/** Visitor view: staff are shown by first name only. */
export const visitorView = async (chat: ChatWithMessages) => {
  const n = await names([chat.staffId, ...chat.messages.map((m) => m.staffId)]);
  const first = new Map([...n].map(([k, v]) => [k, v.split(' ')[0]]));
  return {
    id: chat.id,
    status: chat.status,
    staffName: chat.staffId ? (first.get(chat.staffId) ?? null) : null,
    offline: isOfflineChat(chat),
    acceptDeadline: isOfflineChat(chat) ? null : new Date(chat.createdAt.getTime() + ACCEPT_TIMEOUT_MS).toISOString(),
    /** read receipt: the colleague saw the visitor's messages up to this time */
    staffReadAt: chat.staffReadAt,
    messages: chat.messages.map((m) => messageDto(m, first)),
  };
};

export const staffView = async (chat: ChatWithMessages) => {
  const n = await names([chat.staffId, ...chat.messages.map((m) => m.staffId)]);
  let client: { id: string; firstName: string; lastName: string; email: string; phone: string | null } | null = null;
  if (chat.clientId) client = await prisma.user.findUnique({ where: { id: chat.clientId }, select: { id: true, firstName: true, lastName: true, email: true, phone: true } });
  return {
    id: chat.id,
    status: chat.status,
    locale: chat.locale,
    visitorName: chat.visitorName,
    visitorEmail: chat.visitorEmail,
    visitorPhone: chat.visitorPhone,
    pageUrl: chat.pageUrl,
    reason: chat.reason,
    transcript: (chat.transcript as { role: string; content: string }[] | null) ?? [],
    staff: chat.staffId ? { id: chat.staffId, name: n.get(chat.staffId) ?? '' } : null,
    client,
    inquiryId: chat.inquiryId,
    callbackId: chat.callbackId,
    createdAt: chat.createdAt,
    acceptedAt: chat.acceptedAt,
    closedAt: chat.closedAt,
    acceptDeadline: new Date(chat.createdAt.getTime() + ACCEPT_TIMEOUT_MS).toISOString(),
    visitorReadAt: chat.visitorReadAt,
    staffReadAt: chat.staffReadAt,
    transcriptSavedAt: chat.transcriptSavedAt,
    messages: chat.messages.map((m) => messageDto(m, n)),
  };
};

export const loadChat = (id: string) => prisma.liveChat.findUnique({ where: { id }, include: { messages: { orderBy: { createdAt: 'asc' }, take: 500 } } });

/** VISITOR, STAFF, SYSTEM, or AI (the advisor's answers in an offline chat). */
export const addMessage = async (chat: LiveChat, author: 'VISITOR' | 'STAFF' | 'SYSTEM' | 'AI', body: string, staffId: string | null = null) => {
  const m = await prisma.liveChatMessage.create({ data: { chatId: chat.id, author, body: body.slice(0, 2000), staffId } });
  await prisma.liveChat.update({ where: { id: chat.id }, data: author === 'VISITOR' ? { lastVisitorAt: m.createdAt } : {} });
  const n = await names([staffId]);
  const dto = messageDto(m, n);
  publish(visitorChannel(chat.id), 'livechat.message', { chatId: chat.id, message: { ...dto, staffName: dto.staffName?.split(' ')[0] ?? null } });
  const staffTargets = chat.staffId ? [chat.staffId] : await allStaffIds();
  publish(staffTargets, 'livechat.message', { chatId: chat.id, message: dto });
  return dto;
};

/** Tells every staff member that the queue changed (badge, sound + toast for a new chat). */
export const publishQueue = async (chatId: string, change: 'new' | 'accepted' | 'assigned' | 'closed' | 'missed', extra: Record<string, unknown> = {}) => {
  publish(await allStaffIds(), 'livechat.queue', { chatId, change, ...extra });
};

/** WAITING chats past the accept timeout (offline chats: past OFFLINE_TTL_MS) → MISSED (visitor gets the contact form). Returns the expired ids. */
export const expireWaiting = (now = new Date()) => outsideImpersonation(() => expireWaitingNow(now)); // global upkeep (anyone's chats), not the viewer's data

const expireWaitingNow = async (now: Date) => {
  const stale = await prisma.liveChat.findMany({
    where: {
      status: 'WAITING',
      OR: [
        { createdAt: { lt: new Date(now.getTime() - ACCEPT_TIMEOUT_MS) }, OR: [{ reason: null }, { reason: { not: OFFLINE_REASON } }] },
        { createdAt: { lt: new Date(now.getTime() - OFFLINE_TTL_MS) }, reason: OFFLINE_REASON },
      ],
    },
    select: { id: true, locale: true }, take: 200 });
  const out: string[] = [];
  for (const c of stale) {
    const r = await prisma.liveChat.updateMany({ where: { id: c.id, status: 'WAITING' }, data: { status: 'MISSED', closedAt: now } });
    if (!r.count) continue;
    out.push(c.id);
    const chat = await prisma.liveChat.findUniqueOrThrow({ where: { id: c.id } });
    await addMessage(chat, 'SYSTEM', callTexts(c.locale).chatMissed);
    publish(visitorChannel(c.id), 'livechat.status', { chatId: c.id, status: 'MISSED' });
    await publishQueue(c.id, 'missed');
    await saveTranscript(c.id);
  }
  return out;
};

/** Messages of the other side not read yet (VISITOR for staff, STAFF / AI for the visitor). */
export const unreadCount = (chat: Pick<ChatWithMessages, 'messages' | 'acceptedAt'>, side: 'STAFF' | 'VISITOR', readAt: Date | null) => {
  const from = side === 'STAFF' ? ['VISITOR'] : ['STAFF', 'AI'];
  const since = readAt ?? (side === 'STAFF' ? chat.acceptedAt : null);
  return chat.messages.filter((m) => from.includes(m.author) && (!since || m.createdAt > since)).length;
};

/** Read receipt of one side: stores the time and tells the other side (`livechat.read`). */
export const markRead = async (chat: LiveChat, side: 'STAFF' | 'VISITOR', at = new Date()) => {
  await prisma.liveChat.update({ where: { id: chat.id }, data: side === 'STAFF' ? { staffReadAt: at } : { visitorReadAt: at } });
  const payload = { chatId: chat.id, who: side, at: at.toISOString() };
  if (side === 'STAFF') publish(visitorChannel(chat.id), 'livechat.read', payload);
  else publish(chat.staffId ? [chat.staffId] : await allStaffIds(), 'livechat.read', payload);
};

/** Plain-text transcript (AI turns before the handover + the live messages) for the client's case history. */
export const transcriptLines = (chat: ChatWithMessages, staffNames: Map<string, string> = new Map()) => {
  const ai = Array.isArray(chat.transcript) ? (chat.transcript as { role?: string; content?: string }[]) : [];
  const time = (d: Date) => d.toISOString().slice(0, 16).replace('T', ' ');
  return [
    ...ai.map((m) => `[AI] ${m.role === 'user' ? '›' : '‹'} ${String(m.content ?? '').replace(/\s+/g, ' ').slice(0, 500)}`),
    ...chat.messages.map((m) => {
      const who = m.author === 'VISITOR' ? (chat.visitorName ?? 'Ziyarətçi') : m.author === 'STAFF' ? (m.staffId ? (staffNames.get(m.staffId) ?? 'Əməkdaş') : 'Əməkdaş') : m.author;
      return `${time(m.createdAt)} ${who}: ${m.body.replace(/\s+/g, ' ').slice(0, 1000)}`;
    }),
  ];
};

/**
 * A finished chat of a known client (clientId set) is kept in the client's history: an internal case event
 * (LIVECHAT_TRANSCRIPT, not visible to the client) on the newest case, once (transcriptSavedAt). Without a case the
 * chat stays linked to the client (client 360 lists it).
 */
export const saveTranscript = async (chatId: string) => {
  const chat = await loadChat(chatId);
  if (!chat || !chat.clientId || chat.transcriptSavedAt || (chat.status !== 'CLOSED' && chat.status !== 'MISSED')) return false;
  if (!chat.messages.some((m) => m.author === 'VISITOR' || m.author === 'STAFF')) return false;
  const claimed = await prisma.liveChat.updateMany({ where: { id: chat.id, transcriptSavedAt: null }, data: { transcriptSavedAt: new Date() } });
  if (!claimed.count) return false;
  const c = await prisma.case.findFirst({ where: { clientId: chat.clientId }, orderBy: [{ closedAt: { sort: 'asc', nulls: 'first' } }, { createdAt: 'desc' }], select: { id: true } });
  if (!c) return true;
  const n = await names([chat.staffId, ...chat.messages.map((m) => m.staffId)]);
  const note = [`Canlı söhbət (${chat.locale.toUpperCase()}, ${chat.createdAt.toISOString().slice(0, 10)})`, ...transcriptLines(chat, n)].join('\n').slice(0, 20_000);
  await prisma.caseEvent.create({ data: { caseId: c.id, type: 'LIVECHAT_TRANSCRIPT', note, actorId: chat.staffId, visibleToClient: false } });
  return true;
};

/** Spam guard: the same text a third time in a row from the visitor (flooding) is refused. */
export const isRepeatSpam = (messages: Pick<LiveChatMessage, 'author' | 'body'>[], body: string) => {
  const mine = messages.filter((m) => m.author === 'VISITOR').slice(-2);
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  return mine.length === 2 && mine.every((m) => norm(m.body) === norm(body));
};
