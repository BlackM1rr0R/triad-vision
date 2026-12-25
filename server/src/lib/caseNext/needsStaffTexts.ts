import type { Locale } from '@prisma/client';
import type { RuleCode } from './nextStep.js';

/** Short "what you have to do" labels of the staff steps (notification, e-mail digest). One catalogue per staff language. */
type L4 = Record<Locale, string>;
const l = (az: string, de: string, en: string, ru: string): L4 => ({ az, de, en, ru });

export const STAFF_ACTION_LABEL: Partial<Record<RuleCode, L4>> = {
  PASSPORT_EXPIRED: l('Pasportun müddəti bitib — yenisini istəyin', 'Reisepass abgelaufen — neuen anfordern', 'Passport expired — ask for a new one', 'Паспорт просрочен — запросите новый'),
  PASSPORT_BEFORE_ENTRY: l('Pasport girişdən əvvəl bitir', 'Reisepass läuft vor der Einreise ab', 'Passport expires before entry', 'Паспорт истекает до въезда'),
  APPOINTMENT_PASSED: l('Səfirlik görüşü keçib — təqdimatı təsdiqləyin', 'Botschaftstermin vorbei — Einreichung bestätigen', 'Embassy appointment passed — confirm lodging', 'Приём в посольстве прошёл — подтвердите подачу'),
  DOCS_TO_REVIEW: l('Yoxlanılacaq sənədlər var', 'Dokumente zu prüfen', 'Documents to review', 'Документы на проверку'),
  APPOINTMENT_PACKAGE: l('Səfirlik paketini hazırlayın', 'Botschaftspaket vorbereiten', 'Prepare the embassy package', 'Подготовьте пакет для посольства'),
  APPOINTMENT_REMIND: l('Görüşü müştəriyə xatırladın', 'Kunden an den Termin erinnern', 'Remind the client of the appointment', 'Напомните клиенту о приёме'),
  UNANSWERED_MESSAGE: l('Müştərinin mesajı cavabsızdır', 'Nachricht des Kunden unbeantwortet', 'Client message unanswered', 'Сообщение клиента без ответа'),
  CONFIRM_CONTRACT: l('Müqaviləni təsdiqləyin', 'Vertrag bestätigen', 'Confirm the contract', 'Подтвердите договор'),
  SEND_CONTRACT: l('Müqaviləni göndərin', 'Vertrag senden', 'Send the contract', 'Отправьте договор'),
  RETURN_FOR_CHANGES: l('Düzəliş üçün qaytarın', 'Zur Korrektur zurückgeben', 'Return for changes', 'Верните на доработку'),
  BOOK_APPOINTMENT: l('Səfirlik görüşünü qeyd edin', 'Botschaftstermin eintragen', 'Record the embassy appointment', 'Внесите дату приёма в посольстве'),
  CLIENT_IDLE: l('Müştəri cavab vermir — zəng edin', 'Kunde antwortet nicht — anrufen', 'Client not responding — call', 'Клиент не отвечает — позвоните'),
  OVERDUE_TASKS: l('Gecikmiş tapşırıqlar var', 'Überfällige Aufgaben', 'Overdue tasks', 'Просроченные задачи'),
  TRIAD_SIGN_CONTRACT: l('Müqaviləni Triad Vision adından imzalayın', 'Vertrag für Triad Vision unterschreiben', 'Sign the contract for Triad Vision', 'Подпишите договор от имени Triad Vision'),
  TRIAD_SIGN_AFTER_CLIENT: l('Müştəri imzaladı — Triad Vision imzalamalıdır', 'Kunde hat unterschrieben — Triad Vision muss gegenzeichnen', 'Client signed — Triad Vision has to sign', 'Клиент подписал — подпишите от Triad Vision'),
  RESEND_CONTRACT: l('Müqaviləni yenidən göndərin', 'Vertrag erneut senden', 'Resend the contract', 'Отправьте договор повторно'),
  SEND_WORK_CONTRACT: l('Əmək müqaviləsini göndərin', 'Arbeitsvertrag senden', 'Send the employment contract', 'Отправьте трудовой договор'),
  RESEND_WORK_CONTRACT: l('Əmək müqaviləsini yenidən göndərin', 'Arbeitsvertrag erneut senden', 'Resend the employment contract', 'Отправьте трудовой договор повторно'),
  APPROVE_WORK_CONTRACT: l('İmzalanmış müqaviləni təsdiqləyin', 'Unterschriebenen Vertrag freigeben', 'Approve the signed contract', 'Утвердите подписанный договор'),
  MISSING_DOCS: l('Çatışmayan sənədləri istəyin', 'Fehlende Dokumente anfordern', 'Request the missing documents', 'Запросите недостающие документы'),
  DECISION_OVERDUE: l('Səfirlik qərarı gecikir — vəziyyəti yoxlayın', 'Entscheidung überfällig — Stand prüfen', 'Decision overdue — check the status', 'Решение задерживается — проверьте статус'),
  CHECKLIST_GAP: l('Siyahıda çatışmayan sənəd var', 'Lücke in der Dokumentenliste', 'Gap in the document list', 'Не хватает документа из списка'),
  TRANSLATION_MISSING: l('Tərcümə çatışmır', 'Übersetzung fehlt', 'Translation missing', 'Не хватает перевода'),
  STATUS_OVERDUE: l('Müraciət çox gözləyir — irəlilədin', 'Akte steht zu lange — voranbringen', 'Case stuck too long — move it forward', 'Заявка стоит слишком долго — продвиньте'),
  SEND_MAIN_CONTRACT: l('Əsas müqaviləni göndərin (Fertig)', 'Hauptvertrag senden (Fertig)', 'Send the main contract (Fertig)', 'Отправьте основной договор (Fertig)'),
  UNLOCK_EMBASSY_DOCS: l('Ödənişi qeyd edin, səfirlik sənədlərini açın', 'Zahlung erfassen, Botschaftsunterlagen freischalten', 'Record the payment, open the embassy documents', 'Отметьте оплату, откройте документы для посольства'),
  CONFIRM_PAYMENT_VISIT: l('Ofis ziyarətini təsdiqləyin', 'Büro-Besuch bestätigen', 'Confirm the office visit', 'Подтвердите визит в офис'),
  VISA_APPROVED: l('Viza təsdiqləndi — gəlişi və Cod 95-i planlaşdırın', 'Visum erteilt — Anreise und Code 95 planen', 'Visa granted — plan the arrival and Code 95', 'Виза выдана — спланируйте приезд и Code 95'),
};

export const staffActionLabel = (code: RuleCode, locale: Locale): string => (STAFF_ACTION_LABEL[code] ?? l('Növbəti addım sizdədir', 'Nächster Schritt liegt bei Ihnen', 'The next step is yours', 'Следующий шаг за вами'))[locale];

/** Codes that announce a NEW state: they notify once per case, code and status. The recurring ones stay in the digest only. */
export const NOTIFY_CODES: ReadonlySet<RuleCode> = new Set<RuleCode>([
  'DOCS_TO_REVIEW',
  'TRIAD_SIGN_CONTRACT',
  'TRIAD_SIGN_AFTER_CLIENT',
  'APPROVE_WORK_CONTRACT',
  'SEND_WORK_CONTRACT',
  'SEND_CONTRACT',
  'SEND_MAIN_CONTRACT',
  'UNLOCK_EMBASSY_DOCS',
  'CONFIRM_PAYMENT_VISIT',
  'BOOK_APPOINTMENT',
  'APPOINTMENT_PACKAGE',
  'APPOINTMENT_PASSED',
  'VISA_APPROVED',
]);

export const NEEDS_TEXTS: Record<Locale, { title: string; body: (number: string, client: string, action: string) => string }> = {
  az: { title: 'Müraciət sizi gözləyir', body: (n, c, a) => `${n} · ${c}: ${a}` },
  de: { title: 'Ein Antrag wartet auf Sie', body: (n, c, a) => `${n} · ${c}: ${a}` },
  en: { title: 'A case is waiting for you', body: (n, c, a) => `${n} · ${c}: ${a}` },
  ru: { title: 'Заявка ждёт вашего действия', body: (n, c, a) => `${n} · ${c}: ${a}` },
};
