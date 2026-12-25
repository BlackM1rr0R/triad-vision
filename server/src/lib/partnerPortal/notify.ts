import { formatAppointment } from '../caseAppointment/tz.js';
import crypto from 'node:crypto';
import type { CaseStatus, Locale } from '@prisma/client';
import { config } from '../../config.js';
import { prisma } from '../../db.js';
import { renderEmail, sendMail } from '../mailer.js';
import { notifyUser } from '../notifications.js';
import { formatMoney } from '../agents/texts.js';
import { PARTNER_TEXT } from './texts.js';
import { PARTNER_CLIENT_TEXT, type PartnerClientText } from './clientTexts.js';
import { loadPartnerPerms } from '../partnerAccess/context.js';
import { partnerNoticeRule } from '../partnerAccess/permissions.js'; // notifications follow the partner's permission set

/**
 * Notifications for referral partners with a portal login (in-app + e-mail in their language).
 * Every function here is fire-and-forget safe: errors are logged, never thrown.
 */

const clientName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`.trim();

/** Steps where the client has to act (the partner can chase them): message per status. */
const ACTION_TEXT: Partial<Record<CaseStatus, (t: PartnerClientText, client: string, number: string) => { title: string; body: string }>> = {
  CONTRACT_SENT: (t, c, n) => ({ title: t.contractTitle(c), body: t.contractBody(c, n) }),
  EMBASSY_DOCUMENTS: (t, c, n) => ({ title: t.embassyDocsTitle(c), body: t.embassyDocsBody(c, n) }),
  DOCUMENTS_PENDING: (t, c, n) => ({ title: t.docsBackTitle(c), body: t.docsBackBody(c, n) }),
  CANCELLED: (t, c, n) => ({ title: t.cancelledTitle(c), body: t.cancelledBody(c, n) }),
};

/**
 * Called from every case transition (caseFlow): tells the case's partner about the steps that matter
 * to them — appointment set / rescheduled, visa approved, visa refused, and the steps where the client
 * has to act (contract to sign, embassy documents, documents to correct) or the case was cancelled.
 */
export const notifyPartnerCaseStatus = async (caseId: string, to: CaseStatus, eventType?: string) => {
  try {
    if (to !== 'APPROVED' && to !== 'REJECTED' && to !== 'APPOINTMENT_SCHEDULED' && !ACTION_TEXT[to]) return;
    const partnerSelect = { id: true, visibility: true, userId: true, active: true, user: { select: { locale: true, role: true } } } as const;
    const c = await prisma.case.findUnique({
      where: { id: caseId },
      select: {
        number: true,
        appointmentAt: true,
        appointmentTz: true,
        client: { select: { firstName: true, lastName: true } },
        partner: { select: partnerSelect },
        // The referral partner (referrer) who brought the client gets the same news (the client may have no firm).
        referrer: { select: partnerSelect },
        contract: { select: { version: true, signatureRequestId: true } },
      },
    });
    if (!c) return;
    const recipients = [c.partner, c.referrer].filter((p, i, all): p is NonNullable<typeof p> => !!p && all.findIndex((x) => x?.id === p.id) === i);
    const type = to === 'APPOINTMENT_SCHEDULED' ? (eventType === 'APPOINTMENT_RESCHEDULED' ? 'PARTNER_APPOINTMENT_MOVED' : 'PARTNER_APPOINTMENT') : `PARTNER_CASE_${to}`;
    const name = clientName(c.client);
    // "The client must sign": one message per case + contract (a re-send of the same contract does not repeat it).
    const link = to === 'CONTRACT_SENT' ? `/partner/clients/${caseId}?contract=${c.contract?.signatureRequestId ?? `v${c.contract?.version ?? 1}`}` : `/partner/clients/${caseId}`;
    for (const partner of recipients) {
      const userId = partner.userId;
      if (!userId || partner.user?.role !== 'AGENT') continue;
      // Stage news with the client's name and a link to the case page: only if the partner sees both (lib/partnerAccess).
      if (!partnerNoticeRule((await loadPartnerPerms(partner)).perms, type)) continue;
      if (to === 'CONTRACT_SENT' && (await prisma.notification.findFirst({ where: { userId, type, link }, select: { id: true } }))) continue;
      const locale: Locale = partner.user.locale ?? 'az';
      const t = PARTNER_TEXT[locale];
      const action = ACTION_TEXT[to];
      const msg = action
        ? action(PARTNER_CLIENT_TEXT[locale], name, c.number)
        : to === 'APPROVED'
          ? { title: t.approvedTitle(name), body: t.approvedBody(name, c.number) }
          : to === 'REJECTED'
            ? { title: t.rejectedTitle(name), body: t.rejectedBody(name, c.number) }
            : { title: t.appointmentTitle(name), body: t.appointmentBody(name, c.number, c.appointmentAt ? formatAppointment(c.appointmentAt, c.appointmentTz, locale) : '—') };
      await notifyUser(userId, {
        type,
        ...msg,
        link,
        ctaLabel: t.caseCta,
        push: false,
      });
    }
  } catch (err) {
    console.error('[partner-portal] case notification failed', caseId, err);
  }
};

/** Tells partners that commissions were paid (one message per partner and currency). */
export const notifyPartnerCommissionsPaid = async (rows: { partnerId: string; amountCents: number; currency: string }[]) => {
  try {
    const groups = new Map<string, { partnerId: string; currency: string; cents: number; n: number }>();
    for (const r of rows) {
      const k = `${r.partnerId}:${r.currency}`;
      const g = groups.get(k) ?? { partnerId: r.partnerId, currency: r.currency, cents: 0, n: 0 };
      g.cents += r.amountCents;
      g.n++;
      groups.set(k, g);
    }
    for (const g of groups.values()) {
      const p = await prisma.referralPartner.findUnique({ where: { id: g.partnerId }, select: { id: true, visibility: true, userId: true, user: { select: { locale: true, role: true } } } });
      if (!p?.userId || p.user?.role !== 'AGENT') continue;
      if (!partnerNoticeRule((await loadPartnerPerms(p)).perms, 'PARTNER_COMMISSION_PAID')) continue; // no commissions area: no message
      const locale: Locale = p.user.locale ?? 'az';
      const t = PARTNER_TEXT[locale];
      await notifyUser(p.userId, {
        type: 'PARTNER_COMMISSION_PAID',
        title: t.paidTitle(formatMoney(g.cents, g.currency, locale)),
        body: t.paidBody(g.n),
        link: '/partner/commissions',
        ctaLabel: t.commissionsCta,
        push: false,
      });
    }
  } catch (err) {
    console.error('[partner-portal] commission notification failed', err);
  }
};

/**
 * Emails a 7-day "set your password" link through the regular password-reset token flow (the same
 * mechanism as the agent and employer invitations). Earlier unused tokens of the user are dropped.
 */
export const sendPartnerInvite = async (user: { id: string; email: string; locale: Locale; firstName: string }) => {
  await prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } });
  const token = crypto.randomBytes(32).toString('hex');
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });
  const t = PARTNER_TEXT[user.locale] ?? PARTNER_TEXT.az;
  void sendMail(
    user.email,
    `Triad Vision · ${t.inviteTitle}`,
    renderEmail(t.inviteTitle, t.inviteBody(user.firstName), { label: t.inviteCta, url: `${config.clientUrl}/reset-password?token=${token}` }),
  );
};
