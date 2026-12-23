/**
 * "Sizə uyğun iş" quiz (/job-match): six single-choice questions, then the open vacancies that fit. All six site
 * languages. Keys under jobMatch.*. Placeholders: {{n}} / {{total}} question counter, {{pct}} match, {{count}} places.
 */
interface Copy {
  heroTitle: string;
  heroSubtitle: string;
  start: string;
  progress: string;
  back: string;
  restart: string;
  loading: string;
  error: string;
  q: Record<'area' | 'experience' | 'german' | 'family' | 'region' | 'start', { title: string; options: Record<string, string> }>;
  result: {
    title: string;
    explain: string;
    match: string;
    places: string;
    openJob: string;
    noneTitle: string;
    noneText: string;
    ctaRegister: string;
    ctaPlan: string;
    allJobs: string;
    note: string;
    reasons: Record<string, string>;
  };
}

const az: Copy = {
  heroTitle: 'Sizə uyğun iş',
  heroSubtitle: '6 sual, təxminən 60 saniyə. Cavablarınıza görə aktiv vakansiyaları sıralayırıq. Qeydiyyat və şəxsi məlumat tələb olunmur.',
  start: 'Testə başla',
  progress: 'Sual {{n}} / {{total}}',
  back: 'Geri',
  restart: 'Yenidən başla',
  loading: 'Vakansiyalar axtarılır…',
  error: 'Nəticəni yükləmək alınmadı. Bir az sonra yenidən cəhd edin.',
  q: {
    area: {
      title: 'Hansı sahədə işləmək istəyirsiniz?',
      options: {
        'truck-driver': 'Yük maşını sürücüsü',
        courier: 'Kuryer',
        warehouse: 'Anbar / logistika',
        cook: 'Aşpaz',
        hospitality: 'Otel və restoran',
        nurse: 'Tibb bacısı / baxıcı',
        electrician: 'Elektrik',
        'construction-worker': 'Tikinti',
        agriculture: 'Kənd təsərrüfatı',
        any: 'Fərq etmir',
      },
    },
    experience: { title: 'Bu sahədə neçə il təcrübəniz var?', options: { none: 'Təcrübəm yoxdur', y1_2: '1–2 il', y3_5: '3–5 il', y6: '6 ildən çox' } },
    german: { title: 'Alman dili səviyyəniz necədir?', options: { none: 'Bilmirəm', A1: 'A1 (başlanğıc)', A2: 'A2', B1: 'B1', B2: 'B2 və yuxarı' } },
    family: { title: 'Almaniyaya kiminlə getmək istəyirsiniz?', options: { alone: 'Tək', family: 'Ailəmlə' } },
    region: { title: 'Harada işləmək istəyirsiniz?', options: { any: 'Fərq etmir' } },
    start: { title: 'İşə nə vaxt başlaya bilərsiniz?', options: { now: 'Dərhal', m3: '3 ay ərzində', m6: '6 ay ərzində', later: '6 aydan sonra' } },
  },
  result: {
    title: 'Sizə uyğun vakansiyalar',
    explain: 'Sıralama cavablarınıza görə hesablanır: sahə, alman dili, təcrübə, şəhər və ailə vəziyyəti. Bu, təxmini seçimdir, qərar işəgötürənin və səfirliyindir.',
    match: '{{pct}}% uyğunluq',
    places: 'Boş yer: {{count}}',
    openJob: 'Vakansiyaya bax',
    noneTitle: 'Hələ tam uyğun vakansiya yoxdur',
    noneText: 'Cavablarınızı dəyişib yenidən baxın və ya qeydiyyatdan keçin: uyğun vakansiya açılanda sizə xəbər verərik.',
    ctaRegister: 'Qeydiyyatdan keç',
    ctaPlan: 'Planıma bax',
    allJobs: 'Bütün vakansiyalar',
    note: 'Vakansiyalarda işəgötürənin adı göstərilmir. Müraciət etdikdən və müqavilə təsdiqləndikdən sonra onu kabinetinizdə görəcəksiniz.',
    reasons: {
      PROFESSION: 'Seçdiyiniz sahəyə uyğundur',
      GERMAN_OK: 'Alman dili səviyyəniz kifayətdir',
      GERMAN_GAP: 'Alman dilini bir qədər yaxşılaşdırmaq lazım ola bilər',
      EXPERIENCE_OK: 'Təcrübəniz tələbə uyğundur',
      EXPERIENCE_GAP: 'Daha çox təcrübə istənilir',
      REGION: 'Seçdiyiniz şəhərdədir',
      FAMILY_STABLE: 'Mövsümi deyil, ailə üçün sabit işdir',
      START_OK: 'Başlama vaxtınıza uyğundur',
    },
  },
};

const de: Copy = {
  heroTitle: 'Der passende Job für Sie',
  heroSubtitle: '6 Fragen, etwa 60 Sekunden. Wir sortieren die offenen Stellen nach Ihren Antworten. Ohne Anmeldung, ohne persönliche Daten.',
  start: 'Quiz starten',
  progress: 'Frage {{n}} / {{total}}',
  back: 'Zurück',
  restart: 'Neu starten',
  loading: 'Stellen werden gesucht …',
  error: 'Das Ergebnis konnte nicht geladen werden. Bitte versuchen Sie es gleich noch einmal.',
  q: {
    area: {
      title: 'In welchem Bereich möchten Sie arbeiten?',
      options: {
        'truck-driver': 'Berufskraftfahrer/in',
        courier: 'Kurier',
        warehouse: 'Lager / Logistik',
        cook: 'Koch / Köchin',
        hospitality: 'Hotel und Gastronomie',
        nurse: 'Pflege',
        electrician: 'Elektriker/in',
        'construction-worker': 'Bau',
        agriculture: 'Landwirtschaft',
        any: 'Egal',
      },
    },
    experience: { title: 'Wie viele Jahre Erfahrung haben Sie?', options: { none: 'Keine Erfahrung', y1_2: '1–2 Jahre', y3_5: '3–5 Jahre', y6: 'Mehr als 6 Jahre' } },
    german: { title: 'Wie gut ist Ihr Deutsch?', options: { none: 'Kein Deutsch', A1: 'A1 (Anfänger)', A2: 'A2', B1: 'B1', B2: 'B2 oder besser' } },
    family: { title: 'Mit wem möchten Sie nach Deutschland?', options: { alone: 'Allein', family: 'Mit Familie' } },
    region: { title: 'Wo möchten Sie arbeiten?', options: { any: 'Egal' } },
    start: { title: 'Wann können Sie anfangen?', options: { now: 'Sofort', m3: 'In 3 Monaten', m6: 'In 6 Monaten', later: 'Später als 6 Monate' } },
  },
  result: {
    title: 'Diese Stellen passen zu Ihnen',
    explain: 'Die Reihenfolge ergibt sich aus Ihren Antworten: Bereich, Deutsch, Erfahrung, Ort und Familie. Das ist eine Orientierung; entscheiden tun der Arbeitgeber und die Botschaft.',
    match: '{{pct}} % Übereinstimmung',
    places: 'Freie Plätze: {{count}}',
    openJob: 'Stelle ansehen',
    noneTitle: 'Noch keine passende Stelle',
    noneText: 'Ändern Sie Ihre Antworten oder registrieren Sie sich: Wir melden uns, wenn eine passende Stelle frei wird.',
    ctaRegister: 'Jetzt registrieren',
    ctaPlan: 'Meinen Plan ansehen',
    allJobs: 'Alle Stellen',
    note: 'Der Arbeitgeber wird in den Stellen nicht genannt. Sie sehen ihn in Ihrem Bereich, sobald Sie sich beworben haben und der Vertrag bestätigt ist.',
    reasons: {
      PROFESSION: 'Passt zu Ihrem Bereich',
      GERMAN_OK: 'Ihr Deutsch reicht aus',
      GERMAN_GAP: 'Ihr Deutsch sollte noch etwas besser werden',
      EXPERIENCE_OK: 'Ihre Erfahrung passt zur Anforderung',
      EXPERIENCE_GAP: 'Gefragt ist mehr Erfahrung',
      REGION: 'Liegt in Ihrer Wunschstadt',
      FAMILY_STABLE: 'Keine Saisonarbeit, stabil für die Familie',
      START_OK: 'Passt zu Ihrem Starttermin',
    },
  },
};

const en: Copy = {
  heroTitle: 'Jobs that fit you',
  heroSubtitle: '6 questions, about 60 seconds. We sort the open jobs by your answers. No sign-up, no personal data.',
  start: 'Start the quiz',
  progress: 'Question {{n}} / {{total}}',
  back: 'Back',
  restart: 'Start over',
  loading: 'Looking for jobs…',
  error: 'The result could not be loaded. Please try again in a moment.',
  q: {
    area: {
      title: 'Which field do you want to work in?',
      options: {
        'truck-driver': 'Truck driver',
        courier: 'Courier',
        warehouse: 'Warehouse / logistics',
        cook: 'Cook',
        hospitality: 'Hotel and restaurant',
        nurse: 'Nursing / care',
        electrician: 'Electrician',
        'construction-worker': 'Construction',
        agriculture: 'Agriculture',
        any: 'Any',
      },
    },
    experience: { title: 'How many years of experience do you have?', options: { none: 'None', y1_2: '1–2 years', y3_5: '3–5 years', y6: 'More than 6 years' } },
    german: { title: 'How good is your German?', options: { none: 'None', A1: 'A1 (beginner)', A2: 'A2', B1: 'B1', B2: 'B2 or better' } },
    family: { title: 'Who will you go to Germany with?', options: { alone: 'Alone', family: 'With my family' } },
    region: { title: 'Where do you want to work?', options: { any: 'Anywhere' } },
    start: { title: 'When can you start?', options: { now: 'Right away', m3: 'Within 3 months', m6: 'Within 6 months', later: 'Later than 6 months' } },
  },
  result: {
    title: 'Jobs that fit you',
    explain: 'The order comes from your answers: field, German, experience, city and family. It is a guide; the employer and the embassy decide.',
    match: '{{pct}}% match',
    places: 'Free places: {{count}}',
    openJob: 'View the job',
    noneTitle: 'No matching job yet',
    noneText: 'Change your answers or register: we will tell you when a matching job opens.',
    ctaRegister: 'Register',
    ctaPlan: 'See my plan',
    allJobs: 'All jobs',
    note: 'The employer is not named in the job ads. You will see it in your account after you apply and the contract is approved.',
    reasons: {
      PROFESSION: 'Matches your field',
      GERMAN_OK: 'Your German is enough',
      GERMAN_GAP: 'Your German may need to improve a little',
      EXPERIENCE_OK: 'Your experience meets the requirement',
      EXPERIENCE_GAP: 'More experience is asked for',
      REGION: 'In the city you chose',
      FAMILY_STABLE: 'Not seasonal, a steady job for a family',
      START_OK: 'Fits your start date',
    },
  },
};

const ru: Copy = {
  heroTitle: 'Работа, которая вам подходит',
  heroSubtitle: '6 вопросов, около 60 секунд. Мы сортируем открытые вакансии по вашим ответам. Без регистрации и личных данных.',
  start: 'Начать тест',
  progress: 'Вопрос {{n}} / {{total}}',
  back: 'Назад',
  restart: 'Начать заново',
  loading: 'Ищем вакансии…',
  error: 'Не удалось загрузить результат. Попробуйте ещё раз чуть позже.',
  q: {
    area: {
      title: 'В какой сфере вы хотите работать?',
      options: {
        'truck-driver': 'Водитель грузовика',
        courier: 'Курьер',
        warehouse: 'Склад / логистика',
        cook: 'Повар',
        hospitality: 'Отель и ресторан',
        nurse: 'Медсестра / уход',
        electrician: 'Электрик',
        'construction-worker': 'Строительство',
        agriculture: 'Сельское хозяйство',
        any: 'Не важно',
      },
    },
    experience: { title: 'Сколько лет опыта у вас есть?', options: { none: 'Нет опыта', y1_2: '1–2 года', y3_5: '3–5 лет', y6: 'Более 6 лет' } },
    german: { title: 'Как у вас с немецким?', options: { none: 'Не знаю', A1: 'A1 (начальный)', A2: 'A2', B1: 'B1', B2: 'B2 и выше' } },
    family: { title: 'С кем вы поедете в Германию?', options: { alone: 'Один / одна', family: 'С семьёй' } },
    region: { title: 'Где вы хотите работать?', options: { any: 'Не важно' } },
    start: { title: 'Когда вы можете приступить к работе?', options: { now: 'Сразу', m3: 'В течение 3 месяцев', m6: 'В течение 6 месяцев', later: 'Позже чем через 6 месяцев' } },
  },
  result: {
    title: 'Вакансии, которые вам подходят',
    explain: 'Порядок зависит от ваших ответов: сфера, немецкий, опыт, город и семья. Это ориентир; решают работодатель и посольство.',
    match: 'Совпадение {{pct}}%',
    places: 'Свободных мест: {{count}}',
    openJob: 'Открыть вакансию',
    noneTitle: 'Подходящих вакансий пока нет',
    noneText: 'Измените ответы или зарегистрируйтесь: мы сообщим, когда появится подходящая вакансия.',
    ctaRegister: 'Зарегистрироваться',
    ctaPlan: 'Мой план',
    allJobs: 'Все вакансии',
    note: 'Работодатель в вакансиях не указан. Вы увидите его в кабинете после отклика и утверждения договора.',
    reasons: {
      PROFESSION: 'Подходит вашей сфере',
      GERMAN_OK: 'Вашего немецкого достаточно',
      GERMAN_GAP: 'Немецкий нужно немного подтянуть',
      EXPERIENCE_OK: 'Ваш опыт соответствует требованию',
      EXPERIENCE_GAP: 'Требуется больше опыта',
      REGION: 'В выбранном вами городе',
      FAMILY_STABLE: 'Не сезонная, стабильная работа для семьи',
      START_OK: 'Подходит по сроку начала',
    },
  },
};

const tr: Copy = {
  heroTitle: 'Sana uygun iş',
  heroSubtitle: '6 soru, yaklaşık 60 saniye. Açık ilanları cevaplarına göre sıralıyoruz. Kayıt ve kişisel veri gerekmez.',
  start: 'Teste başla',
  progress: 'Soru {{n}} / {{total}}',
  back: 'Geri',
  restart: 'Yeniden başla',
  loading: 'İlanlar aranıyor…',
  error: 'Sonuç yüklenemedi. Biraz sonra tekrar dene.',
  q: {
    area: {
      title: 'Hangi alanda çalışmak istiyorsun?',
      options: {
        'truck-driver': 'Tır şoförü',
        courier: 'Kurye',
        warehouse: 'Depo / lojistik',
        cook: 'Aşçı',
        hospitality: 'Otel ve restoran',
        nurse: 'Hemşire / bakım',
        electrician: 'Elektrikçi',
        'construction-worker': 'İnşaat',
        agriculture: 'Tarım',
        any: 'Fark etmez',
      },
    },
    experience: { title: 'Kaç yıllık deneyimin var?', options: { none: 'Deneyimim yok', y1_2: '1–2 yıl', y3_5: '3–5 yıl', y6: '6 yıldan fazla' } },
    german: { title: 'Almancan nasıl?', options: { none: 'Bilmiyorum', A1: 'A1 (başlangıç)', A2: 'A2', B1: 'B1', B2: 'B2 ve üzeri' } },
    family: { title: 'Almanya’ya kiminle gideceksin?', options: { alone: 'Yalnız', family: 'Ailemle' } },
    region: { title: 'Nerede çalışmak istiyorsun?', options: { any: 'Fark etmez' } },
    start: { title: 'İşe ne zaman başlayabilirsin?', options: { now: 'Hemen', m3: '3 ay içinde', m6: '6 ay içinde', later: '6 aydan sonra' } },
  },
  result: {
    title: 'Sana uygun ilanlar',
    explain: 'Sıralama cevaplarına göre yapılır: alan, Almanca, deneyim, şehir ve aile. Bu bir yönlendirmedir; karar işverenin ve büyükelçiliğindir.',
    match: '%{{pct}} uyum',
    places: 'Boş yer: {{count}}',
    openJob: 'İlana bak',
    noneTitle: 'Henüz uygun ilan yok',
    noneText: 'Cevaplarını değiştir ya da kayıt ol: uygun bir ilan açılınca haber veririz.',
    ctaRegister: 'Kayıt ol',
    ctaPlan: 'Planıma bak',
    allJobs: 'Tüm ilanlar',
    note: 'İlanlarda işverenin adı yazmaz. Başvurup sözleşme onaylandıktan sonra hesabında görürsün.',
    reasons: {
      PROFESSION: 'Seçtiğin alana uygun',
      GERMAN_OK: 'Almancan yeterli',
      GERMAN_GAP: 'Almancanı biraz geliştirmen gerekebilir',
      EXPERIENCE_OK: 'Deneyimin şarta uygun',
      EXPERIENCE_GAP: 'Daha fazla deneyim isteniyor',
      REGION: 'Seçtiğin şehirde',
      FAMILY_STABLE: 'Sezonluk değil, aile için sabit iş',
      START_OK: 'Başlangıç tarihine uygun',
    },
  },
};

const uk: Copy = {
  heroTitle: 'Робота, яка вам підходить',
  heroSubtitle: '6 запитань, близько 60 секунд. Ми сортуємо відкриті вакансії за вашими відповідями. Без реєстрації та особистих даних.',
  start: 'Почати тест',
  progress: 'Запитання {{n}} / {{total}}',
  back: 'Назад',
  restart: 'Почати спочатку',
  loading: 'Шукаємо вакансії…',
  error: 'Не вдалося завантажити результат. Спробуйте ще раз трохи пізніше.',
  q: {
    area: {
      title: 'У якій сфері ви хочете працювати?',
      options: {
        'truck-driver': 'Водій вантажівки',
        courier: 'Кур’єр',
        warehouse: 'Склад / логістика',
        cook: 'Кухар',
        hospitality: 'Готель і ресторан',
        nurse: 'Медсестра / догляд',
        electrician: 'Електрик',
        'construction-worker': 'Будівництво',
        agriculture: 'Сільське господарство',
        any: 'Не важливо',
      },
    },
    experience: { title: 'Скільки років досвіду у вас є?', options: { none: 'Немає досвіду', y1_2: '1–2 роки', y3_5: '3–5 років', y6: 'Понад 6 років' } },
    german: { title: 'Яка у вас німецька?', options: { none: 'Не знаю', A1: 'A1 (початковий)', A2: 'A2', B1: 'B1', B2: 'B2 і вище' } },
    family: { title: 'З ким ви поїдете до Німеччини?', options: { alone: 'Сам / сама', family: 'З родиною' } },
    region: { title: 'Де ви хочете працювати?', options: { any: 'Не важливо' } },
    start: { title: 'Коли ви можете почати?', options: { now: 'Одразу', m3: 'Протягом 3 місяців', m6: 'Протягом 6 місяців', later: 'Пізніше ніж через 6 місяців' } },
  },
  result: {
    title: 'Вакансії, які вам підходять',
    explain: 'Порядок залежить від ваших відповідей: сфера, німецька, досвід, місто й сім’я. Це орієнтир; вирішують роботодавець і посольство.',
    match: 'Збіг {{pct}}%',
    places: 'Вільних місць: {{count}}',
    openJob: 'Відкрити вакансію',
    noneTitle: 'Відповідних вакансій поки немає',
    noneText: 'Змініть відповіді або зареєструйтеся: ми повідомимо, коли з’явиться відповідна вакансія.',
    ctaRegister: 'Зареєструватися',
    ctaPlan: 'Мій план',
    allJobs: 'Усі вакансії',
    note: 'Роботодавця у вакансіях не названо. Ви побачите його в кабінеті після відгуку та затвердження договору.',
    reasons: {
      PROFESSION: 'Підходить вашій сфері',
      GERMAN_OK: 'Вашої німецької достатньо',
      GERMAN_GAP: 'Німецьку треба трохи підтягнути',
      EXPERIENCE_OK: 'Ваш досвід відповідає вимозі',
      EXPERIENCE_GAP: 'Потрібно більше досвіду',
      REGION: 'У вибраному вами місті',
      FAMILY_STABLE: 'Не сезонна, стабільна робота для родини',
      START_OK: 'Підходить за строком початку',
    },
  },
};

export const pagesJobMatch = { az: { jobMatch: az }, de: { jobMatch: de }, en: { jobMatch: en }, ru: { jobMatch: ru }, tr: { jobMatch: tr }, uk: { jobMatch: uk } };
