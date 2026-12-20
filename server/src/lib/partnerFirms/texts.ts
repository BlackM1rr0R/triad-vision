import type { Locale } from '@prisma/client';

/**
 * Notification texts of the partner-firm portal (lib/partnerFirms). The candidate never sees the firm's name (the
 * employer is shown to the client only after the main contract is sent): "a German partner company".
 */

type Msg = { title: string; body: string };
type L<T> = Record<Locale, T>;

export const interviewTexts: L<{
  proposed: (c: { count: number }) => Msg;
  booked: (c: { when: string }) => Msg;
  cancelled: (c: { reason: string }) => Msg;
  cta: string;
  icsSummary: string;
  icsDescription: (c: { mode: string; where: string }) => string;
  modes: { VIDEO: string; IN_PERSON: string };
}> = {
  az: {
    proposed: ({ count }) => ({ title: 'Müsahibə üçün vaxt seçin', body: `Alman tərəfdaş şirkət sizinlə müsahibə keçirmək istəyir və ${count} vaxt təklif edib. Kabinetinizdə Sizə uyğun vaxtı seçin.` }),
    booked: ({ when }) => ({ title: 'Müsahibə vaxtı təsdiqləndi', body: `Müsahibə: ${when} (Almaniya vaxtı). Təqvim faylı e-poçtunuza göndərilib.` }),
    cancelled: ({ reason }) => ({ title: 'Müsahibə ləğv edildi', body: reason ? `Müsahibə ləğv edildi. Səbəb: ${reason}` : 'Müsahibə ləğv edildi. Meneceriniz Sizinlə əlaqə saxlayacaq.' }),
    cta: 'Müsahibələrim',
    icsSummary: 'Müsahibə — Triad Vision',
    icsDescription: ({ mode, where }) => `${mode}${where ? `: ${where}` : ''}`,
    modes: { VIDEO: 'Video müsahibə', IN_PERSON: 'Əyani müsahibə' },
  },
  de: {
    proposed: ({ count }) => ({ title: 'Wählen Sie einen Interviewtermin', body: `Ein deutsches Partnerunternehmen möchte ein Interview mit Ihnen führen und hat ${count} Termine vorgeschlagen. Wählen Sie in Ihrem Konto einen passenden Termin.` }),
    booked: ({ when }) => ({ title: 'Interviewtermin bestätigt', body: `Interview: ${when} (deutsche Zeit). Die Kalenderdatei wurde an Ihre E-Mail gesendet.` }),
    cancelled: ({ reason }) => ({ title: 'Interview abgesagt', body: reason ? `Das Interview wurde abgesagt. Grund: ${reason}` : 'Das Interview wurde abgesagt. Ihr Ansprechpartner meldet sich bei Ihnen.' }),
    cta: 'Meine Interviews',
    icsSummary: 'Interview — Triad Vision',
    icsDescription: ({ mode, where }) => `${mode}${where ? `: ${where}` : ''}`,
    modes: { VIDEO: 'Video-Interview', IN_PERSON: 'Interview vor Ort' },
  },
  en: {
    proposed: ({ count }) => ({ title: 'Choose a time for your interview', body: `A German partner company would like to interview you and has proposed ${count} times. Choose the one that suits you in your account.` }),
    booked: ({ when }) => ({ title: 'Interview time confirmed', body: `Interview: ${when} (German time). The calendar file was sent to your e-mail.` }),
    cancelled: ({ reason }) => ({ title: 'Interview cancelled', body: reason ? `The interview was cancelled. Reason: ${reason}` : 'The interview was cancelled. Your manager will contact you.' }),
    cta: 'My interviews',
    icsSummary: 'Interview — Triad Vision',
    icsDescription: ({ mode, where }) => `${mode}${where ? `: ${where}` : ''}`,
    modes: { VIDEO: 'Video interview', IN_PERSON: 'In-person interview' },
  },
  ru: {
    proposed: ({ count }) => ({ title: 'Выберите время собеседования', body: `Немецкая компания-партнёр хочет провести с вами собеседование и предложила ${count} вариантов времени. Выберите удобное время в личном кабинете.` }),
    booked: ({ when }) => ({ title: 'Время собеседования подтверждено', body: `Собеседование: ${when} (время Германии). Файл календаря отправлен на вашу почту.` }),
    cancelled: ({ reason }) => ({ title: 'Собеседование отменено', body: reason ? `Собеседование отменено. Причина: ${reason}` : 'Собеседование отменено. Ваш менеджер свяжется с вами.' }),
    cta: 'Мои собеседования',
    icsSummary: 'Собеседование — Triad Vision',
    icsDescription: ({ mode, where }) => `${mode}${where ? `: ${where}` : ''}`,
    modes: { VIDEO: 'Видеособеседование', IN_PERSON: 'Очное собеседование' },
  },
};

/** To the firm's portal logins (their language). */
export const firmTexts: L<{ booked: (c: { name: string; when: string }) => Msg; proposed: (c: { name: string }) => Msg; cta: string }> = {
  az: {
    booked: ({ name, when }) => ({ title: `Müsahibə vaxtı seçildi: ${name}`, body: `Namizəd vaxtı seçdi: ${when} (Almaniya vaxtı).` }),
    proposed: ({ name }) => ({ title: `Yeni namizəd: ${name}`, body: 'Triad Vision Sizə yeni namizəd təqdim etdi. Profilinə portalda baxın.' }),
    cta: 'Namizədlər',
  },
  de: {
    booked: ({ name, when }) => ({ title: `Interviewtermin gewählt: ${name}`, body: `Der Kandidat hat einen Termin gewählt: ${when} (deutsche Zeit).` }),
    proposed: ({ name }) => ({ title: `Neuer Kandidat: ${name}`, body: 'Triad Vision hat Ihnen einen neuen Kandidaten vorgeschlagen. Das Profil finden Sie im Portal.' }),
    cta: 'Kandidaten',
  },
  en: {
    booked: ({ name, when }) => ({ title: `Interview time chosen: ${name}`, body: `The candidate chose a time: ${when} (German time).` }),
    proposed: ({ name }) => ({ title: `New candidate: ${name}`, body: 'Triad Vision proposed a new candidate to you. See the profile in the portal.' }),
    cta: 'Candidates',
  },
  ru: {
    booked: ({ name, when }) => ({ title: `Время собеседования выбрано: ${name}`, body: `Кандидат выбрал время: ${when} (время Германии).` }),
    proposed: ({ name }) => ({ title: `Новый кандидат: ${name}`, body: 'Triad Vision предложил вам нового кандидата. Профиль — в портале.' }),
    cta: 'Кандидаты',
  },
};

/** Staff notices (Azerbaijani, like the other staff notifications). */
export const staffTexts = {
  decision: (firm: string, decision: string, number: string) => ({ title: `Partnyor şirkət qərarı: ${firm}`, body: `Müraciət ${number}: ${decision}` }),
  interviewProposed: (firm: string, number: string) => ({ title: `Müsahibə vaxtları təklif edildi: ${firm}`, body: `Müraciət ${number}: namizəd kabinetində vaxt seçəcək.` }),
  interviewBooked: (firm: string, number: string, when: string) => ({ title: `Müsahibə vaxtı seçildi: ${firm}`, body: `Müraciət ${number}: ${when} (Almaniya vaxtı).` }),
  decisionLabel: { SHORTLISTED: 'qısa siyahıya alındı', ACCEPTED: 'qəbul edildi', REJECTED: 'rədd edildi', WITHDRAWN: 'təklif geri alındı' } as Record<string, string>,
};

const INTL: Record<Locale, string> = { az: 'az-Latn-AZ', de: 'de-DE', en: 'en-GB', ru: 'ru-RU' };
/** "Di., 12. Jan. 2027, 10:30" in German time. */
export const berlinWhen = (d: Date, locale: Locale) =>
  new Intl.DateTimeFormat(INTL[locale] ?? INTL.az, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' }).format(d);
