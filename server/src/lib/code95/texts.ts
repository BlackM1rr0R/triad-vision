import type { Locale } from '@prisma/client';

/** Client notifications of the Cod 95 application (lib/code95/service.ts). The appointment is a "görüş" (az terminology). */
export type Code95Note = 'requested' | 'paid' | 'scheduled' | 'rescheduled' | 'unscheduled' | 'completed' | 'cancelled';
type Ctx = { when?: string; place?: string; reason?: string | null };
type Msg = { title: string; body: string };

const r = (label: string, v?: string | null) => (v ? `\n\n${label}: ${v}` : '');

export const CODE95_NOTES: Record<Locale, Record<Code95Note, (c: Ctx) => Msg>> = {
  az: {
    requested: () => ({ title: 'Cod 95 müraciətiniz qəbul edildi', body: 'Cod 95 müraciətiniz qəbul edildi. İndi ödənişi edin: ofisə gəlmək üçün kabinetdən vaxt seçin.' }),
    paid: () => ({ title: 'Cod 95 ödənişiniz qəbul edildi', body: 'Cod 95 ödənişiniz qəbul edildi. Litvadakı görüş vaxtını tezliklə sizə bildirəcəyik.' }),
    scheduled: (c) => ({ title: 'Cod 95: Litvada görüş vaxtınız', body: `Cod 95 üçün Litvada görüş vaxtınız təyin edildi.\n\nVaxt: ${c.when}\nYer: ${c.place}` }),
    rescheduled: (c) => ({ title: 'Cod 95: görüş vaxtı dəyişdi', body: `Litvadakı Cod 95 görüşünüzün vaxtı dəyişdi.\n\nYeni vaxt: ${c.when}\nYer: ${c.place}` }),
    unscheduled: (c) => ({ title: 'Cod 95: görüş ləğv edildi', body: `Litvadakı Cod 95 görüşünüz ləğv edildi. Yeni vaxtı sizə bildirəcəyik.${r('Səbəb', c.reason)}` }),
    completed: () => ({ title: 'Cod 95 alındı', body: 'Təbrik edirik! Cod 95 (Schlüsselzahl 95) alındı. Sertifikat kabinetinizdə sənədlərin arasındadır.' }),
    cancelled: (c) => ({ title: 'Cod 95 müraciəti ləğv edildi', body: `Cod 95 müraciətiniz ləğv edildi.${r('Səbəb', c.reason)}\n\nSualınız varsa, meneceriniz ilə əlaqə saxlayın.` }),
  },
  de: {
    requested: () => ({ title: 'Ihr Code-95-Antrag ist eingegangen', body: 'Ihr Antrag auf Code 95 ist eingegangen. Bitte zahlen Sie jetzt: Wählen Sie im Kundenbereich einen Termin im Büro.' }),
    paid: () => ({ title: 'Ihre Code-95-Zahlung ist eingegangen', body: 'Ihre Zahlung für Code 95 ist eingegangen. Den Termin in Litauen teilen wir Ihnen in Kürze mit.' }),
    scheduled: (c) => ({ title: 'Code 95: Ihr Termin in Litauen', body: `Ihr Termin für Code 95 in Litauen steht fest.\n\nZeit: ${c.when}\nOrt: ${c.place}` }),
    rescheduled: (c) => ({ title: 'Code 95: Termin geändert', body: `Ihr Code-95-Termin in Litauen wurde geändert.\n\nNeue Zeit: ${c.when}\nOrt: ${c.place}` }),
    unscheduled: (c) => ({ title: 'Code 95: Termin abgesagt', body: `Ihr Code-95-Termin in Litauen wurde abgesagt. Den neuen Termin teilen wir Ihnen mit.${r('Grund', c.reason)}` }),
    completed: () => ({ title: 'Code 95 erhalten', body: 'Herzlichen Glückwunsch! Code 95 (Schlüsselzahl 95) liegt vor. Das Zertifikat finden Sie in Ihrem Kundenbereich bei den Dokumenten.' }),
    cancelled: (c) => ({ title: 'Code-95-Antrag storniert', body: `Ihr Code-95-Antrag wurde storniert.${r('Grund', c.reason)}\n\nBei Fragen wenden Sie sich an Ihren Betreuer.` }),
  },
  en: {
    requested: () => ({ title: 'Your Code 95 request was received', body: 'Your Code 95 request was received. Please pay now: choose a time for an office visit in your account.' }),
    paid: () => ({ title: 'Your Code 95 payment was received', body: 'Your Code 95 payment was received. We will tell you the appointment in Lithuania soon.' }),
    scheduled: (c) => ({ title: 'Code 95: your appointment in Lithuania', body: `Your Code 95 appointment in Lithuania is set.\n\nTime: ${c.when}\nPlace: ${c.place}` }),
    rescheduled: (c) => ({ title: 'Code 95: appointment changed', body: `Your Code 95 appointment in Lithuania was changed.\n\nNew time: ${c.when}\nPlace: ${c.place}` }),
    unscheduled: (c) => ({ title: 'Code 95: appointment cancelled', body: `Your Code 95 appointment in Lithuania was cancelled. We will tell you the new time.${r('Reason', c.reason)}` }),
    completed: () => ({ title: 'Code 95 obtained', body: 'Congratulations! Code 95 (key number 95) is done. The certificate is in your account under documents.' }),
    cancelled: (c) => ({ title: 'Code 95 request cancelled', body: `Your Code 95 request was cancelled.${r('Reason', c.reason)}\n\nIf you have questions, contact your manager.` }),
  },
  ru: {
    requested: () => ({ title: 'Ваша заявка на Код 95 принята', body: 'Ваша заявка на Код 95 принята. Теперь оплатите: выберите в кабинете время визита в офис.' }),
    paid: () => ({ title: 'Оплата Код 95 получена', body: 'Ваша оплата за Код 95 получена. Скоро сообщим время встречи в Литве.' }),
    scheduled: (c) => ({ title: 'Код 95: ваша встреча в Литве', body: `Назначена встреча для Код 95 в Литве.\n\nВремя: ${c.when}\nМесто: ${c.place}` }),
    rescheduled: (c) => ({ title: 'Код 95: время встречи изменено', body: `Время вашей встречи для Код 95 в Литве изменено.\n\nНовое время: ${c.when}\nМесто: ${c.place}` }),
    unscheduled: (c) => ({ title: 'Код 95: встреча отменена', body: `Ваша встреча для Код 95 в Литве отменена. Мы сообщим новое время.${r('Причина', c.reason)}` }),
    completed: () => ({ title: 'Код 95 получен', body: 'Поздравляем! Код 95 (Schlüsselzahl 95) получен. Сертификат — в вашем кабинете в разделе документов.' }),
    cancelled: (c) => ({ title: 'Заявка на Код 95 отменена', body: `Ваша заявка на Код 95 отменена.${r('Причина', c.reason)}\n\nЕсли есть вопросы, свяжитесь с вашим менеджером.` }),
  },
};

/** Staff notice (az, like the other staff texts). */
export const CODE95_STAFF = {
  requested: (number: string, name: string) => ({ title: `Cod 95 müraciəti: ${number}`, body: `${name} Cod 95 üçün müraciət etdi. Ödənişi qeyd edin, sonra Litvada görüş vaxtını yazın.` }),
};

export const CODE95_CERT_TITLE = 'Cod 95 sertifikatı';
export const CODE95_APPOINTMENT_DOC_TITLE = 'Cod 95 görüşü — təsdiq';
