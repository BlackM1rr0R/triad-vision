import type { Locale } from '@prisma/client';

/** Client notifications of the Cod 95 application (lib/code95/service.ts). The appointment is a "görüş" (az terminology). */
export type Code95Note = 'requested' | 'paid' | 'scheduled' | 'rescheduled' | 'unscheduled' | 'completed' | 'cancelled' | 'visitConfirmed' | 'visitOther' | 'truckDocsOk';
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
    visitConfirmed: (c) => ({ title: `Görüşünüz təsdiqləndi: ${c.when}`, body: `Cod 95 ödənişi üçün ofis görüşünüz təsdiqləndi: ${c.when}${c.place ? ` · ${c.place}` : ''}. Sizi gözləyirik.` }),
    visitOther: (c) => ({ title: 'Ofis görüşü üçün başqa vaxt seçin', body: `${c.when} vaxtı bizə uyğun gəlmir. Zəhmət olmasa Cod 95 kartında başqa gün və vaxt seçin.${c.reason ? `\n\n${c.reason}` : ''}` }),
    truckDocsOk: () => ({ title: 'ADR / Taxo kartı: qəbul edildi', body: 'ADR və Taxo kartı sənədləriniz yoxlanıldı. İndi gəlişinizi planlaşdıra bilərsiniz.' }),
  },
  de: {
    requested: () => ({ title: 'Ihr Code-95-Antrag ist eingegangen', body: 'Ihr Antrag auf Code 95 ist eingegangen. Bitte zahlen Sie jetzt: Wählen Sie im Kundenbereich einen Termin im Büro.' }),
    paid: () => ({ title: 'Ihre Code-95-Zahlung ist eingegangen', body: 'Ihre Zahlung für Code 95 ist eingegangen. Den Termin in Litauen teilen wir Ihnen in Kürze mit.' }),
    scheduled: (c) => ({ title: 'Code 95: Ihr Termin in Litauen', body: `Ihr Termin für Code 95 in Litauen steht fest.\n\nZeit: ${c.when}\nOrt: ${c.place}` }),
    rescheduled: (c) => ({ title: 'Code 95: Termin geändert', body: `Ihr Code-95-Termin in Litauen wurde geändert.\n\nNeue Zeit: ${c.when}\nOrt: ${c.place}` }),
    unscheduled: (c) => ({ title: 'Code 95: Termin abgesagt', body: `Ihr Code-95-Termin in Litauen wurde abgesagt. Den neuen Termin teilen wir Ihnen mit.${r('Grund', c.reason)}` }),
    completed: () => ({ title: 'Code 95 erhalten', body: 'Herzlichen Glückwunsch! Code 95 (Schlüsselzahl 95) liegt vor. Das Zertifikat finden Sie in Ihrem Kundenbereich bei den Dokumenten.' }),
    cancelled: (c) => ({ title: 'Code-95-Antrag storniert', body: `Ihr Code-95-Antrag wurde storniert.${r('Grund', c.reason)}\n\nBei Fragen wenden Sie sich an Ihren Betreuer.` }),
    visitConfirmed: (c) => ({ title: `Ihr Termin ist bestätigt: ${c.when}`, body: `Ihr Bürotermin für die Code-95-Zahlung ist bestätigt: ${c.when}${c.place ? ` · ${c.place}` : ''}. Wir erwarten Sie.` }),
    visitOther: (c) => ({ title: 'Bitte wählen Sie einen anderen Bürotermin', body: `Der Termin ${c.when} passt uns leider nicht. Bitte wählen Sie in der Code-95-Karte einen anderen Tag und eine andere Uhrzeit.${c.reason ? `\n\n${c.reason}` : ''}` }),
    truckDocsOk: () => ({ title: 'ADR / Fahrerkarte: in Ordnung', body: 'Ihre Unterlagen zu ADR und Fahrerkarte wurden geprüft. Sie können jetzt Ihre Anreise planen.' }),
  },
  en: {
    requested: () => ({ title: 'Your Code 95 request was received', body: 'Your Code 95 request was received. Please pay now: choose a time for an office visit in your account.' }),
    paid: () => ({ title: 'Your Code 95 payment was received', body: 'Your Code 95 payment was received. We will tell you the appointment in Lithuania soon.' }),
    scheduled: (c) => ({ title: 'Code 95: your appointment in Lithuania', body: `Your Code 95 appointment in Lithuania is set.\n\nTime: ${c.when}\nPlace: ${c.place}` }),
    rescheduled: (c) => ({ title: 'Code 95: appointment changed', body: `Your Code 95 appointment in Lithuania was changed.\n\nNew time: ${c.when}\nPlace: ${c.place}` }),
    unscheduled: (c) => ({ title: 'Code 95: appointment cancelled', body: `Your Code 95 appointment in Lithuania was cancelled. We will tell you the new time.${r('Reason', c.reason)}` }),
    completed: () => ({ title: 'Code 95 obtained', body: 'Congratulations! Code 95 (key number 95) is done. The certificate is in your account under documents.' }),
    cancelled: (c) => ({ title: 'Code 95 request cancelled', body: `Your Code 95 request was cancelled.${r('Reason', c.reason)}\n\nIf you have questions, contact your manager.` }),
    visitConfirmed: (c) => ({ title: `Your visit is confirmed: ${c.when}`, body: `Your office visit for the Code 95 payment is confirmed: ${c.when}${c.place ? ` · ${c.place}` : ''}. We look forward to seeing you.` }),
    visitOther: (c) => ({ title: 'Please pick another time for the office visit', body: `${c.when} does not suit us. Please pick another day and time in the Code 95 card.${c.reason ? `\n\n${c.reason}` : ''}` }),
    truckDocsOk: () => ({ title: 'ADR / driver card: OK', body: 'Your ADR and driver card documents were checked. You can now plan your arrival.' }),
  },
  ru: {
    requested: () => ({ title: 'Ваша заявка на Код 95 принята', body: 'Ваша заявка на Код 95 принята. Теперь оплатите: выберите в кабинете время визита в офис.' }),
    paid: () => ({ title: 'Оплата Код 95 получена', body: 'Ваша оплата за Код 95 получена. Скоро сообщим время встречи в Литве.' }),
    scheduled: (c) => ({ title: 'Код 95: ваша встреча в Литве', body: `Назначена встреча для Код 95 в Литве.\n\nВремя: ${c.when}\nМесто: ${c.place}` }),
    rescheduled: (c) => ({ title: 'Код 95: время встречи изменено', body: `Время вашей встречи для Код 95 в Литве изменено.\n\nНовое время: ${c.when}\nМесто: ${c.place}` }),
    unscheduled: (c) => ({ title: 'Код 95: встреча отменена', body: `Ваша встреча для Код 95 в Литве отменена. Мы сообщим новое время.${r('Причина', c.reason)}` }),
    completed: () => ({ title: 'Код 95 получен', body: 'Поздравляем! Код 95 (Schlüsselzahl 95) получен. Сертификат — в вашем кабинете в разделе документов.' }),
    cancelled: (c) => ({ title: 'Заявка на Код 95 отменена', body: `Ваша заявка на Код 95 отменена.${r('Причина', c.reason)}\n\nЕсли есть вопросы, свяжитесь с вашим менеджером.` }),
    visitConfirmed: (c) => ({ title: `Ваш визит подтверждён: ${c.when}`, body: `Ваш визит в офис для оплаты Код 95 подтверждён: ${c.when}${c.place ? ` · ${c.place}` : ''}. Ждём вас.` }),
    visitOther: (c) => ({ title: 'Выберите другое время визита в офис', body: `Время ${c.when} нам не подходит. Пожалуйста, выберите другой день и время в карточке Код 95.${c.reason ? `\n\n${c.reason}` : ''}` }),
    truckDocsOk: () => ({ title: 'ADR / карта водителя: в порядке', body: 'Ваши документы ADR и карта водителя проверены. Теперь вы можете спланировать приезд.' }),
  },
};

/** Staff notice (az, like the other staff texts). */
export const CODE95_STAFF = {
  requested: (number: string, name: string) => ({ title: `Cod 95 müraciəti: ${number}`, body: `${name} Cod 95 üçün müraciət etdi. Ödənişi qeyd edin, sonra Litvada görüş vaxtını yazın.` }),
};

export const CODE95_CERT_TITLE = 'Cod 95 sertifikatı';
export const CODE95_APPOINTMENT_DOC_TITLE = 'Cod 95 görüşü — təsdiq';
