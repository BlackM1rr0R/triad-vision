import type { CaseStatus, Locale } from '@prisma/client';

/** Bot texts per user language (the same four languages as the server catalogues). */
interface Texts {
  linked: string;
  badCode: string;
  notLinked: string;
  noCase: string;
  statusHead: string;
  stopped: string;
  help: string;
  status: Record<CaseStatus, string>;
}

const az: Texts = {
  linked: 'Telegram hesabınıza bağlandı. Bundan sonra bildirişləri burada alacaqsınız. Vəziyyət üçün /status, ayırmaq üçün /stop yazın.',
  badCode: 'Kod yanlışdır və ya vaxtı bitib. Kabinetdə «Telegram-a bağla» düyməsi ilə yeni keçid yaradın.',
  notLinked: 'Bu Telegram hesabı kabinetə bağlı deyil. Kabinetdə «Telegram-a bağla» düyməsini basın.',
  noCase: 'Hələ müraciətiniz yoxdur.',
  statusHead: 'Müraciətlərinizin vəziyyəti:',
  stopped: 'Telegram bağlantısı ləğv edildi. Bildiriş göndərilməyəcək.',
  help: 'Əmrlər: /status — müraciətin vəziyyəti, /stop — Telegram bildirişlərini söndür. Bağlamaq üçün kabinetdə «Telegram-a bağla» düyməsini basın.',
  status: {
    DOCUMENTS_PENDING: 'Sənədlər gözlənilir',
    DOCUMENTS_REVIEW: 'Sənədlər yoxlanılır',
    CONTRACT_SENT: 'Müqavilə imzanızı gözləyir',
    CONTRACT_SIGNED: 'Müqavilə imzalanıb, növbəti mərhələ hazırlanır',
    EMBASSY_DOCUMENTS: 'Səfirlik sənədləri',
    EMBASSY_REVIEW: 'Səfirlik sənədləri yoxlanılır',
    APPOINTMENT_SCHEDULED: 'Səfirlik görüşü təyin olunub',
    DECISION_PENDING: 'Qərar gözlənilir',
    APPROVED: 'Viza təsdiqlənib',
    REJECTED: 'Müraciət rədd edilib',
    CANCELLED: 'Müraciət ləğv edilib',
  },
};

const de: Texts = {
  linked: 'Ihr Telegram ist mit dem Konto verknüpft. Benachrichtigungen kommen ab jetzt hier an. /status zeigt den Stand, /stop trennt die Verknüpfung.',
  badCode: 'Der Code ist falsch oder abgelaufen. Erzeugen Sie im Kundenbereich über „Mit Telegram verbinden“ einen neuen Link.',
  notLinked: 'Dieses Telegram-Konto ist nicht verknüpft. Drücken Sie im Kundenbereich auf „Mit Telegram verbinden“.',
  noCase: 'Sie haben noch keinen Antrag.',
  statusHead: 'Stand Ihrer Anträge:',
  stopped: 'Die Telegram-Verknüpfung wurde getrennt. Es werden keine Nachrichten mehr gesendet.',
  help: 'Befehle: /status – Stand des Antrags, /stop – Telegram-Benachrichtigungen beenden. Zum Verknüpfen im Kundenbereich „Mit Telegram verbinden“ drücken.',
  status: {
    DOCUMENTS_PENDING: 'Unterlagen werden erwartet',
    DOCUMENTS_REVIEW: 'Unterlagen werden geprüft',
    CONTRACT_SENT: 'Vertrag wartet auf Ihre Unterschrift',
    CONTRACT_SIGNED: 'Vertrag unterschrieben, der nächste Schritt wird vorbereitet',
    EMBASSY_DOCUMENTS: 'Botschaftsunterlagen',
    EMBASSY_REVIEW: 'Botschaftsunterlagen werden geprüft',
    APPOINTMENT_SCHEDULED: 'Botschaftstermin festgelegt',
    DECISION_PENDING: 'Entscheidung steht aus',
    APPROVED: 'Visum genehmigt',
    REJECTED: 'Antrag abgelehnt',
    CANCELLED: 'Antrag storniert',
  },
};

const en: Texts = {
  linked: 'Your Telegram is linked to your account. Notifications will arrive here from now on. Send /status for the status, /stop to unlink.',
  badCode: 'The code is wrong or has expired. Create a new link with “Connect Telegram” in your account.',
  notLinked: 'This Telegram account is not linked. Press “Connect Telegram” in your account.',
  noCase: 'You have no application yet.',
  statusHead: 'Status of your applications:',
  stopped: 'Telegram is unlinked. No more messages will be sent.',
  help: 'Commands: /status – application status, /stop – stop Telegram notifications. To link, press “Connect Telegram” in your account.',
  status: {
    DOCUMENTS_PENDING: 'Documents expected',
    DOCUMENTS_REVIEW: 'Documents under review',
    CONTRACT_SENT: 'Contract waiting for your signature',
    CONTRACT_SIGNED: 'Contract signed, next step being prepared',
    EMBASSY_DOCUMENTS: 'Embassy documents',
    EMBASSY_REVIEW: 'Embassy documents under review',
    APPOINTMENT_SCHEDULED: 'Embassy appointment scheduled',
    DECISION_PENDING: 'Decision pending',
    APPROVED: 'Visa approved',
    REJECTED: 'Application rejected',
    CANCELLED: 'Application cancelled',
  },
};

const ru: Texts = {
  linked: 'Ваш Telegram привязан к аккаунту. Уведомления теперь приходят сюда. /status — статус, /stop — отвязать.',
  badCode: 'Код неверен или истёк. Создайте новую ссылку кнопкой «Подключить Telegram» в кабинете.',
  notLinked: 'Этот аккаунт Telegram не привязан. Нажмите «Подключить Telegram» в кабинете.',
  noCase: 'У вас пока нет заявки.',
  statusHead: 'Статус ваших заявок:',
  stopped: 'Telegram отвязан. Сообщения больше не придут.',
  help: 'Команды: /status — статус заявки, /stop — отключить уведомления в Telegram. Чтобы привязать, нажмите «Подключить Telegram» в кабинете.',
  status: {
    DOCUMENTS_PENDING: 'Ожидаются документы',
    DOCUMENTS_REVIEW: 'Документы проверяются',
    CONTRACT_SENT: 'Договор ждёт вашей подписи',
    CONTRACT_SIGNED: 'Договор подписан, готовится следующий шаг',
    EMBASSY_DOCUMENTS: 'Документы для посольства',
    EMBASSY_REVIEW: 'Документы для посольства проверяются',
    APPOINTMENT_SCHEDULED: 'Приём в посольстве назначен',
    DECISION_PENDING: 'Ожидается решение',
    APPROVED: 'Виза одобрена',
    REJECTED: 'Заявка отклонена',
    CANCELLED: 'Заявка отменена',
  },
};

export const botTexts: Record<Locale, Texts> = { az, de, en, ru };
