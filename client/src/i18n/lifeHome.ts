/**
 * Home / about pieces of "Life in Germany": the Baku → Germany scroll journey and the live numbers board.
 * Small on purpose (ships with the home page chunk). Registered with registerCopy(lifeHomeCopy). Keys under life.*.
 */

const az = {
  life: {
    journey: {
      eyebrow: 'Bakıdan Almaniyaya',
      title: 'Sənədlərdən Almaniyaya gəlişə qədər',
      subtitle: 'Beş əsas addım — hər birində yanınızdayıq.',
      baku: 'Bakı',
      germany: 'Almaniya',
      aria: 'Bakıdan Almaniyaya yol: sənədlər, müqavilə, səfirlik, viza, gəliş',
      cta: 'Almaniyada həyatınız necə olacaq? Simulyatoru açın',
      quizCta: 'Sizə hansı iş uyğundur? 60 saniyəlik test',
      steps: [
        { title: 'Sənədlər', text: 'Sənəd siyahısını birlikdə hazırlayır və yoxlayırıq.' },
        { title: 'Müqavilə', text: 'Əmək müqaviləsi imzalanır və təsdiqlənir.' },
        { title: 'Səfirlik', text: 'Səfirlik sənədlərini biz hazırlayırıq; müraciəti Siz edirsiniz.' },
        { title: 'Viza', text: 'Qərarı səfirlik verir; vəziyyəti kabinetinizdə izləyirsiniz.' },
        { title: 'Gəliş', text: 'Almaniyaya gəlirsiniz və yeni işinizə başlayırsınız.' },
      ],
    },
    live: {
      eyebrow: 'Canlı rəqəmlər',
      title: 'Bu ay Triad Vision ilə',
      titlePrevious: 'Keçən ay Triad Vision ilə',
      visas: 'viza verildi',
      arrivals: 'nəfər Almaniyaya gəldi',
      professions: 'Ən çox peşələr',
      cities: 'Ən çox şəhərlər',
      note: 'Anonim və ümumiləşdirilmiş məlumat; {{n}} nəfərdən az olan rəqəmlər göstərilmir. Saatda bir yenilənir.',
    },
  },
};

type Copy = typeof az;

const de: Copy = {
  life: {
    journey: {
      eyebrow: 'Von Baku nach Deutschland',
      title: 'Von den Unterlagen bis zur Ankunft',
      subtitle: 'Fünf große Schritte — bei jedem sind wir an Ihrer Seite.',
      baku: 'Baku',
      germany: 'Deutschland',
      aria: 'Weg von Baku nach Deutschland: Unterlagen, Vertrag, Botschaft, Visum, Ankunft',
      cta: 'Wie wird Ihr Leben in Deutschland? Zum Simulator',
      quizCta: 'Welcher Job passt zu Ihnen? 60-Sekunden-Quiz',
      steps: [
        { title: 'Unterlagen', text: 'Wir stellen die Dokumentenliste mit Ihnen zusammen und prüfen sie.' },
        { title: 'Vertrag', text: 'Der Arbeitsvertrag wird unterschrieben und bestätigt.' },
        { title: 'Botschaft', text: 'Wir bereiten die Botschaftsunterlagen vor; den Antrag stellen Sie selbst.' },
        { title: 'Visum', text: 'Die Botschaft entscheidet; den Stand sehen Sie in Ihrem Bereich.' },
        { title: 'Ankunft', text: 'Sie reisen nach Deutschland und beginnen Ihre neue Arbeit.' },
      ],
    },
    live: {
      eyebrow: 'Live-Zahlen',
      title: 'Diesen Monat mit Triad Vision',
      titlePrevious: 'Letzten Monat mit Triad Vision',
      visas: 'Visa erteilt',
      arrivals: 'Menschen in Deutschland angekommen',
      professions: 'Häufigste Berufe',
      cities: 'Häufigste Städte',
      note: 'Anonym und zusammengefasst; Werte unter {{n}} werden nicht gezeigt. Stündlich aktualisiert.',
    },
  },
};

const en: Copy = {
  life: {
    journey: {
      eyebrow: 'From Baku to Germany',
      title: 'From your documents to your arrival',
      subtitle: 'Five big steps — we are at your side for each one.',
      baku: 'Baku',
      germany: 'Germany',
      aria: 'The way from Baku to Germany: documents, contract, embassy, visa, arrival',
      cta: 'What will life in Germany look like? Open the simulator',
      quizCta: 'Which job fits you? 60-second quiz',
      steps: [
        { title: 'Documents', text: 'We put the document list together with you and check it.' },
        { title: 'Contract', text: 'The employment contract is signed and approved.' },
        { title: 'Embassy', text: 'We prepare the embassy documents; you submit the application.' },
        { title: 'Visa', text: 'The embassy decides; you follow the status in your account.' },
        { title: 'Arrival', text: 'You travel to Germany and start your new job.' },
      ],
    },
    live: {
      eyebrow: 'Live numbers',
      title: 'This month with Triad Vision',
      titlePrevious: 'Last month with Triad Vision',
      visas: 'visas granted',
      arrivals: 'people arrived in Germany',
      professions: 'Top professions',
      cities: 'Top cities',
      note: 'Anonymous and aggregated; figures below {{n}} are not shown. Updated hourly.',
    },
  },
};

const ru: Copy = {
  life: {
    journey: {
      eyebrow: 'Из Баку в Германию',
      title: 'От документов до приезда',
      subtitle: 'Пять главных шагов — на каждом мы рядом с вами.',
      baku: 'Баку',
      germany: 'Германия',
      aria: 'Путь из Баку в Германию: документы, договор, посольство, виза, прибытие',
      cta: 'Какой будет жизнь в Германии? Открыть симулятор',
      quizCta: 'Какая работа вам подходит? Тест за 60 секунд',
      steps: [
        { title: 'Документы', text: 'Мы вместе составляем список документов и проверяем его.' },
        { title: 'Договор', text: 'Трудовой договор подписывается и утверждается.' },
        { title: 'Посольство', text: 'Мы готовим документы для посольства; заявление подаёте вы.' },
        { title: 'Виза', text: 'Решение принимает посольство; статус вы видите в кабинете.' },
        { title: 'Прибытие', text: 'Вы приезжаете в Германию и начинаете новую работу.' },
      ],
    },
    live: {
      eyebrow: 'Живые цифры',
      title: 'В этом месяце с Triad Vision',
      titlePrevious: 'В прошлом месяце с Triad Vision',
      visas: 'виз получено',
      arrivals: 'человек приехали в Германию',
      professions: 'Чаще всего профессии',
      cities: 'Чаще всего города',
      note: 'Анонимно и в обобщённом виде; цифры меньше {{n}} не показываются. Обновляется раз в час.',
    },
  },
};

const tr: Copy = {
  life: {
    journey: {
      eyebrow: 'Bakü’den Almanya’ya',
      title: 'Belgelerden varışa kadar',
      subtitle: 'Beş büyük adım — her birinde yanınızdayız.',
      baku: 'Bakü',
      germany: 'Almanya',
      aria: 'Bakü’den Almanya’ya yol: belgeler, sözleşme, büyükelçilik, vize, varış',
      cta: 'Almanya’da hayat nasıl olacak? Simülatörü açın',
      quizCta: 'Hangi iş size uygun? 60 saniyelik test',
      steps: [
        { title: 'Belgeler', text: 'Belge listesini birlikte hazırlar ve kontrol ederiz.' },
        { title: 'Sözleşme', text: 'İş sözleşmesi imzalanır ve onaylanır.' },
        { title: 'Büyükelçilik', text: 'Büyükelçilik belgelerini biz hazırlarız; başvuruyu siz yaparsınız.' },
        { title: 'Vize', text: 'Kararı büyükelçilik verir; durumu hesabınızdan izlersiniz.' },
        { title: 'Varış', text: 'Almanya’ya gelir ve yeni işinize başlarsınız.' },
      ],
    },
    live: {
      eyebrow: 'Canlı rakamlar',
      title: 'Bu ay Triad Vision ile',
      titlePrevious: 'Geçen ay Triad Vision ile',
      visas: 'vize verildi',
      arrivals: 'kişi Almanya’ya geldi',
      professions: 'En çok meslekler',
      cities: 'En çok şehirler',
      note: 'Anonim ve toplu veriler; {{n}} altındaki rakamlar gösterilmez. Saatte bir güncellenir.',
    },
  },
};

const uk: Copy = {
  life: {
    journey: {
      eyebrow: 'З Баку до Німеччини',
      title: 'Від документів до приїзду',
      subtitle: 'П’ять головних кроків — на кожному ми поруч із вами.',
      baku: 'Баку',
      germany: 'Німеччина',
      aria: 'Шлях із Баку до Німеччини: документи, договір, посольство, віза, прибуття',
      cta: 'Яким буде життя в Німеччині? Відкрити симулятор',
      quizCta: 'Яка робота вам підходить? Тест за 60 секунд',
      steps: [
        { title: 'Документи', text: 'Ми разом складаємо список документів і перевіряємо його.' },
        { title: 'Договір', text: 'Трудовий договір підписується й затверджується.' },
        { title: 'Посольство', text: 'Ми готуємо документи для посольства; заяву подаєте ви.' },
        { title: 'Віза', text: 'Рішення ухвалює посольство; статус ви бачите в кабінеті.' },
        { title: 'Прибуття', text: 'Ви приїжджаєте до Німеччини й починаєте нову роботу.' },
      ],
    },
    live: {
      eyebrow: 'Живі цифри',
      title: 'Цього місяця з Triad Vision',
      titlePrevious: 'Минулого місяця з Triad Vision',
      visas: 'віз видано',
      arrivals: 'людей приїхали до Німеччини',
      professions: 'Найчастіші професії',
      cities: 'Найчастіші міста',
      note: 'Анонімно й узагальнено; цифри менші за {{n}} не показуються. Оновлюється щогодини.',
    },
  },
};


export const lifeHomeCopy = { az, de, en, ru, tr, uk };
