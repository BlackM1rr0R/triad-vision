import type { Locale } from '@prisma/client';

/** Notification texts (notifyUser takes ready texts in the user's language). Never contains contact details. */
interface T {
  newRequest: { title: string; body: (who: string) => string };
  accepted: { title: string; body: (who: string) => string };
  declined: { title: string; body: (who: string) => string };
  deactivated: { title: string; body: (reason: string) => string };
}

const az: T = {
  newRequest: { title: 'Yeni mentor sorğusu', body: (w) => `${w} sizdən kömək istəyir. Kabinetdə sorğuya baxın və cavab verin.` },
  accepted: { title: 'Mentor sorğunuz qəbul edildi', body: (w) => `${w} sorğunuzu qəbul etdi. Əlaqə məlumatı mentor səhifəsində göstərilir.` },
  declined: { title: 'Mentor sorğunuza cavab gəldi', body: (w) => `${w} bu dəfə kömək edə bilmir. Başqa mentora yaza bilərsiniz.` },
  deactivated: { title: 'Mentor profiliniz söndürüldü', body: (r) => `Profiliniz əməkdaşımız tərəfindən söndürüldü. Səbəb: ${r}` },
};
const de: T = {
  newRequest: { title: 'Neue Mentoring-Anfrage', body: (w) => `${w} bittet Sie um Hilfe. Sehen Sie sich die Anfrage im Kundenbereich an und antworten Sie.` },
  accepted: { title: 'Ihre Mentoring-Anfrage wurde angenommen', body: (w) => `${w} hat Ihre Anfrage angenommen. Die Kontaktdaten stehen auf der Mentoren-Seite.` },
  declined: { title: 'Antwort auf Ihre Mentoring-Anfrage', body: (w) => `${w} kann diesmal nicht helfen. Sie können einen anderen Mentor anschreiben.` },
  deactivated: { title: 'Ihr Mentorenprofil wurde deaktiviert', body: (r) => `Ihr Profil wurde von unserem Team deaktiviert. Grund: ${r}` },
};
const en: T = {
  newRequest: { title: 'New mentor request', body: (w) => `${w} asks you for help. Open the request in your account and answer it.` },
  accepted: { title: 'Your mentor request was accepted', body: (w) => `${w} accepted your request. The contact details are on the mentors page.` },
  declined: { title: 'Answer to your mentor request', body: (w) => `${w} cannot help this time. You can write to another mentor.` },
  deactivated: { title: 'Your mentor profile was switched off', body: (r) => `Our team switched your profile off. Reason: ${r}` },
};
const ru: T = {
  newRequest: { title: 'Новый запрос к наставнику', body: (w) => `${w} просит вас о помощи. Откройте запрос в кабинете и ответьте.` },
  accepted: { title: 'Ваш запрос принят', body: (w) => `${w} принял(а) ваш запрос. Контакты — на странице наставников.` },
  declined: { title: 'Ответ на ваш запрос', body: (w) => `${w} в этот раз не может помочь. Можно написать другому наставнику.` },
  deactivated: { title: 'Ваш профиль наставника отключён', body: (r) => `Наша команда отключила ваш профиль. Причина: ${r}` },
};

export const mentorTexts: Record<Locale, T> = { az, de, en, ru };
