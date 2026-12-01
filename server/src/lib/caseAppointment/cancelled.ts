import type { Locale } from '@prisma/client';
import { prisma } from '../../db.js';
import { notifyUser } from '../notifications.js';

/**
 * Client message of "Görüşü ləğv et" (lib/caseFlow staffCancelAppointment): only the embassy appointment is cancelled,
 * the application goes on. In the client's language (az / de / en / ru, like the case notification catalogue).
 */
export const APPOINTMENT_CANCELLED_TEXT: Record<Locale, { title: string; body: (p: { number: string; note: string | null }) => string }> = {
  az: {
    title: 'Səfirlik görüşünüz ləğv edildi',
    body: (p) =>
      `Müraciət ${p.number} üzrə qeyd olunan səfirlik görüşünüz ləğv edildi. Müraciətiniz davam edir — yeni görüş vaxtı ilə bağlı sizinlə əlaqə saxlayacağıq.` +
      (p.note ? `\n\nQeyd: ${p.note}` : ''),
  },
  de: {
    title: 'Ihr Botschaftstermin wurde abgesagt',
    body: (p) =>
      `Der eingetragene Botschaftstermin zu Ihrem Antrag ${p.number} wurde abgesagt. Ihr Antrag läuft weiter — wegen eines neuen Termins melden wir uns bei Ihnen.` +
      (p.note ? `\n\nHinweis: ${p.note}` : ''),
  },
  en: {
    title: 'Your embassy appointment was cancelled',
    body: (p) =>
      `The recorded embassy appointment for your application ${p.number} was cancelled. Your application continues — we will contact you about a new appointment.` +
      (p.note ? `\n\nNote: ${p.note}` : ''),
  },
  ru: {
    title: 'Ваш приём в посольстве отменён',
    body: (p) =>
      `Записанный приём в посольстве по вашей заявке ${p.number} отменён. Ваша заявка продолжается — мы свяжемся с вами по поводу новой даты.` +
      (p.note ? `\n\nПримечание: ${p.note}` : ''),
  },
};

export const notifyAppointmentCancelled = async (caseId: string, note: string | null) => {
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { id: true, number: true, clientId: true, client: { select: { locale: true } } } });
  if (!c) return;
  const t = APPOINTMENT_CANCELLED_TEXT[c.client.locale] ?? APPOINTMENT_CANCELLED_TEXT.az;
  await notifyUser(c.clientId, { type: 'APPOINTMENT_CANCELLED', title: t.title, body: t.body({ number: c.number, note }), link: `/account/cases/${c.id}`, caseId: c.id });
};
