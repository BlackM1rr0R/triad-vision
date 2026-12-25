// Shared look of the partner (/partner) and employer (/company) cabinets: the "do this now" card, the "more" menu of
// the navigation. Registered by components/portalShell. All six site languages.
const az = {
  panels: {
    more: 'Daha çox',
    all: 'Bütün bölmələr',
    now: 'İndi bunu edin',
    state: 'Hazırkı vəziyyət',
    also: 'Bunlar da gözləyir',
    calm: { title: 'Hazırda sizdən heç nə tələb olunmur', partner: 'Yeni bir iş yarananda burada görəcəksiniz.', company: 'Sizin qərarınız lazım olanda burada görəcəksiniz.', agent: 'Yeni müştəri gətirdikdə və ya ödəniş hazır olanda burada görəcəksiniz.' },
    company: {
      candidates: { title: 'Qərarınızı gözləyən namizəd: {{count}}', text: 'Profillərə baxın: müsahibəyə dəvət edin və ya imtina edin.', action: 'Namizədlərə bax' },
      sign: { title: 'İmzanızı gözləyən sənəd: {{count}}', text: 'Sənədi oxuyub onlayn imzalayın.', action: 'Sənədləri aç' },
      forms: { title: 'Doldurulmalı rəsmi blank: {{count}}', text: 'Məlumatlar viza prosesi üçün lazımdır.', action: 'Blankları aç' },
      quotes: { title: 'Cavabınızı gözləyən təklif: {{count}}', text: 'Təklifə baxıb qəbul və ya imtina edin.', action: 'Təkliflərə bax' },
      drafts: { title: 'Tamamlanmamış vakansiya: {{count}}', text: 'Qaralamanı tamamlayıb yoxlamaya göndərin.', action: 'Vakansiyalara bax' },
      first: { title: 'İlk vakansiyanızı yerləşdirin', text: 'Kimi axtardığınızı yazın, uyğun namizədləri biz təqdim edək.', action: 'Vakansiya əlavə et' },
    },
    partner: {
      sign: { title: 'Müqaviləni imzalamalı müştəri: {{count}}', titleOne: '{{name}} müqaviləni imzalamalıdır', text: 'Müştəri kabinetində imzalayır. İmkanı yoxdursa, müqaviləni çap edin, kağızda imzalatdırın və skanını yükləyin.', action: 'Müştəriyə keç' },
      visit: { title: 'Ofis gəlişini təsdiqləməli müştəri: {{count}}', titleOne: '{{name}} ofisə gəliş vaxtını seçdi', text: 'Müştəri ödənişi sizə etmək üçün vaxt seçdi. Vaxtı təsdiqləyin və ya başqa vaxt təklif edin.', action: 'Vaxtı təsdiqlə' },
      candidates: { title: 'Qərarınızı gözləyən namizəd: {{count}}', text: 'Profilə baxın və seçiminizi qeyd edin.', action: 'Namizədlərə bax' },
      upload: { title: 'Sənədi çatışmayan müraciət: {{count}}', text: 'Çatışmayan sənədləri müştərinin adından yükləyin.', action: 'Sənədləri yüklə' },
      submit: { title: 'Yoxlamaya göndərilməli müraciət: {{count}}', text: 'Məcburi sənədlər yüklənib. Onları yoxlamaya göndərin.', action: 'Müraciətə keç' },
      first: { title: 'İlk müştərinizi qeydiyyatdan keçirin', text: 'Müştərini özünüz əlavə edin və ya ona qeydiyyat linkinizi göndərin.', action: 'Müştərilərə keç' },
    },
    agent: {
      iban: { title: 'Ödəniş üçün IBAN əlavə edin', text: 'Komissiyanız hesablanıb. Ödəniş almaq üçün profildə IBAN yazın.', action: 'Profilə keç' },
      first: { title: 'İlk müştərinizi göndərin', text: 'Müştəri məlumatını yazın və ya ona qeydiyyat linkinizi göndərin.', action: 'Müştəri əlavə et' },
    },
  },
};
type Copy = typeof az;

const de: Copy = {
  panels: {
    more: 'Mehr',
    all: 'Alle Bereiche',
    now: 'Jetzt erledigen',
    state: 'Aktueller Stand',
    also: 'Das wartet auch',
    calm: { title: 'Im Moment ist nichts zu tun', partner: 'Sobald etwas ansteht, sehen Sie es hier.', company: 'Sobald Ihre Entscheidung gebraucht wird, sehen Sie es hier.', agent: 'Sobald ein Kunde dazukommt oder eine Auszahlung bereit ist, sehen Sie es hier.' },
    company: {
      candidates: { title: 'Kandidaten, die auf Ihre Entscheidung warten: {{count}}', text: 'Sehen Sie sich die Profile an: einladen oder absagen.', action: 'Kandidaten ansehen' },
      sign: { title: 'Dokumente zur Unterschrift: {{count}}', text: 'Lesen und direkt online unterschreiben.', action: 'Dokumente öffnen' },
      forms: { title: 'Auszufüllende Formulare: {{count}}', text: 'Die Angaben werden für das Visumverfahren gebraucht.', action: 'Formulare öffnen' },
      quotes: { title: 'Angebote, die auf Ihre Antwort warten: {{count}}', text: 'Angebot ansehen und annehmen oder ablehnen.', action: 'Angebote ansehen' },
      drafts: { title: 'Unfertige Stellen: {{count}}', text: 'Entwurf fertigstellen und zur Prüfung senden.', action: 'Stellen ansehen' },
      first: { title: 'Erste Stelle veröffentlichen', text: 'Beschreiben Sie, wen Sie suchen. Wir schlagen passende Kandidaten vor.', action: 'Stelle anlegen' },
    },
    partner: {
      sign: { title: 'Kunden, die den Vertrag unterschreiben müssen: {{count}}', titleOne: '{{name}} muss den Vertrag unterschreiben', text: 'Der Kunde unterschreibt in seinem Kundenbereich. Geht das nicht, drucken Sie den Vertrag aus, lassen Sie ihn auf Papier unterschreiben und laden Sie den Scan hoch.', action: 'Zum Kunden' },
      visit: { title: 'Kunden mit zu bestätigendem Bürotermin: {{count}}', titleOne: '{{name}} hat einen Bürotermin gewählt', text: 'Der Kunde hat einen Zeitpunkt für die Zahlung an Sie gewählt. Bestätigen Sie ihn oder schlagen Sie eine andere Zeit vor.', action: 'Termin bestätigen' },
      candidates: { title: 'Kandidaten, die auf Ihre Entscheidung warten: {{count}}', text: 'Profil ansehen und Ihre Auswahl eintragen.', action: 'Kandidaten ansehen' },
      upload: { title: 'Anträge mit fehlenden Dokumenten: {{count}}', text: 'Laden Sie die fehlenden Dokumente für den Kunden hoch.', action: 'Dokumente hochladen' },
      submit: { title: 'Zur Prüfung zu senden: {{count}}', text: 'Alle Pflichtdokumente sind da. Senden Sie sie zur Prüfung.', action: 'Antrag öffnen' },
      first: { title: 'Ersten Kunden registrieren', text: 'Tragen Sie den Kunden selbst ein oder senden Sie ihm Ihren Anmeldelink.', action: 'Zu den Kunden' },
    },
    agent: {
      iban: { title: 'IBAN für die Auszahlung hinterlegen', text: 'Ihre Provision ist berechnet. Tragen Sie im Profil Ihre IBAN ein, um sie zu erhalten.', action: 'Zum Profil' },
      first: { title: 'Ersten Kunden empfehlen', text: 'Tragen Sie den Kunden ein oder senden Sie ihm Ihren Anmeldelink.', action: 'Kunden eintragen' },
    },
  },
};

const en: Copy = {
  panels: {
    more: 'More',
    all: 'All sections',
    now: 'Do this now',
    state: 'Current status',
    also: 'Also waiting',
    calm: { title: 'Nothing is needed from you right now', partner: 'You will see it here as soon as something comes up.', company: 'You will see it here when your decision is needed.', agent: 'You will see it here when a new client joins or a payout is ready.' },
    company: {
      candidates: { title: 'Candidates waiting for your decision: {{count}}', text: 'Look at the profiles: invite to an interview or decline.', action: 'See candidates' },
      sign: { title: 'Documents waiting for your signature: {{count}}', text: 'Read them and sign online.', action: 'Open documents' },
      forms: { title: 'Official forms to complete: {{count}}', text: 'The details are needed for the visa process.', action: 'Open forms' },
      quotes: { title: 'Offers waiting for your answer: {{count}}', text: 'Look at the offer and accept or decline it.', action: 'See offers' },
      drafts: { title: 'Unfinished vacancies: {{count}}', text: 'Complete the draft and send it for review.', action: 'See vacancies' },
      first: { title: 'Publish your first vacancy', text: 'Tell us who you are looking for and we will propose suitable candidates.', action: 'Add a vacancy' },
    },
    partner: {
      sign: { title: 'Clients who must sign the contract: {{count}}', titleOne: '{{name}} must sign the contract', text: 'The client signs in their own account. If they cannot, print the contract, have them sign on paper and upload the scan.', action: 'Go to the client' },
      visit: { title: 'Clients with an office visit to confirm: {{count}}', titleOne: '{{name}} picked an office visit time', text: 'The client picked a time to pay you. Confirm it or propose another one.', action: 'Confirm the time' },
      candidates: { title: 'Candidates waiting for your decision: {{count}}', text: 'Look at the profile and record your choice.', action: 'See candidates' },
      upload: { title: 'Applications with missing documents: {{count}}', text: 'Upload the missing documents on behalf of the client.', action: 'Upload documents' },
      submit: { title: 'Ready to send for review: {{count}}', text: 'All required documents are uploaded. Send them for review.', action: 'Open application' },
      first: { title: 'Register your first client', text: 'Add the client yourself or send them your sign-up link.', action: 'Go to clients' },
    },
    agent: {
      iban: { title: 'Add your IBAN for payouts', text: 'Your commission is calculated. Enter your IBAN in the profile to receive it.', action: 'Go to profile' },
      first: { title: 'Refer your first client', text: 'Enter the client’s details or send them your sign-up link.', action: 'Add a client' },
    },
  },
};

const ru: Copy = {
  panels: {
    more: 'Ещё',
    all: 'Все разделы',
    now: 'Сделайте сейчас',
    state: 'Текущее состояние',
    also: 'Также ожидает',
    calm: { title: 'Сейчас от вас ничего не требуется', partner: 'Как только появится задача, вы увидите её здесь.', company: 'Когда понадобится ваше решение, вы увидите это здесь.', agent: 'Вы увидите это здесь, когда появится новый клиент или выплата будет готова.' },
    company: {
      candidates: { title: 'Кандидаты ждут вашего решения: {{count}}', text: 'Посмотрите профили: пригласите на собеседование или откажите.', action: 'Смотреть кандидатов' },
      sign: { title: 'Документы на подпись: {{count}}', text: 'Прочитайте и подпишите онлайн.', action: 'Открыть документы' },
      forms: { title: 'Официальные бланки к заполнению: {{count}}', text: 'Данные нужны для визового процесса.', action: 'Открыть бланки' },
      quotes: { title: 'Предложения ждут вашего ответа: {{count}}', text: 'Посмотрите предложение и примите или отклоните его.', action: 'Смотреть предложения' },
      drafts: { title: 'Незавершённые вакансии: {{count}}', text: 'Заполните черновик и отправьте на проверку.', action: 'Смотреть вакансии' },
      first: { title: 'Разместите первую вакансию', text: 'Напишите, кого вы ищете, а мы предложим подходящих кандидатов.', action: 'Добавить вакансию' },
    },
    partner: {
      sign: { title: 'Клиенты, которым нужно подписать договор: {{count}}', titleOne: '{{name}} должен подписать договор', text: 'Клиент подписывает в своём кабинете. Если не может, распечатайте договор, пусть подпишет на бумаге, и загрузите скан.', action: 'К клиенту' },
      visit: { title: 'Клиенты, чей визит в офис нужно подтвердить: {{count}}', titleOne: '{{name}} выбрал время визита в офис', text: 'Клиент выбрал время, чтобы оплатить вам. Подтвердите его или предложите другое.', action: 'Подтвердить время' },
      candidates: { title: 'Кандидаты ждут вашего решения: {{count}}', text: 'Посмотрите профиль и отметьте свой выбор.', action: 'Смотреть кандидатов' },
      upload: { title: 'Заявки с недостающими документами: {{count}}', text: 'Загрузите недостающие документы от имени клиента.', action: 'Загрузить документы' },
      submit: { title: 'Готовы к отправке на проверку: {{count}}', text: 'Все обязательные документы загружены. Отправьте их на проверку.', action: 'Открыть заявку' },
      first: { title: 'Зарегистрируйте первого клиента', text: 'Добавьте клиента сами или отправьте ему ссылку для регистрации.', action: 'К клиентам' },
    },
    agent: {
      iban: { title: 'Добавьте IBAN для выплат', text: 'Комиссия начислена. Укажите IBAN в профиле, чтобы её получить.', action: 'Перейти в профиль' },
      first: { title: 'Приведите первого клиента', text: 'Укажите данные клиента или отправьте ему вашу ссылку для регистрации.', action: 'Добавить клиента' },
    },
  },
};

const tr: Copy = {
  panels: {
    more: 'Daha fazla',
    all: 'Tüm bölümler',
    now: 'Şimdi bunu yapın',
    state: 'Güncel durum',
    also: 'Bunlar da bekliyor',
    calm: { title: 'Şu anda sizden bir şey beklenmiyor', partner: 'Yeni bir iş çıktığında burada göreceksiniz.', company: 'Kararınız gerektiğinde burada göreceksiniz.', agent: 'Yeni bir müşteri geldiğinde veya ödeme hazır olduğunda burada göreceksiniz.' },
    company: {
      candidates: { title: 'Kararınızı bekleyen aday: {{count}}', text: 'Profillere bakın: görüşmeye davet edin veya reddedin.', action: 'Adaylara bak' },
      sign: { title: 'İmzanızı bekleyen belge: {{count}}', text: 'Belgeyi okuyup çevrim içi imzalayın.', action: 'Belgeleri aç' },
      forms: { title: 'Doldurulacak resmî form: {{count}}', text: 'Bilgiler vize süreci için gerekli.', action: 'Formları aç' },
      quotes: { title: 'Yanıtınızı bekleyen teklif: {{count}}', text: 'Teklife bakıp kabul edin veya reddedin.', action: 'Tekliflere bak' },
      drafts: { title: 'Tamamlanmamış ilan: {{count}}', text: 'Taslağı tamamlayıp kontrole gönderin.', action: 'İlanlara bak' },
      first: { title: 'İlk ilanınızı yayımlayın', text: 'Kimi aradığınızı yazın, uygun adayları biz önerelim.', action: 'İlan ekle' },
    },
    partner: {
      sign: { title: 'Sözleşmeyi imzalaması gereken müşteri: {{count}}', titleOne: '{{name}} sözleşmeyi imzalamalı', text: 'Müşteri kendi hesabında imzalar. Yapamıyorsa sözleşmeyi yazdırın, kağıt üzerinde imzalatın ve taramasını yükleyin.', action: 'Müşteriye git' },
      visit: { title: 'Ofis ziyareti onaylanacak müşteri: {{count}}', titleOne: '{{name}} ofis ziyareti saati seçti', text: 'Müşteri size ödeme yapmak için bir saat seçti. Onaylayın veya başka bir saat önerin.', action: 'Saati onayla' },
      candidates: { title: 'Kararınızı bekleyen aday: {{count}}', text: 'Profile bakın ve seçiminizi kaydedin.', action: 'Adaylara bak' },
      upload: { title: 'Belgesi eksik başvuru: {{count}}', text: 'Eksik belgeleri müşteri adına yükleyin.', action: 'Belgeleri yükle' },
      submit: { title: 'Kontrole gönderilecek başvuru: {{count}}', text: 'Zorunlu belgeler yüklendi. Kontrole gönderin.', action: 'Başvuruyu aç' },
      first: { title: 'İlk müşterinizi kaydedin', text: 'Müşteriyi kendiniz ekleyin veya kayıt bağlantınızı gönderin.', action: 'Müşterilere git' },
    },
    agent: {
      iban: { title: 'Ödeme için IBAN ekleyin', text: 'Komisyonunuz hesaplandı. Almak için profilinize IBAN yazın.', action: 'Profile git' },
      first: { title: 'İlk müşterinizi gönderin', text: 'Müşterinin bilgilerini yazın veya kayıt bağlantınızı gönderin.', action: 'Müşteri ekle' },
    },
  },
};

const uk: Copy = {
  panels: {
    more: 'Ще',
    all: 'Усі розділи',
    now: 'Зробіть зараз',
    state: 'Поточний стан',
    also: 'Також очікує',
    calm: { title: 'Зараз від вас нічого не потрібно', partner: 'Щойно з’явиться завдання, ви побачите його тут.', company: 'Коли знадобиться ваше рішення, ви побачите це тут.', agent: 'Ви побачите це тут, коли з’явиться новий клієнт або виплата буде готова.' },
    company: {
      candidates: { title: 'Кандидати чекають на ваше рішення: {{count}}', text: 'Перегляньте профілі: запросіть на співбесіду або відмовте.', action: 'Переглянути кандидатів' },
      sign: { title: 'Документи на підпис: {{count}}', text: 'Прочитайте та підпишіть онлайн.', action: 'Відкрити документи' },
      forms: { title: 'Офіційні бланки до заповнення: {{count}}', text: 'Дані потрібні для візового процесу.', action: 'Відкрити бланки' },
      quotes: { title: 'Пропозиції чекають на вашу відповідь: {{count}}', text: 'Перегляньте пропозицію та прийміть або відхиліть її.', action: 'Переглянути пропозиції' },
      drafts: { title: 'Незавершені вакансії: {{count}}', text: 'Заповніть чернетку та надішліть на перевірку.', action: 'Переглянути вакансії' },
      first: { title: 'Розмістіть першу вакансію', text: 'Напишіть, кого шукаєте, а ми запропонуємо відповідних кандидатів.', action: 'Додати вакансію' },
    },
    partner: {
      sign: { title: 'Клієнти, яким треба підписати договір: {{count}}', titleOne: '{{name}} має підписати договір', text: 'Клієнт підписує у своєму кабінеті. Якщо не може, роздрукуйте договір, нехай підпише на папері, і завантажте скан.', action: 'До клієнта' },
      visit: { title: 'Клієнти, чий візит в офіс треба підтвердити: {{count}}', titleOne: '{{name}} обрав час візиту в офіс', text: 'Клієнт обрав час, щоб оплатити вам. Підтвердьте його або запропонуйте інший.', action: 'Підтвердити час' },
      candidates: { title: 'Кандидати чекають на ваше рішення: {{count}}', text: 'Перегляньте профіль і позначте свій вибір.', action: 'Переглянути кандидатів' },
      upload: { title: 'Заявки з відсутніми документами: {{count}}', text: 'Завантажте відсутні документи від імені клієнта.', action: 'Завантажити документи' },
      submit: { title: 'Готові до надсилання на перевірку: {{count}}', text: 'Усі обов’язкові документи завантажено. Надішліть їх на перевірку.', action: 'Відкрити заявку' },
      first: { title: 'Зареєструйте першого клієнта', text: 'Додайте клієнта самі або надішліть йому посилання для реєстрації.', action: 'До клієнтів' },
    },
    agent: {
      iban: { title: 'Додайте IBAN для виплат', text: 'Комісію нараховано. Вкажіть IBAN у профілі, щоб її отримати.', action: 'До профілю' },
      first: { title: 'Приведіть першого клієнта', text: 'Вкажіть дані клієнта або надішліть йому ваше посилання для реєстрації.', action: 'Додати клієнта' },
    },
  },
};

export const pagesPortalPanels = { az, de, en, ru, tr, uk };
