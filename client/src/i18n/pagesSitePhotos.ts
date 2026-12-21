// Admin → Settings → "Sayt şəkilləri": the agency's own photos per slot of the public site
// (components/site/SitePhotosForm.tsx, server lib/sitePhotos.ts).
const az = {
  sitePhotos: {
    title: 'Sayt şəkilləri (öz fotolarımız)',
    intro: 'Yalnız öz çəkdiyiniz real şəkilləri yükləyin: stok və ya süni yaradılmış şəkil olmaz. Yer boş qalanda səhifədə indiki şəkil və ya illüstrasiya göstərilir.',
    slot: {
      hero: { title: 'Ana səhifə — yuxarıdakı böyük şəkil', where: 'İllüstrasiyanın yerinə. Tövsiyə: 4:3 və ya kvadrat.' },
      workers: { title: 'Almaniyadakı işçilərimiz', where: '“Haqqımızda” səhifəsinin yuxarısında (kompüterdə görünür). Tövsiyə: 4:3.' },
      team: { title: 'Komandamız', where: '“Haqqımızda” səhifəsində, missiya bölməsinin yanında. Tövsiyə: 4:5, şaquli.' },
      handover: { title: 'Görüş və ya sənəd təhvili', where: '“Haqqımızda” səhifəsində, komanda bölməsinin üstündə. Tövsiyə: 21:9, enli.' },
      office: { title: 'Bakı ofisi', where: '“Əlaqə” səhifəsində, ofislərin üstündə. Tövsiyə: 16:9.' },
    },
    photo: 'Şəkil',
    alt: 'Şəkildə nə var?',
    altHint: 'Ekran oxuyucuları və Google üçün qısa təsvir. Məsələn: “Komandamız Bakı ofisində müştəri ilə görüşdə”.',
    person: 'Şəkildə tanınan insan var?',
    yes: 'Bəli',
    no: 'Xeyr',
    consent: 'Şəkildəki hər kəsin saytda dərc olunmağa razılıq verdiyini təsdiqləyirəm.',
    consentHint: 'Kimin və nə vaxt təsdiqlədiyi qeyd olunur. Razılıq geri götürülsə, şəkli silin və yadda saxlayın.',
    needUpload: '{{slot}}: şəkli “Yüklə” düyməsi ilə yükləyin (xarici link olmaz).',
    needAlt: '{{slot}}: şəkildə nə olduğunu yazın.',
    needPerson: '{{slot}}: şəkildə tanınan insan olub-olmadığını seçin.',
    needConsent: '{{slot}}: şəkildəki insanların razılığını təsdiqləyin.',
  },
};
type Copy = typeof az;

const de: Copy = {
  sitePhotos: {
    title: 'Website-Fotos (eigene Aufnahmen)',
    intro: 'Bitte nur eigene, echte Fotos hochladen: keine Stockfotos und keine künstlich erzeugten Bilder. Bleibt ein Platz leer, zeigt die Seite das bisherige Bild oder die Illustration.',
    slot: {
      hero: { title: 'Startseite – großes Bild oben', where: 'Anstelle der Illustration. Empfohlen: 4:3 oder quadratisch.' },
      workers: { title: 'Unsere Fachkräfte in Deutschland', where: 'Oben auf der Seite „Über uns“ (am Computer sichtbar). Empfohlen: 4:3.' },
      team: { title: 'Unser Team', where: 'Auf der Seite „Über uns“ neben der Mission. Empfohlen: 4:5, hochkant.' },
      handover: { title: 'Gespräch oder Dokumentenübergabe', where: 'Auf der Seite „Über uns“ über dem Team-Bereich. Empfohlen: 21:9, breit.' },
      office: { title: 'Büro in Baku', where: 'Auf der Seite „Kontakt“ über den Büros. Empfohlen: 16:9.' },
    },
    photo: 'Foto',
    alt: 'Was ist auf dem Foto zu sehen?',
    altHint: 'Kurze Beschreibung für Screenreader und Google. Zum Beispiel: „Unser Team im Gespräch mit einem Kunden im Büro in Baku“.',
    person: 'Ist eine erkennbare Person zu sehen?',
    yes: 'Ja',
    no: 'Nein',
    consent: 'Ich bestätige, dass alle abgebildeten Personen der Veröffentlichung auf der Website zugestimmt haben.',
    consentHint: 'Wer dies wann bestätigt hat, wird festgehalten. Bei einem Widerruf bitte das Foto entfernen und speichern.',
    needUpload: '{{slot}}: Bitte das Foto über „Hochladen“ einfügen (keine externen Links).',
    needAlt: '{{slot}}: Bitte beschreiben, was zu sehen ist.',
    needPerson: '{{slot}}: Bitte angeben, ob eine erkennbare Person zu sehen ist.',
    needConsent: '{{slot}}: Bitte die Einwilligung der abgebildeten Personen bestätigen.',
  },
};

const en: Copy = {
  sitePhotos: {
    title: 'Website photos (our own)',
    intro: 'Upload only real photos you took yourselves: no stock photos and no generated images. While a slot is empty the page keeps its current picture or illustration.',
    slot: {
      hero: { title: 'Home page – large picture at the top', where: 'Replaces the illustration. Recommended: 4:3 or square.' },
      workers: { title: 'Our workers in Germany', where: 'At the top of the “About us” page (shown on computers). Recommended: 4:3.' },
      team: { title: 'Our team', where: 'On the “About us” page next to the mission. Recommended: 4:5, upright.' },
      handover: { title: 'Meeting or document handover', where: 'On the “About us” page above the team section. Recommended: 21:9, wide.' },
      office: { title: 'Baku office', where: 'On the “Contact” page above the offices. Recommended: 16:9.' },
    },
    photo: 'Photo',
    alt: 'What does the photo show?',
    altHint: 'Short description for screen readers and Google. For example: “Our team meeting a client in the Baku office”.',
    person: 'Is a recognisable person shown?',
    yes: 'Yes',
    no: 'No',
    consent: 'I confirm that everyone shown agreed to the publication on the website.',
    consentHint: 'Who confirmed this and when is recorded. If consent is withdrawn, remove the photo and save.',
    needUpload: '{{slot}}: please add the photo with “Upload” (no external links).',
    needAlt: '{{slot}}: please describe what the photo shows.',
    needPerson: '{{slot}}: please say whether a recognisable person is shown.',
    needConsent: '{{slot}}: please confirm the consent of the people shown.',
  },
};

const ru: Copy = {
  sitePhotos: {
    title: 'Фотографии сайта (собственные)',
    intro: 'Загружайте только собственные настоящие фотографии: без стоковых и сгенерированных изображений. Пока место пустое, на странице остаётся текущее фото или иллюстрация.',
    slot: {
      hero: { title: 'Главная страница — большое фото вверху', where: 'Вместо иллюстрации. Рекомендуется 4:3 или квадрат.' },
      workers: { title: 'Наши работники в Германии', where: 'Вверху страницы «О нас» (видно на компьютере). Рекомендуется 4:3.' },
      team: { title: 'Наша команда', where: 'На странице «О нас» рядом с миссией. Рекомендуется 4:5, вертикально.' },
      handover: { title: 'Встреча или передача документов', where: 'На странице «О нас» над разделом о команде. Рекомендуется 21:9, широкое.' },
      office: { title: 'Офис в Баку', where: 'На странице «Контакты» над офисами. Рекомендуется 16:9.' },
    },
    photo: 'Фото',
    alt: 'Что изображено на фото?',
    altHint: 'Краткое описание для программ чтения с экрана и Google. Например: «Наша команда на встрече с клиентом в офисе в Баку».',
    person: 'На фото есть узнаваемый человек?',
    yes: 'Да',
    no: 'Нет',
    consent: 'Подтверждаю, что все изображённые люди согласились на публикацию на сайте.',
    consentHint: 'Записывается, кто и когда это подтвердил. Если согласие отозвано, удалите фото и сохраните.',
    needUpload: '{{slot}}: добавьте фото кнопкой «Загрузить» (без внешних ссылок).',
    needAlt: '{{slot}}: опишите, что изображено.',
    needPerson: '{{slot}}: укажите, есть ли на фото узнаваемый человек.',
    needConsent: '{{slot}}: подтвердите согласие изображённых людей.',
  },
};

const tr: Copy = {
  sitePhotos: {
    title: 'Site fotoğrafları (kendi çekimlerimiz)',
    intro: 'Yalnızca kendi çektiğiniz gerçek fotoğrafları yükleyin: stok veya yapay üretilmiş görsel olmaz. Yer boş kaldığında sayfada mevcut görsel veya illüstrasyon gösterilir.',
    slot: {
      hero: { title: 'Ana sayfa – üstteki büyük fotoğraf', where: 'İllüstrasyonun yerine. Öneri: 4:3 veya kare.' },
      workers: { title: 'Almanya’daki çalışanlarımız', where: '“Hakkımızda” sayfasının üstünde (bilgisayarda görünür). Öneri: 4:3.' },
      team: { title: 'Ekibimiz', where: '“Hakkımızda” sayfasında, misyon bölümünün yanında. Öneri: 4:5, dikey.' },
      handover: { title: 'Görüşme veya belge teslimi', where: '“Hakkımızda” sayfasında, ekip bölümünün üstünde. Öneri: 21:9, geniş.' },
      office: { title: 'Bakü ofisi', where: '“İletişim” sayfasında, ofislerin üstünde. Öneri: 16:9.' },
    },
    photo: 'Fotoğraf',
    alt: 'Fotoğrafta ne var?',
    altHint: 'Ekran okuyucular ve Google için kısa açıklama. Örneğin: “Ekibimiz Bakü ofisinde bir müşteriyle görüşüyor”.',
    person: 'Fotoğrafta tanınabilir bir kişi var mı?',
    yes: 'Evet',
    no: 'Hayır',
    consent: 'Fotoğraftaki herkesin sitede yayımlanmasına izin verdiğini onaylıyorum.',
    consentHint: 'Kimin ne zaman onayladığı kaydedilir. İzin geri alınırsa fotoğrafı silin ve kaydedin.',
    needUpload: '{{slot}}: fotoğrafı “Yükle” düğmesiyle ekleyin (harici bağlantı olmaz).',
    needAlt: '{{slot}}: fotoğrafta ne olduğunu yazın.',
    needPerson: '{{slot}}: tanınabilir bir kişi olup olmadığını seçin.',
    needConsent: '{{slot}}: fotoğraftaki kişilerin iznini onaylayın.',
  },
};

const uk: Copy = {
  sitePhotos: {
    title: 'Фотографії сайту (власні)',
    intro: 'Завантажуйте лише власні справжні фотографії: без стокових і згенерованих зображень. Поки місце порожнє, на сторінці залишається поточне фото або ілюстрація.',
    slot: {
      hero: { title: 'Головна сторінка — велике фото вгорі', where: 'Замість ілюстрації. Рекомендовано 4:3 або квадрат.' },
      workers: { title: 'Наші працівники в Німеччині', where: 'Угорі сторінки «Про нас» (видно на комп’ютері). Рекомендовано 4:3.' },
      team: { title: 'Наша команда', where: 'На сторінці «Про нас» поруч із місією. Рекомендовано 4:5, вертикально.' },
      handover: { title: 'Зустріч або передача документів', where: 'На сторінці «Про нас» над розділом про команду. Рекомендовано 21:9, широке.' },
      office: { title: 'Офіс у Баку', where: 'На сторінці «Контакти» над офісами. Рекомендовано 16:9.' },
    },
    photo: 'Фото',
    alt: 'Що зображено на фото?',
    altHint: 'Короткий опис для програм читання з екрана та Google. Наприклад: «Наша команда на зустрічі з клієнтом в офісі в Баку».',
    person: 'Чи є на фото людина, яку можна впізнати?',
    yes: 'Так',
    no: 'Ні',
    consent: 'Підтверджую, що всі зображені люди погодилися на публікацію на сайті.',
    consentHint: 'Записується, хто і коли це підтвердив. Якщо згоду відкликано, видаліть фото і збережіть.',
    needUpload: '{{slot}}: додайте фото кнопкою «Завантажити» (без зовнішніх посилань).',
    needAlt: '{{slot}}: опишіть, що зображено.',
    needPerson: '{{slot}}: вкажіть, чи є на фото людина, яку можна впізнати.',
    needConsent: '{{slot}}: підтвердьте згоду зображених людей.',
  },
};

export const pagesSitePhotos = { az, de, en, ru, tr, uk };
