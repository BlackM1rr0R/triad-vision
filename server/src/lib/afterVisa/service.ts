import type { Locale } from '@prisma/client';
import { prisma } from '../../db.js';
import { notifyStaff, notifyUser } from '../notifications.js';
import { isImpersonating } from '../privacy/impersonationContext.js';
import { isTruckCase } from '../code95/truck.js';

/**
 * Visa APPROVED (hook from caseFlow `transition`, like pulseOnCaseStatus): what the client must do next becomes a
 * required task of the portal without anyone having to open it.
 *
 *   1. the arrival plan (flight, first address in Germany, pick-up …) is created as a DRAFT when missing; the client is told
 *      and the portal shows it as the top task (lib/account/nextStep ARRIVAL_PLAN) until the plan is sent;
 *   2. a professional driver (LKW / Bus / Berufskraftfahrer, §19c — lib/code95/truck isTruckCase: visa category or profession)
 *      gets the Cod 95 application opened (REQUESTED, requestedById null = opened by the system, the client cannot withdraw it;
 *      staff may skip / cancel it). The portal order Cod 95 → ADR / Taxo kartı → arrival plan stays (lib/code95/gate).
 *
 * Idempotent (a second call, a re-approval or a retry creates and notifies nothing twice), never throws, does nothing while an
 * admin views the portal as the client.
 */

const TEXT: Record<Locale, { arrivalTitle: string; arrivalBody: string; code95Title: string; code95Body: string; staffTitle: (n: string) => string; staffBody: (c: string) => string }> = {
  az: {
    arrivalTitle: 'Gəlişinizi planlaşdırın',
    arrivalBody: 'Vizanız təsdiqləndi. Növbəti məcburi addım: gəliş planını doldurun — gəliş tarixi, uçuş, Almaniyada ilk ünvan (ev) və qarşılanma. Kabinetinizdə «Gəliş planı» bölməsini açın.',
    code95Title: 'Cod 95 müraciətiniz açıldı',
    code95Body: 'Peşəkar sürücü kimi Cod 95 müraciətiniz avtomatik açıldı və məcburidir. İndi ödənişi edin: ofisə gəlmək üçün kabinetdən vaxt seçin.',
    staffTitle: (n) => `${n}: Cod 95 müraciəti avtomatik açıldı`,
    staffBody: (c) => `${c} üçün viza təsdiqləndi: Cod 95 müraciəti və gəliş planı avtomatik açıldı. Ödənişi qeyd edin, sonra Litvada görüş vaxtını yazın.`,
  },
  de: {
    arrivalTitle: 'Planen Sie Ihre Anreise',
    arrivalBody: 'Ihr Visum wurde erteilt. Nächster Pflichtschritt: Füllen Sie den Anreiseplan aus — Anreisedatum, Flug, erste Adresse in Deutschland (Wohnung) und Abholung. Öffnen Sie im Kundenbereich „Anreiseplan“.',
    code95Title: 'Ihr Code-95-Antrag wurde eröffnet',
    code95Body: 'Als Berufskraftfahrer wurde Ihr Code-95-Antrag automatisch eröffnet; er ist verpflichtend. Bitte zahlen Sie jetzt: Wählen Sie im Kundenbereich einen Termin im Büro.',
    staffTitle: (n) => `${n}: Code-95-Antrag automatisch eröffnet`,
    staffBody: (c) => `Visum für ${c} erteilt: Code-95-Antrag und Anreiseplan wurden automatisch eröffnet. Zahlung erfassen, dann den Termin in Litauen eintragen.`,
  },
  en: {
    arrivalTitle: 'Plan your arrival',
    arrivalBody: 'Your visa was approved. Next required step: fill in the arrival plan — arrival date, flight, your first address (home) in Germany and pick-up. Open "Arrival plan" in your account.',
    code95Title: 'Your Code 95 application was opened',
    code95Body: 'As a professional driver your Code 95 application was opened automatically and is mandatory. Please pay now: choose a time for an office visit in your account.',
    staffTitle: (n) => `${n}: Code 95 application opened automatically`,
    staffBody: (c) => `Visa approved for ${c}: the Code 95 application and the arrival plan were opened automatically. Record the payment, then enter the appointment in Lithuania.`,
  },
  ru: {
    arrivalTitle: 'Спланируйте приезд',
    arrivalBody: 'Ваша виза одобрена. Следующий обязательный шаг: заполните план приезда — дата приезда, рейс, первый адрес (жильё) в Германии и встреча. Откройте «План приезда» в кабинете.',
    code95Title: 'Ваша заявка на Код 95 открыта',
    code95Body: 'Как профессиональному водителю вам автоматически открыта заявка на Код 95; она обязательна. Теперь оплатите: выберите в кабинете время визита в офис.',
    staffTitle: (n) => `${n}: заявка на Код 95 открыта автоматически`,
    staffBody: (c) => `Виза для ${c} одобрена: заявка на Код 95 и план приезда открыты автоматически. Зафиксируйте оплату, затем укажите встречу в Литве.`,
  },
};

/** Creates the arrival plan (DRAFT) when missing. True = created now. */
const ensureArrivalPlan = async (caseId: string, clientId: string) => (await prisma.arrivalPlan.createMany({ data: [{ caseId, clientId }], skipDuplicates: true })).count > 0;

export const onVisaApproved = async (caseId: string): Promise<{ arrivalCreated: boolean; code95Opened: boolean } | null> => {
  try {
    if (isImpersonating()) return null;
    const c = await prisma.case.findUnique({
      where: { id: caseId },
      select: {
        id: true,
        number: true,
        status: true,
        clientId: true,
        profession: true,
        parentCaseId: true,
        code95SkippedAt: true,
        code95Application: { select: { id: true } },
        visaCategory: { select: { slug: true } },
        client: { select: { firstName: true, lastName: true, locale: true } },
      },
    });
    if (!c || c.status !== 'APPROVED') return null;
    const t = TEXT[c.client.locale] ?? TEXT.az;
    const arrivalCreated = await ensureArrivalPlan(c.id, c.clientId);
    if (arrivalCreated) {
      await notifyUser(c.clientId, { type: 'ARRIVAL_PLAN_REQUIRED', title: t.arrivalTitle, body: t.arrivalBody, link: '/account/arrival', caseId: c.id, forceEmail: true }).catch(() => undefined);
    }
    let code95Opened = false;
    // Family-member cases are not drivers' own applications; staff-skipped or existing applications are left alone.
    if (!c.parentCaseId && !c.code95SkippedAt && !c.code95Application && isTruckCase({ categorySlug: c.visaCategory?.slug, profession: c.profession })) {
      const now = new Date();
      const reset = { status: 'REQUESTED' as const, requestedAt: now, requestedById: null };
      // The unique caseId makes a parallel second call a no-op (P2002 → nothing more is sent).
      code95Opened = await prisma.code95Application
        .create({ data: { caseId: c.id, ...reset } })
        .then(() => true)
        .catch((err: { code?: string }) => {
          if (err.code === 'P2002') return false;
          throw err;
        });
      if (code95Opened) {
        await prisma.caseEvent.create({ data: { caseId: c.id, type: 'CODE95', note: 'Cod 95: viza təsdiqləndi — müraciət avtomatik açıldı (məcburi)', actorId: null, visibleToClient: false } }).catch(() => undefined);
        await notifyUser(c.clientId, { type: 'CODE95_AUTO_OPENED', title: t.code95Title, body: t.code95Body, link: `/account/cases/${c.id}#code95`, caseId: c.id, forceEmail: true }).catch(() => undefined);
        await notifyStaff(TEXT.az.staffTitle(c.number), TEXT.az.staffBody(`${c.client.firstName} ${c.client.lastName}`.trim()), { caseId: c.id, link: `/admin/cases/${c.id}#case-code95`, type: 'CODE95_AUTO_OPENED' }).catch(() => undefined);
      }
    }
    return { arrivalCreated, code95Opened };
  } catch (err) {
    console.error('[afterVisa] approval follow-up failed', caseId, err);
    return null;
  }
};
