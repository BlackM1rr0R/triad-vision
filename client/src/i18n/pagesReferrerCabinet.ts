// Partner cabinet > Müraciətlər > a client's page for referrers: a cabinet per OWN client, close to what the client
// sees (server: lib/partnerPortal/cabinetRoutes.ts). Also the staff label on documents a partner uploaded.
// Registered with registerCopy(pagesReferrerCabinet).

const az = {
  refCab: {
    tabs: { checklist: 'Sənəd siyahısı', received: 'Bizdən gələn sənədlər', timeline: 'Gediş' },
    intro: 'Bu müştərinin kabineti: sənədləri onun adından yükləyin, yoxlamaya göndərin və Triad Vision-un ona göndərdiyi sənədlərə baxın. Müştəri də hər şeyi öz kabinetində görür.',
    state: { MISSING: 'Gözlənilir', UPLOADED: 'Yoxlanılır', ACCEPTED: 'Qəbul edildi', REJECTED: 'Düzəliş lazımdır' },
    uploadFiles: 'Fayl yüklə',
    uploadAgain: 'Yenidən yüklə',
    uploading: 'Yüklənir: {{done}}/{{total}} ({{percent}}%)',
    uploadedCount: '{{count}} fayl yükləndi',
    open: 'Bax',
    download: 'Endir',
    fileStatus: { PENDING: 'yoxlanılır', ACCEPTED: 'qəbul edildi', REJECTED: 'düzəliş lazımdır' },
    submit: {
      title: 'Bütün vacib sənədlər yüklənib',
      body: 'Sənədləri yoxlamaya göndərin. Komanda yoxlayacaq və nəticəni həm Sizə, həm müştəriyə bildirəcək.',
      cta: 'Yoxlamaya göndər',
      done: 'Sənədlər yoxlamaya göndərildi',
    },
    receivedIntro: 'Triad Vision-un bu müştəriyə göndərdiyi sənədlər, ən yenisi yuxarıda.',
    staff: { uploadedByReferrer: 'Referal yüklədi: {{name}}', uploadedByPartner: 'Partnyor yüklədi: {{name}}' },
    required: 'Məcburi',
    optional: 'İstəyə görə',
    requiredCounter: 'Məcburi: {{done}}/{{total}}',
    verify: {
      title: 'Müştəri e-poçtunu hələ təsdiqləməyib',
      body: 'Müştəri e-poçtunu təsdiqləyəndən sonra sənəd yükləyə bilərsiniz.',
      resend: 'Təsdiq məktubunu yenidən göndər',
      sent: 'Təsdiq məktubu müştəriyə göndərildi',
    },
    sign: {
      title: 'Növbəti addım: Müştəri müqaviləni imzalamalıdır',
      body: 'Müştəri öz kabinetində imzalamalıdır. Siz müştərinin adından imzalaya bilməzsiniz.',
      remind: 'Müştəriyə xatırlatma göndər',
      sent: 'Xatırlatma müştəriyə göndərildi',
    },
  },
};

const de: typeof az = {
  refCab: {
    tabs: { checklist: 'Dokumentenliste', received: 'Dokumente von uns', timeline: 'Verlauf' },
    intro: 'Das Kabinett dieses Kunden: Laden Sie Dokumente in seinem Namen hoch, reichen Sie sie zur Prüfung ein und sehen Sie, was Triad Vision ihm geschickt hat. Der Kunde sieht alles auch in seinem eigenen Kabinett.',
    state: { MISSING: 'Erwartet', UPLOADED: 'Wird geprüft', ACCEPTED: 'Akzeptiert', REJECTED: 'Korrektur nötig' },
    uploadFiles: 'Datei hochladen',
    uploadAgain: 'Erneut hochladen',
    uploading: 'Wird hochgeladen: {{done}}/{{total}} ({{percent}} %)',
    uploadedCount: '{{count}} Datei(en) hochgeladen',
    open: 'Ansehen',
    download: 'Herunterladen',
    fileStatus: { PENDING: 'wird geprüft', ACCEPTED: 'akzeptiert', REJECTED: 'Korrektur nötig' },
    submit: {
      title: 'Alle Pflichtdokumente sind hochgeladen',
      body: 'Reichen Sie die Dokumente zur Prüfung ein. Das Team prüft sie und informiert Sie und den Kunden.',
      cta: 'Zur Prüfung senden',
      done: 'Dokumente zur Prüfung gesendet',
    },
    receivedIntro: 'Dokumente, die Triad Vision diesem Kunden geschickt hat, das neueste oben.',
    staff: { uploadedByReferrer: 'Hochgeladen vom Referrer: {{name}}', uploadedByPartner: 'Hochgeladen vom Partner: {{name}}' },
    required: 'Pflicht',
    optional: 'Optional',
    requiredCounter: 'Pflicht: {{done}}/{{total}}',
    verify: {
      title: 'Der Kunde hat seine E-Mail-Adresse noch nicht bestätigt',
      body: 'Sobald der Kunde seine E-Mail-Adresse bestätigt hat, können Sie Dokumente hochladen.',
      resend: 'Bestätigungs-E-Mail erneut senden',
      sent: 'Bestätigungs-E-Mail an den Kunden gesendet',
    },
    sign: {
      title: 'Nächster Schritt: Der Kunde muss den Vertrag unterschreiben',
      body: 'Der Kunde unterschreibt in seinem eigenen Kundenkonto. Sie können nicht für den Kunden unterschreiben.',
      remind: 'Erinnerung an den Kunden senden',
      sent: 'Erinnerung an den Kunden gesendet',
    },
  },
};

const en: typeof az = {
  refCab: {
    tabs: { checklist: 'Document list', received: 'Documents from us', timeline: 'Progress' },
    intro: 'This client’s cabinet: upload documents on their behalf, submit them for review and see what Triad Vision sent them. The client sees everything in their own cabinet too.',
    state: { MISSING: 'Expected', UPLOADED: 'Under review', ACCEPTED: 'Accepted', REJECTED: 'Needs a fix' },
    uploadFiles: 'Upload file',
    uploadAgain: 'Upload again',
    uploading: 'Uploading: {{done}}/{{total}} ({{percent}}%)',
    uploadedCount: '{{count}} file(s) uploaded',
    open: 'View',
    download: 'Download',
    fileStatus: { PENDING: 'under review', ACCEPTED: 'accepted', REJECTED: 'needs a fix' },
    submit: {
      title: 'All required documents are uploaded',
      body: 'Submit the documents for review. The team will check them and tell both you and the client.',
      cta: 'Submit for review',
      done: 'Documents submitted for review',
    },
    receivedIntro: 'Documents Triad Vision sent to this client, newest first.',
    staff: { uploadedByReferrer: 'Uploaded by referrer: {{name}}', uploadedByPartner: 'Uploaded by partner: {{name}}' },
    required: 'Required',
    optional: 'Optional',
    requiredCounter: 'Required: {{done}}/{{total}}',
    verify: {
      title: 'The client has not confirmed their email yet',
      body: 'You can upload documents once the client has confirmed their email address.',
      resend: 'Resend the confirmation email',
      sent: 'Confirmation email sent to the client',
    },
    sign: {
      title: 'Next step: the client must sign the contract',
      body: 'The client signs in their own account. You cannot sign on the client’s behalf.',
      remind: 'Send the client a reminder',
      sent: 'Reminder sent to the client',
    },
  },
};

const ru: typeof az = {
  refCab: {
    tabs: { checklist: 'Список документов', received: 'Документы от нас', timeline: 'Ход дела' },
    intro: 'Кабинет этого клиента: загружайте документы от его имени, отправляйте их на проверку и смотрите, что Triad Vision ему отправил. Клиент тоже видит всё в своём кабинете.',
    state: { MISSING: 'Ожидается', UPLOADED: 'На проверке', ACCEPTED: 'Принят', REJECTED: 'Нужно исправить' },
    uploadFiles: 'Загрузить файл',
    uploadAgain: 'Загрузить снова',
    uploading: 'Загрузка: {{done}}/{{total}} ({{percent}}%)',
    uploadedCount: 'Загружено файлов: {{count}}',
    open: 'Открыть',
    download: 'Скачать',
    fileStatus: { PENDING: 'на проверке', ACCEPTED: 'принят', REJECTED: 'нужно исправить' },
    submit: {
      title: 'Все обязательные документы загружены',
      body: 'Отправьте документы на проверку. Команда проверит их и сообщит вам и клиенту.',
      cta: 'Отправить на проверку',
      done: 'Документы отправлены на проверку',
    },
    receivedIntro: 'Документы, которые Triad Vision отправил этому клиенту, новые сверху.',
    staff: { uploadedByReferrer: 'Загрузил реферал: {{name}}', uploadedByPartner: 'Загрузил партнёр: {{name}}' },
    required: 'Обязательно',
    optional: 'По желанию',
    requiredCounter: 'Обязательные: {{done}}/{{total}}',
    verify: {
      title: 'Клиент ещё не подтвердил e-mail',
      body: 'Загружать документы можно после того, как клиент подтвердит свой e-mail.',
      resend: 'Отправить письмо для подтверждения ещё раз',
      sent: 'Письмо для подтверждения отправлено клиенту',
    },
    sign: {
      title: 'Следующий шаг: клиент должен подписать договор',
      body: 'Клиент подписывает договор в своём личном кабинете. Вы не можете подписать за клиента.',
      remind: 'Отправить клиенту напоминание',
      sent: 'Напоминание отправлено клиенту',
    },
  },
};

export const pagesReferrerCabinet = { az, de, en, ru };
