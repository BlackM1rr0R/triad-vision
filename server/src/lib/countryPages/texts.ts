import type { CountryPageLocale } from './data.js';

/**
 * Copy of the "International candidates" pages (English primary, German, Russian). `{country}` / `{inCountry}` are
 * replaced per page. Facts only from the official German sources (Federal Foreign Office, Make it in Germany,
 * anerkennung-in-deutschland.de); where rules differ by person or mission the text stays general and says that the
 * mission decides. Business rules: we prepare documents, the candidate applies, the embassy decides; no guaranteed
 * jobs or visas; we do not book embassy appointments, translate or legalise documents.
 */

export interface Section {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface CountryCopy {
  hub: { title: string; description: string; h1: string; intro: string; choose: string; nav: string };
  page: { title: string; description: string; h1: string; intro: string };
  labels: {
    missions: string;
    embassy: string;
    consulate: string;
    timeZone: string;
    passport: string;
    sources: string;
    faq: string;
    asOf: string;
    otherCountries: string;
    register: string;
    jobs: string;
    blueCard: string;
    disclaimer: string;
  };
  missionsIntro: string;
  sections: Section[];
  faq: { q: string; a: string }[];
}

const en: CountryCopy = {
  hub: {
    title: 'Work in Germany: international candidates',
    description: 'Work visa for Germany from Pakistan, India, Nigeria, Bangladesh, Egypt, the Philippines or Kenya: missions, recognition, language, timelines.',
    h1: 'International candidates',
    intro:
      'We place skilled workers with German employers. Besides candidates from Azerbaijan we work with applicants from the countries below. Each page explains the German work-visa path for that country: the responsible German mission, recognition of your qualification, language, documents and realistic timelines.',
    choose: 'Choose your country',
    nav: 'International candidates',
  },
  page: {
    title: 'Work visa for Germany: {country}',
    description: 'German work visa {inCountry}: responsible German missions, recognition (Anerkennung), language, documents and realistic timelines.',
    h1: 'Working in Germany: the visa path for candidates {inCountry}',
    intro:
      'This page sums up what candidates {inCountry} need to know before applying for a German work visa. It is general information from official German sources, not legal advice: the German mission decides on every application.',
  },
  labels: {
    missions: 'German missions {inCountry}',
    embassy: 'German Embassy',
    consulate: 'German Consulate General',
    timeZone: 'Local time zone',
    passport: 'Passport number format in our forms (example)',
    sources: 'Official sources',
    faq: 'Frequently asked questions',
    asOf: 'Facts checked',
    otherCountries: 'Other countries',
    register: 'Create your free account',
    jobs: 'See open vacancies',
    blueCard: 'Check the EU Blue Card salary',
    disclaimer: 'We do not guarantee a job or a visa. We prepare and check your documents; you submit the application yourself and the German mission decides.',
  },
  missionsIntro: 'You apply for a national (D) visa in person at the German mission responsible for your place of residence. Appointment procedures, waiting times and checklists differ by mission — always follow the mission’s own website.',
  sections: [
    {
      id: 'routes',
      heading: 'Which visa routes exist',
      paragraphs: ['German immigration law offers several routes for skilled workers from outside the EU. Which one fits depends on your qualification, your job offer and your salary:'],
      bullets: [
        'Skilled worker with a recognised qualification (vocational training or university degree) and a job offer in Germany.',
        'EU Blue Card: university degree and a job with a minimum salary that is set every year.',
        'Experience-based route: a vocational qualification recognised in your country, at least two years of work experience and a job offer with a minimum salary or a collectively bound employer.',
        'Opportunity Card (Chancenkarte): up to one year in Germany to look for a job, based on a points system.',
        'Vocational training (Ausbildung) in a German company.',
      ],
    },
    {
      id: 'recognition',
      heading: 'Recognition of your qualification (Anerkennung)',
      paragraphs: [
        'For most routes your foreign qualification must be recognised as equivalent to a German one, or — for university degrees — be comparable. The “Recognition Finder” at anerkennung-in-deutschland.de shows which authority is responsible for your profession.',
        'University degrees can be checked in the anabin database; if your degree is not listed, the Central Office for Foreign Education (ZAB) issues a statement of comparability. Regulated professions such as nursing need full recognition before you may work in them; a recognition partnership with your employer is possible in some cases.',
      ],
    },
    {
      id: 'language',
      heading: 'Language requirements',
      paragraphs: [
        'There is no single German level for every visa. Employers usually expect German, nursing and other regulated professions typically require B1–B2 for recognition, vocational training usually B1. The Opportunity Card requires at least basic German (A1) or English at B2. Certificates should come from recognised providers such as Goethe-Institut, telc, ÖSD or TestDaF.',
      ],
    },
    {
      id: 'documents',
      heading: 'Typical documents',
      paragraphs: ['The binding list is the checklist of your German mission. It usually includes:'],
      bullets: [
        'A valid passport and biometric photos',
        'The completed national visa application',
        'Employment contract or binding job offer from the German employer',
        'Diplomas, certificates and the recognition notice or ZAB statement',
        'CV and proof of work experience',
        'Proof of health insurance',
        'The visa fee (currently 75 euros for a national visa)',
      ],
    },
    {
      id: 'timeline',
      heading: 'Realistic timelines',
      paragraphs: [
        'Plan several months from the first step to entry. Recognition takes time once your file is complete; waiting times for visa appointments vary by mission and can be long; visa processing usually takes several weeks, longer when the Federal Employment Agency must approve the job. Your employer can apply for the fast-track procedure for skilled workers (§ 81a Residence Act) at the foreigners’ authority in Germany, which can shorten the visa stage.',
      ],
    },
    {
      id: 'help',
      heading: 'How Triad Vision helps',
      paragraphs: [
        'We match you with German employers when an open vacancy fits your profile, prepare and check your documents and explain every step in your online cabinet. You book your appointment and submit your application yourself; the German mission decides. We do not translate or legalise documents and do not book embassy appointments.',
      ],
    },
  ],
  faq: [
    { q: 'Where do I apply for a German work visa {inCountry}?', a: 'At the German mission responsible for your place of residence {inCountry}. The list of missions is on this page; the mission’s website shows how to get an appointment.' },
    { q: 'Do I need German for a work visa?', a: 'It depends on the route and the job. Many employers expect German, regulated professions usually need B1–B2, and the Opportunity Card needs German A1 or English B2. The German mission checks the requirements of your visa type.' },
    { q: 'How long does the process take?', a: 'Usually several months: recognition, the visa appointment and processing each take time and differ by mission. The fast-track procedure through your employer can shorten the visa stage. Nobody can promise a fixed date.' },
    { q: 'Does Triad Vision guarantee a job or a visa?', a: 'No. We prepare and check your documents and present you to employers when a vacancy fits. You apply yourself and the German mission decides.' },
  ],
};

const de: CountryCopy = {
  hub: {
    title: 'Arbeiten in Deutschland: internationale Bewerber',
    description: 'Arbeitsvisum für Deutschland aus Pakistan, Indien, Nigeria, Bangladesch, Ägypten, den Philippinen oder Kenia: Vertretungen, Anerkennung, Sprache.',
    h1: 'Internationale Bewerber',
    intro:
      'Wir vermitteln Fachkräfte an deutsche Arbeitgeber. Neben Bewerbern aus Aserbaidschan arbeiten wir mit Bewerbern aus den folgenden Ländern. Jede Seite erklärt den Weg zum deutschen Arbeitsvisum: zuständige Vertretung, Anerkennung, Sprache, Unterlagen und realistische Zeiten.',
    choose: 'Land wählen',
    nav: 'Internationale Bewerber',
  },
  page: {
    title: 'Arbeitsvisum für Deutschland: {country}',
    description: 'Deutsches Arbeitsvisum {inCountry}: zuständige Vertretungen, Anerkennung, Sprache, Unterlagen und realistische Bearbeitungszeiten.',
    h1: 'Arbeiten in Deutschland: der Visumweg für Bewerber {inCountry}',
    intro:
      'Diese Seite fasst zusammen, was Bewerber {inCountry} vor dem Antrag auf ein deutsches Arbeitsvisum wissen sollten. Es sind allgemeine Informationen aus amtlichen Quellen, keine Rechtsberatung: Über jeden Antrag entscheidet die deutsche Auslandsvertretung.',
  },
  labels: {
    missions: 'Deutsche Vertretungen {inCountry}',
    embassy: 'Deutsche Botschaft',
    consulate: 'Deutsches Generalkonsulat',
    timeZone: 'Ortszeit',
    passport: 'Passnummer in unseren Formularen (Beispiel)',
    sources: 'Amtliche Quellen',
    faq: 'Häufige Fragen',
    asOf: 'Stand der Angaben',
    otherCountries: 'Weitere Länder',
    register: 'Kostenloses Konto anlegen',
    jobs: 'Offene Stellen ansehen',
    blueCard: 'Gehalt für die Blaue Karte prüfen',
    disclaimer: 'Wir garantieren weder eine Stelle noch ein Visum. Wir bereiten Ihre Unterlagen vor und prüfen sie; den Antrag stellen Sie selbst, die deutsche Vertretung entscheidet.',
  },
  missionsIntro: 'Ein nationales Visum (D) beantragen Sie persönlich bei der für Ihren Wohnort zuständigen deutschen Vertretung. Terminverfahren, Wartezeiten und Checklisten unterscheiden sich — maßgeblich ist immer die Website der Vertretung.',
  sections: [
    {
      id: 'routes',
      heading: 'Welche Visumwege es gibt',
      paragraphs: ['Das deutsche Aufenthaltsrecht kennt mehrere Wege für Fachkräfte aus Drittstaaten. Welcher passt, hängt von Qualifikation, Arbeitsangebot und Gehalt ab:'],
      bullets: [
        'Fachkraft mit anerkannter Berufsausbildung oder anerkanntem Studium und Arbeitsangebot in Deutschland.',
        'Blaue Karte EU: Hochschulabschluss und eine Stelle mit jährlich festgelegtem Mindestgehalt.',
        'Erfahrungssäule: im Herkunftsland staatlich anerkannter Berufsabschluss, mindestens zwei Jahre Berufserfahrung und ein Angebot mit Mindestgehalt oder bei einem tarifgebundenen Arbeitgeber.',
        'Chancenkarte: bis zu ein Jahr Arbeitssuche in Deutschland nach einem Punktesystem.',
        'Berufsausbildung (Ausbildung) in einem deutschen Betrieb.',
      ],
    },
    {
      id: 'recognition',
      heading: 'Anerkennung Ihrer Qualifikation',
      paragraphs: [
        'Für die meisten Wege muss Ihr ausländischer Abschluss als gleichwertig anerkannt oder — bei Hochschulabschlüssen — vergleichbar sein. Der „Anerkennungs-Finder“ auf anerkennung-in-deutschland.de zeigt die zuständige Stelle für Ihren Beruf.',
        'Hochschulabschlüsse lassen sich in der Datenbank anabin prüfen; fehlt Ihr Abschluss dort, stellt die ZAB eine Zeugnisbewertung aus. Reglementierte Berufe wie die Pflege brauchen die volle Anerkennung vor der Berufsausübung; in manchen Fällen ist eine Anerkennungspartnerschaft mit dem Arbeitgeber möglich.',
      ],
    },
    {
      id: 'language',
      heading: 'Sprachanforderungen',
      paragraphs: [
        'Es gibt kein einheitliches Deutschniveau für alle Visa. Arbeitgeber erwarten meist Deutsch, Pflege und andere reglementierte Berufe verlangen für die Anerkennung in der Regel B1–B2, eine Ausbildung meist B1. Für die Chancenkarte sind mindestens einfache Deutschkenntnisse (A1) oder Englisch auf B2 nötig. Zertifikate sollten von anerkannten Anbietern wie Goethe-Institut, telc, ÖSD oder TestDaF stammen.',
      ],
    },
    {
      id: 'documents',
      heading: 'Typische Unterlagen',
      paragraphs: ['Verbindlich ist die Checkliste Ihrer Vertretung. Meist gehören dazu:'],
      bullets: [
        'Gültiger Reisepass und biometrische Passfotos',
        'Ausgefüllter Antrag auf ein nationales Visum',
        'Arbeitsvertrag oder verbindliches Arbeitsangebot',
        'Zeugnisse, Diplome und Anerkennungsbescheid oder Zeugnisbewertung der ZAB',
        'Lebenslauf und Nachweise der Berufserfahrung',
        'Nachweis der Krankenversicherung',
        'Die Visumgebühr (derzeit 75 Euro für ein nationales Visum)',
      ],
    },
    {
      id: 'timeline',
      heading: 'Realistische Zeiten',
      paragraphs: [
        'Planen Sie vom ersten Schritt bis zur Einreise mehrere Monate ein. Die Anerkennung braucht Zeit, sobald die Unterlagen vollständig sind; die Wartezeit auf einen Visumtermin unterscheidet sich je Vertretung und kann lang sein; die Bearbeitung dauert meist mehrere Wochen, länger, wenn die Bundesagentur für Arbeit zustimmen muss. Ihr Arbeitgeber kann bei der Ausländerbehörde das beschleunigte Fachkräfteverfahren (§ 81a AufenthG) beantragen.',
      ],
    },
    {
      id: 'help',
      heading: 'So hilft Triad Vision',
      paragraphs: [
        'Wir stellen Sie deutschen Arbeitgebern vor, wenn eine offene Stelle zu Ihrem Profil passt, bereiten Ihre Unterlagen vor, prüfen sie und erklären jeden Schritt in Ihrem Online-Konto. Den Termin buchen und den Antrag stellen Sie selbst; die deutsche Vertretung entscheidet. Wir übersetzen oder legalisieren keine Dokumente und buchen keine Botschaftstermine.',
      ],
    },
  ],
  faq: [
    { q: 'Wo beantrage ich ein deutsches Arbeitsvisum {inCountry}?', a: 'Bei der deutschen Vertretung, die für Ihren Wohnort {inCountry} zuständig ist. Die Vertretungen stehen auf dieser Seite; deren Website erklärt, wie Sie einen Termin bekommen.' },
    { q: 'Brauche ich Deutsch für ein Arbeitsvisum?', a: 'Das hängt vom Weg und von der Stelle ab. Viele Arbeitgeber erwarten Deutsch, reglementierte Berufe meist B1–B2, die Chancenkarte Deutsch A1 oder Englisch B2. Die Vertretung prüft die Voraussetzungen Ihrer Visumart.' },
    { q: 'Wie lange dauert das Verfahren?', a: 'Meist mehrere Monate: Anerkennung, Visumtermin und Bearbeitung brauchen jeweils Zeit und unterscheiden sich je Vertretung. Das beschleunigte Fachkräfteverfahren über den Arbeitgeber kann die Visumphase verkürzen. Ein festes Datum kann niemand versprechen.' },
    { q: 'Garantiert Triad Vision eine Stelle oder ein Visum?', a: 'Nein. Wir bereiten Ihre Unterlagen vor, prüfen sie und stellen Sie Arbeitgebern vor, wenn eine Stelle passt. Den Antrag stellen Sie selbst, die deutsche Vertretung entscheidet.' },
  ],
};

const ru: CountryCopy = {
  hub: {
    title: 'Работа в Германии: кандидаты из других стран',
    description: 'Рабочая виза в Германию из Пакистана, Индии, Нигерии, Бангладеш, Египта, Филиппин или Кении: представительства, признание, язык, сроки.',
    h1: 'Кандидаты из других стран',
    intro:
      'Мы трудоустраиваем специалистов к немецким работодателям. Кроме кандидатов из Азербайджана мы работаем с заявителями из стран ниже. На каждой странице — путь к немецкой рабочей визе: ответственное представительство, признание квалификации, язык, документы и реальные сроки.',
    choose: 'Выберите страну',
    nav: 'Кандидаты из других стран',
  },
  page: {
    title: 'Рабочая виза в Германию: {country}',
    description: 'Немецкая рабочая виза {inCountry}: ответственные представительства, признание (Anerkennung), язык, документы и реальные сроки.',
    h1: 'Работа в Германии: путь к визе для кандидатов {inCountry}',
    intro:
      'Здесь собрано, что важно знать кандидатам {inCountry} перед подачей на немецкую рабочую визу. Это общая информация из официальных немецких источников, а не юридическая консультация: решение по каждому заявлению принимает немецкое представительство.',
  },
  labels: {
    missions: 'Представительства Германии {inCountry}',
    embassy: 'Посольство Германии',
    consulate: 'Генеральное консульство Германии',
    timeZone: 'Местное время',
    passport: 'Формат номера паспорта в наших формах (пример)',
    sources: 'Официальные источники',
    faq: 'Частые вопросы',
    asOf: 'Данные проверены',
    otherCountries: 'Другие страны',
    register: 'Создать бесплатный аккаунт',
    jobs: 'Открытые вакансии',
    blueCard: 'Проверить зарплату для Голубой карты',
    disclaimer: 'Мы не гарантируем работу или визу. Мы готовим и проверяем ваши документы; заявление вы подаёте сами, решение принимает немецкое представительство.',
  },
  missionsIntro: 'Национальную визу (D) подают лично в немецком представительстве, ответственном за место проживания. Порядок записи, сроки ожидания и списки документов различаются — всегда ориентируйтесь на сайт представительства.',
  sections: [
    {
      id: 'routes',
      heading: 'Какие визовые пути существуют',
      paragraphs: ['Немецкое право предусматривает несколько путей для специалистов из стран вне ЕС. Подходящий зависит от квалификации, предложения о работе и зарплаты:'],
      bullets: [
        'Специалист с признанным профессиональным или высшим образованием и предложением о работе в Германии.',
        'Голубая карта ЕС: высшее образование и работа с минимальной зарплатой, которую устанавливают ежегодно.',
        'Путь по опыту: профессиональная квалификация, признанная в вашей стране, не менее двух лет опыта и предложение с минимальной зарплатой или от работодателя с коллективным договором.',
        'Карта возможностей (Chancenkarte): до одного года поиска работы в Германии по системе баллов.',
        'Профессиональное обучение (Ausbildung) в немецкой компании.',
      ],
    },
    {
      id: 'recognition',
      heading: 'Признание квалификации (Anerkennung)',
      paragraphs: [
        'Для большинства путей иностранный диплом должен быть признан равноценным немецкому или — для высшего образования — сопоставимым. «Recognition Finder» на anerkennung-in-deutschland.de показывает, какой орган отвечает за вашу профессию.',
        'Высшее образование можно проверить в базе anabin; если вашего диплома там нет, ZAB выдаёт заключение о сопоставимости. Регулируемые профессии, например медсестра, требуют полного признания до начала работы; иногда возможно партнёрство по признанию с работодателем.',
      ],
    },
    {
      id: 'language',
      heading: 'Требования к языку',
      paragraphs: [
        'Единого уровня немецкого для всех виз нет. Работодатели обычно ожидают немецкий, регулируемые профессии для признания, как правило, требуют B1–B2, профессиональное обучение — обычно B1. Для карты возможностей нужен как минимум базовый немецкий (A1) или английский B2. Сертификаты должны быть от признанных организаций: Goethe-Institut, telc, ÖSD или TestDaF.',
      ],
    },
    {
      id: 'documents',
      heading: 'Типичные документы',
      paragraphs: ['Обязателен список документов вашего представительства. Обычно в него входят:'],
      bullets: [
        'Действующий паспорт и биометрические фото',
        'Заполненная анкета на национальную визу',
        'Трудовой договор или обязывающее предложение о работе',
        'Дипломы, сертификаты и решение о признании или заключение ZAB',
        'Резюме и подтверждение опыта работы',
        'Подтверждение медицинской страховки',
        'Визовый сбор (сейчас 75 евро за национальную визу)',
      ],
    },
    {
      id: 'timeline',
      heading: 'Реальные сроки',
      paragraphs: [
        'Закладывайте несколько месяцев от первого шага до въезда. Признание занимает время после подачи полного пакета; ожидание записи на визу зависит от представительства и может быть долгим; рассмотрение обычно длится несколько недель, дольше — если нужно согласие Федерального агентства по труду. Работодатель может запросить ускоренную процедуру для специалистов (§ 81a AufenthG) в ведомстве по делам иностранцев.',
      ],
    },
    {
      id: 'help',
      heading: 'Чем помогает Triad Vision',
      paragraphs: [
        'Мы представляем вас немецким работодателям, если открытая вакансия подходит к вашему профилю, готовим и проверяем документы и объясняем каждый шаг в личном кабинете. Запись и подачу заявления вы делаете сами; решение принимает немецкое представительство. Мы не переводим и не легализуем документы и не записываем на приём в посольство.',
      ],
    },
  ],
  faq: [
    { q: 'Где подать на немецкую рабочую визу {inCountry}?', a: 'В немецком представительстве, ответственном за ваше место проживания {inCountry}. Список представительств — на этой странице; на их сайте указано, как записаться.' },
    { q: 'Нужен ли немецкий для рабочей визы?', a: 'Зависит от пути и работы. Многие работодатели ожидают немецкий, регулируемые профессии обычно требуют B1–B2, карта возможностей — немецкий A1 или английский B2. Требования вашего вида визы проверяет представительство.' },
    { q: 'Сколько длится процесс?', a: 'Обычно несколько месяцев: признание, запись и рассмотрение визы требуют времени и различаются по представительствам. Ускоренная процедура через работодателя может сократить визовый этап. Точную дату не может обещать никто.' },
    { q: 'Гарантирует ли Triad Vision работу или визу?', a: 'Нет. Мы готовим и проверяем документы и представляем вас работодателям, если вакансия подходит. Заявление вы подаёте сами, решение принимает немецкое представительство.' },
  ],
};

export const COUNTRY_COPY: Record<CountryPageLocale, CountryCopy> = { en, de, ru };

/** Official sources linked on every page. */
export const COUNTRY_SOURCES = [
  { label: 'Federal Foreign Office — visa and entry', href: 'https://www.auswaertiges-amt.de/en/visa-service' },
  { label: 'Make it in Germany', href: 'https://www.make-it-in-germany.com/en/' },
  { label: 'Recognition in Germany (Anerkennung)', href: 'https://www.anerkennung-in-deutschland.de/en/' },
  { label: 'anabin (KMK)', href: 'https://anabin.kmk.org' },
  { label: '§ 81a Residence Act (fast-track procedure)', href: 'https://www.gesetze-im-internet.de/aufenthg_2004/__81a.html' },
];
