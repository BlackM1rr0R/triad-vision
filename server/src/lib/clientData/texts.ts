import type { Locale } from '@prisma/client';

/** Notification texts of the client-data features (client in their language; staff in German as elsewhere). */

type T = (title: string) => { title: string; body: string };

export const FORM_SENT: Record<Locale, T> = {
  az: (f) => ({ title: 'Yeni anket', body: `Zəhmət olmasa kabinetinizdə "${f}" anketini doldurun. Qaralama kimi saxlayıb sonra davam edə bilərsiniz.` }),
  de: (f) => ({ title: 'Neuer Fragebogen', body: `Bitte füllen Sie in Ihrem Kundenbereich den Fragebogen „${f}“ aus. Sie können ihn als Entwurf speichern und später fortsetzen.` }),
  en: (f) => ({ title: 'New questionnaire', body: `Please fill in the questionnaire "${f}" in your account. You can save a draft and continue later.` }),
  ru: (f) => ({ title: 'Новая анкета', body: `Пожалуйста, заполните анкету «${f}» в личном кабинете. Можно сохранить черновик и продолжить позже.` }),
};

export const FORM_REMINDER: Record<Locale, T> = {
  az: (f) => ({ title: 'Xatırlatma: anket', body: `"${f}" anketi hələ göndərilməyib. Zəhmət olmasa doldurub göndərin.` }),
  de: (f) => ({ title: 'Erinnerung: Fragebogen', body: `Der Fragebogen „${f}“ wurde noch nicht abgeschickt. Bitte füllen Sie ihn aus und senden Sie ihn ab.` }),
  en: (f) => ({ title: 'Reminder: questionnaire', body: `The questionnaire "${f}" has not been submitted yet. Please fill it in and submit it.` }),
  ru: (f) => ({ title: 'Напоминание: анкета', body: `Анкета «${f}» ещё не отправлена. Пожалуйста, заполните и отправьте её.` }),
};

export const FORM_REOPENED: Record<Locale, T> = {
  az: (f) => ({ title: 'Anketdə düzəliş lazımdır', body: `Zəhmət olmasa "${f}" anketini yoxlayıb yenidən göndərin.` }),
  de: (f) => ({ title: 'Fragebogen bitte ergänzen', body: `Bitte prüfen Sie den Fragebogen „${f}“ und senden Sie ihn erneut ab.` }),
  en: (f) => ({ title: 'Questionnaire needs changes', body: `Please check the questionnaire "${f}" and submit it again.` }),
  ru: (f) => ({ title: 'Анкету нужно дополнить', body: `Пожалуйста, проверьте анкету «${f}» и отправьте её снова.` }),
};

export const STAFF_FORM_SUBMITTED = (form: string, number: string) => ({ title: 'Fragebogen ausgefüllt', body: `${number}: Der Kunde hat „${form}“ abgeschickt — Antworten prüfen und ins Profil übernehmen.` });
