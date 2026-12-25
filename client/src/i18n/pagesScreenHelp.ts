/**
 * "Ekranımı göstər" (live screen-share help). Client card: az / de / en / ru / tr / uk under screenHelp.*; the staff page
 * (adminScreenHelp.*) in az / de / en / ru. Placeholder {{phone}}.
 */
interface ClientCopy {
  title: string;
  text: string;
  /** One line next to the "Ekranımı göstər" button (the card is collapsed until the click). */
  short: string;
  privacy: string;
  start: string;
  consentTitle: string;
  consent: string[];
  consentBtn: string;
  cancel: string;
  waiting: string;
  joined: string;
  shareBtn: string;
  connecting: string;
  sharing: string;
  stop: string;
  ended: string;
  blocked: string;
  denied: string;
  expired: string;
  readOnly: string;
  failed: string;
}
interface AdminCopy {
  title: string;
  navBadge: string;
  intro: string;
  empty: string;
  waitingTitle: string;
  activeTitle: string;
  join: string;
  end: string;
  resume: string;
  since: string;
  waitingVideo: string;
  connecting: string;
  blocked: string;
  viewOnly: string;
  ended: string;
  failed: string;
  full: string;
}

const az: ClientCopy = {
  title: 'Ekranımı göstər',
  text: 'Sayta və ya sənədlərə görə çətinlik çəkirsinizsə, əməkdaş ekranınıza baxıb canlı kömək edə bilər. Pulsuzdur, proqram yükləmək lazım deyil.',
  short: 'Çətinlik çəkirsinizsə, əməkdaş ekranınıza baxıb kömək edə bilər.',
  privacy: 'Gizlilik: ekran qeyd olunmur və saxlanmır. Əməkdaş yalnız baxır, ekranınızı idarə edə bilməz.',
  start: 'Ekranımı göstər',
  consentTitle: 'Razılıq',
  consent: [
    'Əməkdaş seçdiyiniz ekranı və ya pəncərəni canlı görəcək.',
    'Paylaşmazdan əvvəl şəxsi mesajları və lazım olmayan pəncərələri bağlayın.',
    'İstədiyiniz an «Dayandır» düyməsinə basıb paylaşımı kəsə bilərsiniz.',
  ],
  consentBtn: 'Razıyam, əməkdaşı çağır',
  cancel: 'Ləğv et',
  waiting: 'Əməkdaşın qoşulması gözlənilir (10 dəqiqəyə qədər). Bu səhifəni açıq saxlayın.',
  joined: 'Əməkdaş qoşuldu. İndi ekranı seçib paylaşın.',
  shareBtn: 'Ekranı seç və paylaş',
  connecting: 'Bağlantı qurulur…',
  sharing: 'Ekranınız əməkdaşa göstərilir.',
  stop: 'Dayandır',
  ended: 'Paylaşım bitdi.',
  blocked: 'Bağlantı qurulmadı. Bəzi şəbəkələr buna icazə vermir. Zəng edin: {{phone}}',
  denied: 'Ekran paylaşımı seçilmədi. İstəsəniz yenidən cəhd edin.',
  expired: 'Sorğunun vaxtı bitdi. Yenidən başlaya bilərsiniz.',
  readOnly: 'Müştəri kimi baxış rejimində ekran paylaşımı başlamaq olmur.',
  failed: 'Alınmadı. Bir az sonra yenidən cəhd edin və ya zəng edin: {{phone}}',
};
const de: ClientCopy = {
  title: 'Meinen Bildschirm zeigen',
  text: 'Kommen Sie auf der Website oder bei Dokumenten nicht weiter, kann ein Mitarbeiter live auf Ihren Bildschirm schauen und helfen. Kostenlos, ohne Programm.',
  short: 'Wenn Sie nicht weiterkommen, kann ein Mitarbeiter auf Ihren Bildschirm schauen.',
  privacy: 'Datenschutz: Der Bildschirm wird nicht aufgezeichnet und nicht gespeichert. Der Mitarbeiter sieht nur zu und kann nichts steuern.',
  start: 'Meinen Bildschirm zeigen',
  consentTitle: 'Einwilligung',
  consent: [
    'Ein Mitarbeiter sieht den von Ihnen gewählten Bildschirm oder das Fenster live.',
    'Schließen Sie vorher private Nachrichten und Fenster, die niemand sehen soll.',
    'Mit „Beenden“ können Sie das Teilen jederzeit stoppen.',
  ],
  consentBtn: 'Einverstanden, Mitarbeiter rufen',
  cancel: 'Abbrechen',
  waiting: 'Wir warten auf einen Mitarbeiter (bis zu 10 Minuten). Lassen Sie diese Seite offen.',
  joined: 'Ein Mitarbeiter ist da. Wählen Sie jetzt den Bildschirm zum Teilen.',
  shareBtn: 'Bildschirm wählen und teilen',
  connecting: 'Verbindung wird aufgebaut…',
  sharing: 'Ihr Bildschirm wird dem Mitarbeiter gezeigt.',
  stop: 'Beenden',
  ended: 'Das Teilen ist beendet.',
  blocked: 'Die Verbindung kam nicht zustande. Manche Netzwerke erlauben das nicht. Bitte rufen Sie an: {{phone}}',
  denied: 'Es wurde kein Bildschirm gewählt. Sie können es erneut versuchen.',
  expired: 'Die Anfrage ist abgelaufen. Sie können neu starten.',
  readOnly: 'In der Ansicht „als Kunde“ kann kein Bildschirm geteilt werden.',
  failed: 'Das hat nicht geklappt. Versuchen Sie es später erneut oder rufen Sie an: {{phone}}',
};
const en: ClientCopy = {
  title: 'Show my screen',
  text: 'If you are stuck on the website or with documents, a staff member can look at your screen live and help. Free, nothing to install.',
  short: 'Stuck? A staff member can look at your screen and help.',
  privacy: 'Privacy: your screen is not recorded or stored. Staff only watch; they cannot control your screen.',
  start: 'Show my screen',
  consentTitle: 'Your consent',
  consent: [
    'A staff member will see the screen or window you choose, live.',
    'Close private messages and any window you do not want shown before you share.',
    'You can stop sharing at any time with the “Stop” button.',
  ],
  consentBtn: 'I agree, call a staff member',
  cancel: 'Cancel',
  waiting: 'Waiting for a staff member to join (up to 10 minutes). Keep this page open.',
  joined: 'A staff member has joined. Now choose the screen to share.',
  shareBtn: 'Choose screen and share',
  connecting: 'Connecting…',
  sharing: 'Your screen is being shown to the staff member.',
  stop: 'Stop',
  ended: 'Sharing has ended.',
  blocked: 'The connection could not be made. Some networks may block it. Please call: {{phone}}',
  denied: 'No screen was chosen. You can try again.',
  expired: 'The request timed out. You can start again.',
  readOnly: 'Screen sharing cannot be started while viewing as a client.',
  failed: 'That did not work. Try again later or call: {{phone}}',
};
const ru: ClientCopy = {
  title: 'Показать мой экран',
  text: 'Если вы затрудняетесь с сайтом или документами, сотрудник может посмотреть ваш экран и помочь вживую. Бесплатно, ничего устанавливать не нужно.',
  short: 'Если что-то непонятно, сотрудник посмотрит ваш экран и поможет.',
  privacy: 'Конфиденциальность: экран не записывается и не сохраняется. Сотрудник только смотрит и не может управлять вашим экраном.',
  start: 'Показать мой экран',
  consentTitle: 'Согласие',
  consent: [
    'Сотрудник увидит выбранный вами экран или окно в реальном времени.',
    'Перед показом закройте личные сообщения и ненужные окна.',
    'В любой момент можно остановить показ кнопкой «Остановить».',
  ],
  consentBtn: 'Согласен, позвать сотрудника',
  cancel: 'Отмена',
  waiting: 'Ждём подключения сотрудника (до 10 минут). Не закрывайте эту страницу.',
  joined: 'Сотрудник подключился. Теперь выберите экран для показа.',
  shareBtn: 'Выбрать экран и показать',
  connecting: 'Устанавливаем соединение…',
  sharing: 'Ваш экран виден сотруднику.',
  stop: 'Остановить',
  ended: 'Показ завершён.',
  blocked: 'Соединение не удалось. Некоторые сети это блокируют. Позвоните: {{phone}}',
  denied: 'Экран не выбран. Можно попробовать ещё раз.',
  expired: 'Время запроса истекло. Можно начать заново.',
  readOnly: 'В режиме просмотра «как клиент» показ экрана недоступен.',
  failed: 'Не получилось. Попробуйте позже или позвоните: {{phone}}',
};
const tr: ClientCopy = {
  title: 'Ekranımı göster',
  text: 'Sitede veya belgelerde takılırsanız, bir çalışanımız ekranınızı canlı görüp yardım edebilir. Ücretsiz, program yüklemek gerekmez.',
  short: 'Takılırsanız bir çalışanımız ekranınıza bakıp yardım edebilir.',
  privacy: 'Gizlilik: ekran kaydedilmez ve saklanmaz. Çalışan yalnızca izler, ekranınızı kontrol edemez.',
  start: 'Ekranımı göster',
  consentTitle: 'Onay',
  consent: [
    'Çalışan, seçtiğiniz ekranı veya pencereyi canlı görecek.',
    'Paylaşmadan önce özel mesajları ve göstermek istemediğiniz pencereleri kapatın.',
    '«Durdur» düğmesiyle paylaşımı istediğiniz an kesebilirsiniz.',
  ],
  consentBtn: 'Kabul ediyorum, çalışanı çağır',
  cancel: 'Vazgeç',
  waiting: 'Bir çalışanın katılması bekleniyor (en fazla 10 dakika). Bu sayfayı açık tutun.',
  joined: 'Çalışan katıldı. Şimdi paylaşılacak ekranı seçin.',
  shareBtn: 'Ekranı seç ve paylaş',
  connecting: 'Bağlanılıyor…',
  sharing: 'Ekranınız çalışana gösteriliyor.',
  stop: 'Durdur',
  ended: 'Paylaşım bitti.',
  blocked: 'Bağlantı kurulamadı. Bazı ağlar buna izin vermez. Lütfen arayın: {{phone}}',
  denied: 'Ekran seçilmedi. Tekrar deneyebilirsiniz.',
  expired: 'İstek zaman aşımına uğradı. Yeniden başlayabilirsiniz.',
  readOnly: '«Müşteri olarak görüntüle» modunda ekran paylaşımı başlatılamaz.',
  failed: 'Olmadı. Daha sonra tekrar deneyin veya arayın: {{phone}}',
};
const uk: ClientCopy = {
  title: 'Показати мій екран',
  text: 'Якщо ви зайшли в глухий кут із сайтом чи документами, співробітник може подивитися ваш екран наживо й допомогти. Безкоштовно, нічого встановлювати не треба.',
  short: 'Якщо щось незрозуміло, співробітник подивиться ваш екран і допоможе.',
  privacy: 'Конфіденційність: екран не записується і не зберігається. Співробітник лише дивиться і не може керувати вашим екраном.',
  start: 'Показати мій екран',
  consentTitle: 'Згода',
  consent: [
    'Співробітник побачить вибраний вами екран або вікно наживо.',
    'Перед показом закрийте особисті повідомлення та зайві вікна.',
    'У будь-який момент можна зупинити показ кнопкою «Зупинити».',
  ],
  consentBtn: 'Погоджуюсь, покликати співробітника',
  cancel: 'Скасувати',
  waiting: 'Чекаємо на підключення співробітника (до 10 хвилин). Не закривайте цю сторінку.',
  joined: 'Співробітник підключився. Тепер виберіть екран для показу.',
  shareBtn: 'Вибрати екран і показати',
  connecting: 'Встановлюємо з’єднання…',
  sharing: 'Ваш екран видно співробітнику.',
  stop: 'Зупинити',
  ended: 'Показ завершено.',
  blocked: 'З’єднання не вдалося. Деякі мережі це блокують. Зателефонуйте: {{phone}}',
  denied: 'Екран не вибрано. Можна спробувати ще раз.',
  expired: 'Час запиту вичерпано. Можна почати знову.',
  readOnly: 'У режимі перегляду «як клієнт» показ екрана недоступний.',
  failed: 'Не вийшло. Спробуйте пізніше або зателефонуйте: {{phone}}',
};

const adminAz: AdminCopy = {
  navBadge: '{{count}} müştəri ekran yardımı gözləyir',
  title: 'Ekran yardımı',
  intro: 'Müştəri «Ekranımı göstər» düyməsinə basanda sorğu burada görünür. Qoşulandan sonra yalnız onun ekranına baxırsınız; idarə etmək olmur, ekran qeyd olunmur.',
  empty: 'Gözləyən sorğu yoxdur.',
  waitingTitle: 'Gözləyən sorğular',
  activeTitle: 'Aktiv sessiyalar',
  join: 'Qoşul',
  end: 'Bitir',
  resume: 'Aç',
  since: 'Sorğu: {{time}}',
  waitingVideo: 'Müştəri ekranı seçəndə görüntü burada görünəcək…',
  connecting: 'Bağlantı qurulur…',
  blocked: 'Bağlantı qurulmadı: şəbəkə bunu bloklaya bilər. Müştəriyə {{phone}} nömrəsinə zəng etməyi deyin.',
  viewOnly: 'Yalnız baxış: ekranı idarə etmək olmur, qeyd olunmur.',
  ended: 'Sessiya bitdi.',
  failed: 'Alınmadı. Yenidən cəhd edin.',
  full: 'Bu sorğunu artıq başqa əməkdaş götürüb.',
};
const adminDe: AdminCopy = {
  navBadge: '{{count}} Kunden warten auf Bildschirmhilfe',
  title: 'Bildschirmhilfe',
  intro: 'Drückt ein Kunde „Meinen Bildschirm zeigen“, erscheint die Anfrage hier. Nach dem Beitritt sehen Sie nur seinen Bildschirm: keine Fernsteuerung, keine Aufzeichnung.',
  empty: 'Keine wartenden Anfragen.',
  waitingTitle: 'Wartende Anfragen',
  activeTitle: 'Aktive Sitzungen',
  join: 'Beitreten',
  end: 'Beenden',
  resume: 'Öffnen',
  since: 'Angefragt: {{time}}',
  waitingVideo: 'Das Bild erscheint hier, sobald der Kunde den Bildschirm wählt…',
  connecting: 'Verbindung wird aufgebaut…',
  blocked: 'Keine Verbindung: das Netzwerk blockiert es vielleicht. Bitten Sie den Kunden, {{phone}} anzurufen.',
  viewOnly: 'Nur Ansicht: keine Steuerung, keine Aufzeichnung.',
  ended: 'Die Sitzung ist beendet.',
  failed: 'Das hat nicht geklappt. Bitte erneut versuchen.',
  full: 'Diese Anfrage hat schon ein anderer Mitarbeiter übernommen.',
};
const adminEn: AdminCopy = {
  navBadge: '{{count}} clients are waiting for screen help',
  title: 'Screen help',
  intro: 'When a client presses “Show my screen” the request appears here. After you join you only watch their screen: no remote control, nothing is recorded.',
  empty: 'No waiting requests.',
  waitingTitle: 'Waiting requests',
  activeTitle: 'Active sessions',
  join: 'Join',
  end: 'End',
  resume: 'Open',
  since: 'Requested: {{time}}',
  waitingVideo: 'The picture appears here once the client chooses a screen…',
  connecting: 'Connecting…',
  blocked: 'No connection: the network may block it. Ask the client to call {{phone}}.',
  viewOnly: 'View only: no control, no recording.',
  ended: 'The session has ended.',
  failed: 'That did not work. Please try again.',
  full: 'Another staff member already took this request.',
};
const adminRu: AdminCopy = {
  navBadge: '{{count}} клиентов ждут помощи с экраном',
  title: 'Помощь с экраном',
  intro: 'Когда клиент нажимает «Показать мой экран», запрос появляется здесь. После подключения вы только смотрите его экран: управлять нельзя, запись не ведётся.',
  empty: 'Ожидающих запросов нет.',
  waitingTitle: 'Ожидающие запросы',
  activeTitle: 'Активные сессии',
  join: 'Подключиться',
  end: 'Завершить',
  resume: 'Открыть',
  since: 'Запрос: {{time}}',
  waitingVideo: 'Изображение появится здесь, когда клиент выберет экран…',
  connecting: 'Устанавливаем соединение…',
  blocked: 'Нет соединения: сеть может его блокировать. Попросите клиента позвонить на {{phone}}.',
  viewOnly: 'Только просмотр: без управления и записи.',
  ended: 'Сессия завершена.',
  failed: 'Не получилось. Попробуйте ещё раз.',
  full: 'Этот запрос уже взял другой сотрудник.',
};

export const pagesScreenHelp = {
  az: { screenHelp: az, adminScreenHelp: adminAz },
  de: { screenHelp: de, adminScreenHelp: adminDe },
  en: { screenHelp: en, adminScreenHelp: adminEn },
  ru: { screenHelp: ru, adminScreenHelp: adminRu },
  tr: { screenHelp: tr },
  uk: { screenHelp: uk },
};
