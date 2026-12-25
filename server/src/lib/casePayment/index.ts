import type { CaseStatus, Locale } from '@prisma/client';
import { prisma } from '../../db.js';
import { badRequest, conflict, forbidden, notFound } from '../http.js';
import { notifyUser } from '../notifications.js';
import { OPEN_STATUSES, openCents } from '../billing/math.js';
import { recordPayment, todayIso } from '../billing/service.js';
import { FINAL_STATUSES } from '../caseFlow.js';
import type { ContractTurn, StepState } from '../caseContracts/flow.js';
import { loadContractInfo } from '../caseContracts/turn.js';

/**
 * Payment step after the Əmək müqaviləsi (status CONTRACT_SIGNED, single-contract flow): the client pays (office; online
 * later); staff record it ("Ödəniş alındı" with amount + plan), then open the embassy documents explicitly ("Davam et —
 * səfirlik sənədlərini aç" → EMBASSY_DOCUMENTS). The main contract (Fertig send) only after the embassy documents are
 * accepted and the payment step is done (mainContractBlock).
 *
 * "Paid" for a case = staff recorded it: a CaseEvent PAYMENT_RECEIVED ("Ödəniş alındı" action) OR the case's
 * client invoices are all PAID (at least one, none open) — so a payment recorded in the billing module counts too.
 * Recording through the action pays the open invoices of the case (method CASH) or, without an invoice, writes a
 * ClientPayment when an amount is given; with a plan it creates a billing payment plan (recordCasePayment).
 */

export const PAYMENT_EVENT = 'PAYMENT_RECEIVED';
/** Office-visit reason (lib/clientProcess/texts VISIT_REASONS) of the payment appointment. */
export const PAYMENT_VISIT_REASON = 'payment';

export interface CasePayment {
  paid: boolean;
  paidAt: Date | null;
  /** Open amount of the case's issued invoices (0 = no open invoice). */
  openCents: number;
  currency: string;
  invoiceNumber: string | null;
  /** Next upcoming office visit booked for the payment; `confirmed` = staff confirmed the time (else "Gözləyir"). */
  visit: { id: string; startsAt: Date; endsAt: Date; location: string | null; confirmed: boolean } | null;
  /** The payment step was waived ("Ödənişsiz qəbul et", ADMIN+, reason audited). */
  waived: boolean;
}

/** Note prefix of the PAYMENT_RECEIVED event written by "Ödənişsiz qəbul et" (waivePayment). */
export const WAIVED_NOTE = 'Ödənişsiz qəbul edildi';

/** Pure: is the client expected to pay now (single-contract flow: Əmək müqaviləsi approved, nothing sent after it)? */
export const paymentDue = (f: { status: CaseStatus; contractTurn?: ContractTurn | null; work?: StepState | null; paid?: boolean | null }): boolean =>
  f.status === 'CONTRACT_SIGNED' && f.contractTurn === 'STAFF' && f.work === 'NOT_SENT' && f.paid === false;

/** Payment facts of several cases (3 queries). */
export const loadCasePayments = async (caseIds: string[], now = new Date()): Promise<Map<string, CasePayment>> => {
  const ids = [...new Set(caseIds)];
  const out = new Map<string, CasePayment>();
  if (!ids.length) return out;
  const [events, invoices, visits] = await Promise.all([
    prisma.caseEvent.findMany({ where: { caseId: { in: ids }, type: PAYMENT_EVENT }, orderBy: { createdAt: 'asc' }, select: { caseId: true, createdAt: true, note: true } }),
    prisma.clientInvoice.findMany({
      where: { caseId: { in: ids }, status: { in: [...OPEN_STATUSES, 'PAID'] } },
      orderBy: { dueDate: 'asc' },
      select: { caseId: true, number: true, status: true, grossCents: true, paidCents: true, currency: true, paidAt: true },
    }),
    prisma.booking.findMany({
      where: { caseId: { in: ids }, topic: PAYMENT_VISIT_REASON, status: 'BOOKED', slot: { kind: 'OFFICE', endsAt: { gt: now } } },
      orderBy: { slot: { startsAt: 'asc' } },
      select: { id: true, caseId: true, confirmedAt: true, slot: { select: { startsAt: true, endsAt: true, location: true } } },
    }),
  ]);
  for (const id of ids) {
    const ev = events.find((e) => e.caseId === id);
    const inv = invoices.filter((i) => i.caseId === id);
    const open = inv.filter((i) => i.status !== 'PAID');
    const paidInv = inv.filter((i) => i.status === 'PAID');
    const paid = !!ev || (!open.length && paidInv.length > 0);
    const v = visits.find((b) => b.caseId === id);
    out.set(id, {
      paid,
      paidAt: ev?.createdAt ?? (paid ? (paidInv.map((i) => i.paidAt).filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0] ?? null) : null),
      openCents: open.reduce((n, i) => n + openCents(i), 0),
      currency: (open[0] ?? paidInv[0])?.currency ?? 'EUR',
      invoiceNumber: open[0]?.number ?? null,
      visit: v ? { id: v.id, startsAt: v.slot.startsAt, endsAt: v.slot.endsAt, location: v.slot.location, confirmed: !!v.confirmedAt } : null,
      waived: !!ev?.note?.startsWith(WAIVED_NOTE),
    });
  }
  return out;
};

/** Payment recorded (case stays in CONTRACT_SIGNED): staff open the embassy documents next ("Davam et"). */
const NOTE: Record<Locale, { title: string; body: string }> = {
  az: { title: 'Ödənişiniz qəbul edildi', body: 'Ödənişiniz qəbul edildi — tezliklə səfirlik sənədlərini yükləmək üçün bölmə açılacaq. Açılanda bildiriş alacaqsınız.' },
  de: { title: 'Ihre Zahlung ist eingegangen', body: 'Ihre Zahlung ist eingegangen — der Bereich zum Hochladen Ihrer Botschaftsunterlagen wird in Kürze freigeschaltet. Sie erhalten dann eine Nachricht.' },
  en: { title: 'Your payment was received', body: 'Your payment was received — the section for uploading your embassy documents will open soon. You will be notified when it does.' },
  ru: { title: 'Ваш платёж получен', body: 'Ваш платёж получен — скоро откроется раздел для загрузки документов для посольства. Мы сообщим, когда он откроется.' },
};

/** "Hamısı vizadan sonra": the agreement is recorded (nothing paid yet). */
const NOTE_LATER: Record<Locale, { title: string; body: string }> = {
  az: { title: 'Ödəniş razılaşmanız qeydə alındı', body: 'Ödəniş razılaşmanız qeydə alındı (ödəniş vizadan sonra) — tezliklə səfirlik sənədlərini yükləmək üçün bölmə açılacaq.' },
  de: { title: 'Ihre Zahlungsvereinbarung wurde erfasst', body: 'Ihre Zahlungsvereinbarung wurde erfasst (Zahlung nach dem Visum) — der Bereich zum Hochladen Ihrer Botschaftsunterlagen wird in Kürze freigeschaltet.' },
  en: { title: 'Your payment agreement was recorded', body: 'Your payment agreement was recorded (payment after the visa) — the section for uploading your embassy documents will open soon.' },
  ru: { title: 'Ваша договорённость об оплате записана', body: 'Ваша договорённость об оплате записана (оплата после визы) — скоро откроется раздел для загрузки документов для посольства.' },
};

/** "Davam et — səfirlik sənədlərini aç": the embassy documents step is open. */
export const NOTE_EMBASSY: Record<Locale, { title: string; body: string }> = {
  az: { title: 'Səfirlik sənədlərinizi yükləyin', body: 'Səfirlik sənədlərinizi yükləyin. Sənədləriniz qəbul edildikdən sonra əsas müqaviləniz hazırlanıb sizə göndəriləcək; səfirlik görüşünü hələ götürməyin.' },
  de: { title: 'Laden Sie Ihre Botschaftsunterlagen hoch', body: 'Laden Sie jetzt Ihre Unterlagen für die Botschaft hoch. Sobald sie angenommen sind, wird Ihr Hauptvertrag vorbereitet und Ihnen geschickt; buchen Sie den Botschaftstermin noch nicht.' },
  en: { title: 'Upload your embassy documents', body: 'Please upload your embassy documents. Once they are accepted, your main contract is prepared and sent to you; do not book the embassy appointment yet.' },
  ru: { title: 'Загрузите документы для посольства', body: 'Загрузите документы для посольства. После их принятия мы подготовим и отправим вам основной договор; пока не записывайтесь в посольство.' },
};

/** Payment plan of the "Ödəniş alındı" dialog. */
export const PAYMENT_PLANS = ['NOW', 'HALF', 'AFTER_VISA'] as const;
export type CasePaymentPlan = (typeof PAYMENT_PLANS)[number];
/** Currencies offered in the dialog (AZN default; the billing module also knows TRY). */
export const PAYMENT_CURRENCIES = ['AZN', 'EUR'] as const;

const LABEL = { now: 'Ödəniş (indi)', later: 'Ödəniş (vizadan sonra)' };

/**
 * Pure: instalments of a plan for the total (gross cents). `now` = invoiced and paid at once (DATE today);
 * the "after visa" part is due when the case reaches APPROVED (lib/billing/plans fireCaseStatusInstallments).
 */
export const planInstallments = (totalCents: number, plan: CasePaymentPlan, today: string) => {
  const nowItem = (amountCents: number) => ({ label: LABEL.now, trigger: 'DATE', dueDate: today, amountCents, payNow: true });
  const later = (amountCents: number) => ({ label: LABEL.later, trigger: 'CASE_STATUS:APPROVED', dueDate: null, amountCents, payNow: false });
  if (plan === 'NOW') return [nowItem(totalCents)];
  if (plan === 'AFTER_VISA') return [later(totalCents)];
  const first = Math.ceil(totalCents / 2);
  return [nowItem(first), later(totalCents - first)].filter((i) => i.amountCents > 0);
};

export interface RecordPaymentInput {
  amountCents?: number | null;
  currency?: (typeof PAYMENT_CURRENCIES)[number] | null;
  plan?: CasePaymentPlan | null;
  note?: string | null;
}

/**
 * Staff action "Ödəniş alındı": records the payment step, closes the booked payment visit and tells the client.
 * With amount + plan: a payment plan (lib/billing/plans) for the total — the "now" part is invoiced and paid at once,
 * the "after visa" part waits for APPROVED — so Finance and the exports list it. Without: the open invoices of the case
 * are paid (legacy). The case is NOT moved: staff open the embassy documents with "Davam et" (unlockEmbassyDocs).
 */
export const recordCasePayment = async (caseId: string, actorId: string, input: RecordPaymentInput = {}, now = new Date()) => {
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { id: true, status: true, clientId: true, number: true, client: { select: { locale: true } } } });
  if (!c) throw notFound('CASE_NOT_FOUND');
  if (FINAL_STATUSES.includes(c.status)) throw conflict('CASE_CLOSED');
  const state = (await loadCasePayments([c.id], now)).get(c.id);
  if (state?.paid) throw conflict('ALREADY_PAID');

  let paidCents = 0;
  let planId: string | null = null;
  const plan = input.plan ?? null;
  if (plan) {
    if (!input.amountCents || input.amountCents <= 0) throw badRequest('AMOUNT_REQUIRED');
    const today = todayIso(now);
    const items = planInstallments(input.amountCents, plan, today);
    const { createPlan } = await import('../billing/plans.js');
    const created = await createPlan(
      { clientId: c.clientId, caseId: c.id, title: `Xidmət haqqı – ${c.number}`, currency: input.currency ?? 'AZN', installments: items.map(({ payNow: _p, ...i }) => i) },
      actorId,
    );
    planId = created.plan.id;
    const invoices = await prisma.clientInvoice.findMany({ where: { planId, status: { in: OPEN_STATUSES } }, select: { id: true, grossCents: true, paidCents: true, status: true } });
    for (const inv of invoices) {
      const amount = openCents(inv);
      if (amount > 0) {
        await recordPayment(inv.id, { amountCents: amount, method: 'CASH', note: input.note ?? undefined }, actorId, now);
        paidCents += amount;
      }
    }
  } else {
    const open = await prisma.clientInvoice.findMany({ where: { caseId: c.id, status: { in: OPEN_STATUSES } }, select: { id: true, grossCents: true, paidCents: true, status: true } });
    for (const inv of open) {
      const amount = openCents(inv);
      if (amount > 0) {
        await recordPayment(inv.id, { amountCents: amount, method: 'CASH', note: input.note ?? undefined }, actorId, now);
        paidCents += amount;
      }
    }
    if (!open.length && input.amountCents && input.amountCents > 0) {
      await prisma.clientPayment.create({ data: { clientId: c.clientId, caseId: c.id, amountCents: input.amountCents, currency: input.currency ?? 'AZN', method: 'CASH', paidAt: now, note: input.note ?? null, recordedById: actorId } });
      paidCents = input.amountCents;
    }
  }
  const planNote = plan ? `Plan: ${plan}; ${(input.amountCents ?? 0) / 100} ${input.currency ?? 'AZN'}` : null;
  await prisma.caseEvent.create({ data: { caseId: c.id, type: PAYMENT_EVENT, note: [planNote, input.note].filter(Boolean).join(' — ') || null, actorId, visibleToClient: false } });
  await prisma.booking.updateMany({ where: { caseId: c.id, topic: PAYMENT_VISIT_REASON, status: 'BOOKED' }, data: { status: 'DONE' } });
  const texts = plan === 'AFTER_VISA' ? NOTE_LATER : NOTE;
  const t = texts[c.client.locale] ?? texts.az;
  await notifyUser(c.clientId, { type: 'CASE_PAYMENT_RECEIVED', title: t.title, body: t.body, link: `/account/cases/${c.id}`, caseId: c.id, email: false }).catch(() => undefined);
  await syncSettlement(c.id, actorId);
  return { paid: true, paidCents, planId, plan, movedOn: false };
};

/** The case's row in the settlement ledger ("Hesablaşmalar") follows the recorded payment. Never throws. */
const syncSettlement = (caseId: string, actorId: string) =>
  import('../settlement/casePayment.js').then((m) => m.syncCasePaymentSettlement(caseId, actorId)).catch(() => null);

/** "Ödənişsiz qəbul et": the payment step is done without money. */
const NOTE_WAIVED: Record<Locale, { title: string; body: string }> = {
  az: { title: 'Ödəniş addımı tamamlandı', body: 'Ödəniş addımı tamamlandı — tezliklə səfirlik sənədlərini yükləmək üçün bölmə açılacaq. Açılanda bildiriş alacaqsınız.' },
  de: { title: 'Zahlungsschritt abgeschlossen', body: 'Der Zahlungsschritt ist abgeschlossen — der Bereich zum Hochladen Ihrer Botschaftsunterlagen wird in Kürze freigeschaltet. Sie erhalten dann eine Nachricht.' },
  en: { title: 'Payment step completed', body: 'The payment step is completed — the section for uploading your embassy documents will open soon. You will be notified when it does.' },
  ru: { title: 'Этап оплаты завершён', body: 'Этап оплаты завершён — скоро откроется раздел для загрузки документов для посольства. Мы сообщим, когда он откроется.' },
};

/**
 * Staff action "Ödənişsiz qəbul et" (ADMIN / SUPER_ADMIN, reason; the route audits it): the payment step counts as done
 * without money (PAYMENT_RECEIVED event with the WAIVED_NOTE prefix, nothing in billing), the booked payment visit is
 * closed and the client is told. The case is not moved ("Davam et" comes next, without a force).
 */
export const waivePayment = async (caseId: string, actor: { id: string; role: string }, reason: string, now = new Date()) => {
  if (actor.role !== 'ADMIN' && actor.role !== 'SUPER_ADMIN') throw forbidden('OVERRIDE_NOT_ALLOWED');
  const why = reason.trim();
  if (why.length < 3) throw badRequest('REASON_REQUIRED');
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { id: true, status: true, clientId: true, client: { select: { locale: true } } } });
  if (!c) throw notFound('CASE_NOT_FOUND');
  if (FINAL_STATUSES.includes(c.status)) throw conflict('CASE_CLOSED');
  if (c.status !== 'CONTRACT_SIGNED') throw conflict('INVALID_TRANSITION');
  if ((await loadCasePayments([c.id], now)).get(c.id)?.paid) throw conflict('ALREADY_PAID');
  await prisma.caseEvent.create({ data: { caseId: c.id, type: PAYMENT_EVENT, note: `${WAIVED_NOTE}: ${why}`.slice(0, 2000), actorId: actor.id, visibleToClient: false } });
  await prisma.booking.updateMany({ where: { caseId: c.id, topic: PAYMENT_VISIT_REASON, status: 'BOOKED' }, data: { status: 'DONE' } });
  const t = NOTE_WAIVED[c.client.locale] ?? NOTE_WAIVED.az;
  await notifyUser(c.clientId, { type: 'CASE_PAYMENT_WAIVED', title: t.title, body: t.body, link: `/account/cases/${c.id}`, caseId: c.id, email: false }).catch(() => undefined);
  await syncSettlement(c.id, actor.id);
  return { paid: true, waived: true };
};

// ─── Payment office visit: staff confirm the time or ask for another one ───

const fmtVisit = (d: Date, locale: Locale) =>
  new Intl.DateTimeFormat({ az: 'az-Latn-AZ', de: 'de-DE', en: 'en-GB', ru: 'ru-RU' }[locale] ?? 'az-Latn-AZ', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Baku' }).format(d);

const VISIT_CONFIRMED: Record<Locale, (when: string, place: string) => { title: string; body: string }> = {
  az: (w, p) => ({ title: `Görüşünüz təsdiqləndi: ${w}`, body: `Ödəniş üçün ofis görüşünüz təsdiqləndi: ${w}${p ? ` · ${p}` : ''}. Sizi gözləyirik.` }),
  de: (w, p) => ({ title: `Ihr Termin ist bestätigt: ${w}`, body: `Ihr Bürotermin für die Zahlung ist bestätigt: ${w}${p ? ` · ${p}` : ''}. Wir erwarten Sie.` }),
  en: (w, p) => ({ title: `Your visit is confirmed: ${w}`, body: `Your office visit for the payment is confirmed: ${w}${p ? ` · ${p}` : ''}. We look forward to seeing you.` }),
  ru: (w, p) => ({ title: `Ваш визит подтверждён: ${w}`, body: `Ваш визит в офис для оплаты подтверждён: ${w}${p ? ` · ${p}` : ''}. Ждём вас.` }),
};

const VISIT_OTHER_TIME: Record<Locale, (when: string, message: string) => { title: string; body: string }> = {
  az: (w, m) => ({ title: 'Ofis görüşü üçün başqa vaxt seçin', body: `${w} vaxtı bizə uyğun gəlmir. Zəhmət olmasa ödəniş kartında başqa gün və vaxt seçin.${m ? `\n\n${m}` : ''}` }),
  de: (w, m) => ({ title: 'Bitte wählen Sie einen anderen Bürotermin', body: `Der Termin ${w} passt uns leider nicht. Bitte wählen Sie in der Zahlungskarte einen anderen Tag und eine andere Uhrzeit.${m ? `\n\n${m}` : ''}` }),
  en: (w, m) => ({ title: 'Please pick another time for the office visit', body: `${w} does not suit us. Please pick another day and time in the payment card.${m ? `\n\n${m}` : ''}` }),
  ru: (w, m) => ({ title: 'Выберите другое время визита в офис', body: `Время ${w} нам не подходит. Пожалуйста, выберите другой день и время в карточке оплаты.${m ? `\n\n${m}` : ''}` }),
};

const loadPaymentVisit = async (caseId: string, now: Date) => {
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { id: true, clientId: true, client: { select: { locale: true } } } });
  if (!c) throw notFound('CASE_NOT_FOUND');
  const v = await prisma.booking.findFirst({
    where: { caseId, topic: PAYMENT_VISIT_REASON, status: 'BOOKED', slot: { kind: 'OFFICE', endsAt: { gt: now } } },
    orderBy: { slot: { startsAt: 'asc' } },
    select: { id: true, confirmedAt: true, slot: { select: { startsAt: true, location: true } } },
  });
  if (!v) throw notFound('BOOKING_NOT_FOUND');
  return { c, v };
};

/** "Təsdiqlə": staff confirm the client's payment visit; the client sees "Görüşünüz təsdiqləndi: …". */
export const confirmPaymentVisit = async (caseId: string, now = new Date()) => {
  const { c, v } = await loadPaymentVisit(caseId, now);
  if (!v.confirmedAt) await prisma.booking.update({ where: { id: v.id }, data: { confirmedAt: now } });
  const msg = (VISIT_CONFIRMED[c.client.locale] ?? VISIT_CONFIRMED.az)(fmtVisit(v.slot.startsAt, c.client.locale), v.slot.location ?? '');
  if (!v.confirmedAt) await notifyUser(c.clientId, { type: 'OFFICE_VISIT_APPROVED', ...msg, link: `/account/cases/${c.id}#payment`, caseId: c.id }).catch(() => undefined);
  return { bookingId: v.id, confirmed: true };
};

/** "Başqa vaxt təklif et": the booked time is released (cancelled) and the client picks another one. */
export const proposeOtherPaymentVisit = async (caseId: string, message: string | null, now = new Date()) => {
  const { c, v } = await loadPaymentVisit(caseId, now);
  const res = await prisma.booking.updateMany({ where: { id: v.id, status: 'BOOKED' }, data: { status: 'CANCELLED' } });
  if (!res.count) throw conflict('BOOKING_NOT_ACTIVE');
  const msg = (VISIT_OTHER_TIME[c.client.locale] ?? VISIT_OTHER_TIME.az)(fmtVisit(v.slot.startsAt, c.client.locale), message?.trim() ?? '');
  await notifyUser(c.clientId, { type: 'OFFICE_VISIT_OTHER_TIME', ...msg, link: `/account/cases/${c.id}#payment`, caseId: c.id }).catch(() => undefined);
  return { bookingId: v.id, cancelled: true };
};

/** Event of the explicit "Davam et — səfirlik sənədlərini aç" (data: { forced, reason }). */
export const UNLOCK_EVENT = 'EMBASSY_DOCS_UNLOCKED';

/**
 * Staff action "Davam et — səfirlik sənədlərini aç": CONTRACT_SIGNED (Əmək müqaviləsi approved) → EMBASSY_DOCUMENTS,
 * only after the payment step. ADMIN / SUPER_ADMIN may unlock without it (`force` + reason; the route audits it).
 */
export const unlockEmbassyDocs = async (caseId: string, actor: { id: string; role: string }, opts: { force?: boolean; reason?: string | null } = {}, now = new Date()) => {
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { id: true, status: true, clientId: true, client: { select: { locale: true } } } });
  if (!c) throw notFound('CASE_NOT_FOUND');
  if (c.status !== 'CONTRACT_SIGNED') throw conflict('INVALID_TRANSITION');
  if (!(await import('../caseContracts/service.js').then((m) => m.labourContractApproved(caseId)))) throw conflict('CONTRACT_NOT_APPROVED');
  const paid = (await loadCasePayments([c.id], now)).get(c.id)?.paid ?? false;
  let forced = false;
  if (!paid) {
    if (!opts.force) throw conflict('PAYMENT_NOT_RECORDED');
    if (actor.role !== 'ADMIN' && actor.role !== 'SUPER_ADMIN') throw forbidden('OVERRIDE_NOT_ALLOWED');
    if (!opts.reason || opts.reason.trim().length < 3) throw badRequest('REASON_REQUIRED');
    forced = true;
  }
  await import('../caseFlow.js').then((m) => m.staffConfirmContract(caseId, actor.id, { silent: true, approve: false }));
  await prisma.caseEvent.create({ data: { caseId, type: UNLOCK_EVENT, note: forced ? `Ödənişsiz açıldı: ${opts.reason!.trim()}`.slice(0, 2000) : null, actorId: actor.id, visibleToClient: false } });
  const t = NOTE_EMBASSY[c.client.locale] ?? NOTE_EMBASSY.az;
  await notifyUser(c.clientId, { type: 'EMBASSY_DOCS_REQUESTED', title: t.title, body: t.body, link: `/account/cases/${c.id}`, caseId: c.id }).catch(() => undefined);
  return { movedOn: true, forced };
};

/**
 * CONTRACT_SIGNED + Əmək müqaviləsi approved → EMBASSY_DOCUMENTS (silent; `approve: false`). True when the case was moved;
 * never throws. Kept for callers that move a case on themselves.
 */
export const moveToEmbassyAfterPayment = async (caseId: string, status: CaseStatus, actorId: string): Promise<boolean> => {
  if (status !== 'CONTRACT_SIGNED') return false;
  try {
    if (!(await import('../caseContracts/service.js').then((m) => m.labourContractApproved(caseId)))) return false;
    await import('../caseFlow.js').then((m) => m.staffConfirmContract(caseId, actorId, { silent: true, approve: false }));
    return true;
  } catch (err) {
    console.warn('[casePayment] case not moved to the embassy documents', caseId, (err as Error).message);
    return false;
  }
};

/**
 * Gate of the main contract (first Fertig send, lib/clientFolders/readyDocs): only after the payment step AND the
 * embassy documents are all accepted (EMBASSY_REVIEW) or later. Null = allowed, else the reason.
 */
export const MAIN_CONTRACT_LATER: CaseStatus[] = ['APPOINTMENT_SCHEDULED', 'DECISION_PENDING', 'APPROVED', 'REJECTED'];
export type MainContractBlock = 'PAYMENT' | 'EMBASSY_DOCS';
export const mainContractBlockOf = (f: { status: CaseStatus; paid: boolean; embassyAccepted: boolean }): MainContractBlock | null => {
  if (MAIN_CONTRACT_LATER.includes(f.status)) return null;
  if (!f.paid) return 'PAYMENT';
  if (f.status !== 'EMBASSY_REVIEW' || !f.embassyAccepted) return 'EMBASSY_DOCS';
  return null;
};

export const mainContractBlock = async (caseId: string, now = new Date()): Promise<MainContractBlock | null> => {
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { status: true } });
  if (!c) return null;
  if (MAIN_CONTRACT_LATER.includes(c.status)) return null;
  const [pay, reqs] = await Promise.all([
    loadCasePayments([caseId], now).then((m) => m.get(caseId)),
    prisma.documentRequirement.findMany({ where: { caseId, stage: 'EMBASSY', required: true }, select: { documents: { where: { status: 'ACCEPTED' }, select: { id: true }, take: 1 } } }),
  ]);
  return mainContractBlockOf({ status: c.status, paid: pay?.paid ?? false, embassyAccepted: reqs.every((r) => r.documents.length > 0) });
};

/** Client portal / app: the payment step of one own case (due now, paid, the amount of the open invoice, the booked office visit). */
export const paymentViewFor = async (caseId: string, now = new Date()) => {
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { id: true, status: true, contract: { select: { signedAt: true, signatureRequestId: true } } } });
  if (!c) throw notFound('CASE_NOT_FOUND');
  const [info, pay] = await Promise.all([loadContractInfo([c], now).then((m) => m.get(c.id)), loadCasePayments([c.id], now).then((m) => m.get(c.id))]);
  const paid = pay?.paid ?? false;
  const due = paymentDue({ status: c.status, contractTurn: info?.turn, work: info?.work, paid });
  // Who confirms the visit time: the referral partner who meets the client (lib/partnerPortal/visits), else the team.
  const partner = pay?.visit ? await import('../partnerPortal/visits.js').then((m) => m.meetingPartnerOf(c.id)).catch(() => null) : null;
  return {
    caseId: c.id,
    due,
    paid,
    paidAt: pay?.paidAt ?? null,
    amountCents: pay && pay.openCents > 0 ? pay.openCents : null,
    currency: pay?.currency ?? 'EUR',
    invoiceNumber: pay?.invoiceNumber ?? null,
    visit: pay?.visit ? { ...pay.visit, confirmBy: partner ? ('PARTNER' as const) : ('STAFF' as const), partnerName: partner?.name ?? null } : null,
    waived: pay?.waived ?? false,
  };
};
