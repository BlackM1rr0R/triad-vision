// Live chat care: read receipts, transfer / assign to a colleague, the support launcher in the client cabinet and the
// business-hours line. Registered with registerCopy(pagesLiveChatCare) by components/livechat and pages/workspace/LiveChats.

const az = {
  lcc: {
    read: 'Oxundu',
    unreadBadge: '{{count}} oxunmamış',
    transfer: 'Ötür',
    assign: 'Təyin et',
    transferTo: 'Kimə ötürülsün?',
    pickColleague: 'Əməkdaş seçin',
    online: 'onlayn',
    offline: 'oflayn',
    transferred: 'Çat ötürüldü',
    assignedToYou: '{{by}} sizə canlı çat təyin etdi: {{name}}',
    savedToCase: 'Çat müştərinin müraciət tarixçəsində saxlanıldı',
    cabinetButton: 'Canlı dəstək',
    cabinetTitle: 'Canlı dəstək',
    cabinetIntro: 'Sualınızı yazın, əməkdaşımız burada cavab verəcək. Çat müraciətinizə əlavə olunur.',
    close: 'Bağla',
    hours: 'İş saatlarında adətən bir neçə dəqiqəyə cavab veririk.',
    duplicate: 'Eyni mesajı təkrar göndərməyin.',
  },
};

type Copy = typeof az;

const de: Copy = {
  lcc: {
    read: 'Gelesen',
    unreadBadge: '{{count}} ungelesen',
    transfer: 'Weitergeben',
    assign: 'Zuweisen',
    transferTo: 'An wen weitergeben?',
    pickColleague: 'Kollegin oder Kollegen wählen',
    online: 'online',
    offline: 'offline',
    transferred: 'Chat weitergegeben',
    assignedToYou: '{{by}} hat Ihnen einen Live-Chat zugewiesen: {{name}}',
    savedToCase: 'Der Chat wurde im Verlauf des Antrags gespeichert',
    cabinetButton: 'Live-Support',
    cabinetTitle: 'Live-Support',
    cabinetIntro: 'Schreiben Sie Ihre Frage, unser Team antwortet hier. Der Chat wird zu Ihrem Antrag gespeichert.',
    close: 'Schließen',
    hours: 'Während der Bürozeiten antworten wir meist in wenigen Minuten.',
    duplicate: 'Bitte senden Sie dieselbe Nachricht nicht mehrfach.',
  },
};

const en: Copy = {
  lcc: {
    read: 'Read',
    unreadBadge: '{{count}} unread',
    transfer: 'Transfer',
    assign: 'Assign',
    transferTo: 'Transfer to whom?',
    pickColleague: 'Choose a colleague',
    online: 'online',
    offline: 'offline',
    transferred: 'Chat transferred',
    assignedToYou: '{{by}} assigned you a live chat: {{name}}',
    savedToCase: 'The chat was saved to the client’s case history',
    cabinetButton: 'Live support',
    cabinetTitle: 'Live support',
    cabinetIntro: 'Write your question and our team will answer here. The chat is saved to your application.',
    close: 'Close',
    hours: 'During office hours we usually reply within a few minutes.',
    duplicate: 'Please do not send the same message repeatedly.',
  },
};

const ru: Copy = {
  lcc: {
    read: 'Прочитано',
    unreadBadge: '{{count}} непрочитанных',
    transfer: 'Передать',
    assign: 'Назначить',
    transferTo: 'Кому передать?',
    pickColleague: 'Выберите сотрудника',
    online: 'онлайн',
    offline: 'офлайн',
    transferred: 'Чат передан',
    assignedToYou: '{{by}} назначил(а) вам онлайн-чат: {{name}}',
    savedToCase: 'Чат сохранён в истории заявки клиента',
    cabinetButton: 'Онлайн-поддержка',
    cabinetTitle: 'Онлайн-поддержка',
    cabinetIntro: 'Напишите вопрос, наш сотрудник ответит здесь. Чат сохраняется в вашей заявке.',
    close: 'Закрыть',
    hours: 'В рабочие часы обычно отвечаем за несколько минут.',
    duplicate: 'Не отправляйте одно и то же сообщение несколько раз.',
  },
};

export const pagesLiveChatCare = { az, de, en, ru };
