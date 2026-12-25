import type { Locale } from '@prisma/client';
import { prisma } from '../../db.js';
import { notifyUser } from '../notifications.js';
import { loadPartnerPerms } from '../partnerAccess/context.js';
import { PAYMENT_VISIT_REASON } from '../casePayment/index.js';

/**
 * Office visit for the payment, after the Əmək müqaviləsi: a client who came through a referral partner (the case's referrer, else the
 * partner who owns the client account) pays the PARTNER, who meets the client — so the partner confirms the time or proposes
 * another one (lib/casePayment confirmPaymentVisit / proposeOtherPaymentVisit, same code as staff). Clients without a partner
 * (or whose partner has no portal login / no `officeVisit` permission) keep the staff flow; ADMIN+ can always confirm as a fallback.
 */

export interface MeetingPartner {
  partnerId: string;
  userId: string;
  name: string;
  locale: Locale;
}

/** The partner who meets each client (case id → partner), only partners who can act in the portal. */
export const meetingPartnersOf = async (caseIds: string[]): Promise<Map<string, MeetingPartner>> => {
  const out = new Map<string, MeetingPartner>();
  if (!caseIds.length) return out;
  const cases = await prisma.case.findMany({ where: { id: { in: caseIds } }, select: { id: true, referrerId: true, client: { select: { ownerPartnerId: true } } } });
  const ids = [...new Set(cases.flatMap((c) => [c.referrerId ?? c.client.ownerPartnerId].filter((x): x is string => !!x)))];
  if (!ids.length) return out;
  const partners = await prisma.referralPartner.findMany({
    where: { id: { in: ids }, active: true, approvalStatus: 'APPROVED', userId: { not: null }, user: { is: { role: 'AGENT', isActive: true } } },
    select: { id: true, name: true, visibility: true, isReferrer: true, userId: true, user: { select: { locale: true } } },
  });
  const allowed = new Map<string, (typeof partners)[number]>();
  for (const p of partners) if ((await loadPartnerPerms(p)).perms.officeVisit) allowed.set(p.id, p);
  for (const c of cases) {
    const p = allowed.get(c.referrerId ?? c.client.ownerPartnerId ?? '');
    if (p?.userId) out.set(c.id, { partnerId: p.id, userId: p.userId, name: p.name, locale: p.user?.locale ?? 'az' });
  }
  return out;
};

export const meetingPartnerOf = async (caseId: string) => (await meetingPartnersOf([caseId])).get(caseId) ?? null;

const TEXT: Record<Locale, { title: (c: string, when: string) => string; body: (c: string, n: string, when: string, place: string) => string; cta: string }> = {
  az: {
    title: (c, w) => `Müştəriniz ofis görüşü seçdi: ${c} — ${w}`,
    body: (c, n, w, p) => `Müştəriniz ${c} (müraciət ${n}) ödənişi sizə etmək üçün görüş vaxtı seçdi: ${w}${p ? ` · ${p}` : ''}. Vaxtı təsdiqləyin və ya başqa vaxt təklif edin.`,
    cta: 'Vaxtı təsdiqlə',
  },
  de: {
    title: (c, w) => `Ihr Kunde hat einen Termin gewählt: ${c} — ${w}`,
    body: (c, n, w, p) => `Ihr Kunde ${c} (Antrag ${n}) hat für die Zahlung an Sie einen Termin gewählt: ${w}${p ? ` · ${p}` : ''}. Bitte bestätigen Sie die Zeit oder schlagen Sie eine andere vor.`,
    cta: 'Termin bestätigen',
  },
  en: {
    title: (c, w) => `Your client picked a visit time: ${c} — ${w}`,
    body: (c, n, w, p) => `Your client ${c} (application ${n}) picked a time to pay you: ${w}${p ? ` · ${p}` : ''}. Please confirm the time or propose another one.`,
    cta: 'Confirm the time',
  },
  ru: {
    title: (c, w) => `Ваш клиент выбрал время визита: ${c} — ${w}`,
    body: (c, n, w, p) => `Ваш клиент ${c} (заявка ${n}) выбрал время для оплаты вам: ${w}${p ? ` · ${p}` : ''}. Подтвердите время или предложите другое.`,
    cta: 'Подтвердить время',
  },
};

const fmt = (d: Date, locale: Locale) =>
  new Intl.DateTimeFormat({ az: 'az-Latn-AZ', de: 'de-DE', en: 'en-GB', ru: 'ru-RU', tr: 'tr-TR', uk: 'uk-UA' }[locale] ?? 'az-Latn-AZ', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Baku' }).format(d);

/**
 * The client booked (or moved) the payment visit: the partner who meets them is told (in-app + e-mail) and sees the
 * "Gəliş vaxtını təsdiqlə / başqa vaxt təklif et" action. Never throws.
 */
export const notifyPartnerOfPaymentVisit = async (caseId: string, startsAt: Date, place: string | null) => {
  try {
    const partner = await meetingPartnerOf(caseId);
    if (!partner) return;
    const c = await prisma.case.findUnique({ where: { id: caseId }, select: { number: true, client: { select: { firstName: true, lastName: true } } } });
    if (!c) return;
    const t = TEXT[partner.locale] ?? TEXT.az;
    const name = `${c.client.firstName} ${c.client.lastName}`.trim();
    const when = fmt(startsAt, partner.locale);
    await notifyUser(partner.userId, {
      type: 'PARTNER_OFFICE_VISIT',
      title: t.title(name, when),
      body: t.body(name, c.number, when, place ?? ''),
      link: `/partner/clients/${caseId}`,
      caseId,
      ctaLabel: t.cta,
      push: false,
    });
  } catch (err) {
    console.error('[partner-portal] visit notification failed', caseId, err);
  }
};

/** Payment visits of the partner's own clients that wait for the partner (booked, not confirmed, still ahead): the overview tasks. */
export const pendingPaymentVisits = async (partnerId: string, now = new Date()) => {
  const rows = await prisma.booking.findMany({
    where: {
      topic: PAYMENT_VISIT_REASON,
      status: 'BOOKED',
      confirmedAt: null,
      slot: { kind: 'OFFICE', endsAt: { gt: now } },
      case: { status: 'CONTRACT_SIGNED', OR: [{ referrerId: partnerId }, { referrerId: null, client: { ownerPartnerId: partnerId } }] },
    },
    orderBy: { slot: { startsAt: 'asc' } },
    take: 100,
    select: { id: true, caseId: true, slot: { select: { startsAt: true, location: true } }, case: { select: { number: true, client: { select: { firstName: true, lastName: true } } } } },
  });
  return rows.flatMap((b) => (b.caseId && b.case ? [{ bookingId: b.id, caseId: b.caseId, caseNumber: b.case.number, client: `${b.case.client.firstName} ${b.case.client.lastName}`.trim(), startsAt: b.slot.startsAt, location: b.slot.location }] : []));
};
