import type { PageHelpEntry } from '../types.js';

/** Admin page help: mentor programme (/admin/mentors). */
export const PAGES_MENTORS: PageHelpEntry[] = [
  {
    route: 'mentors',
    text: {
      az: {
        title: 'Mentorlar',
        purpose: 'Vizası təsdiqlənmiş müştərilərin başqalarına kömək etmək üçün yaratdığı mentor profilləri və onlara gələn sorğular. Əlaqə məlumatı burada göstərilmir.',
        steps: [
          'Mentorlar siyahısında şəhərə, ixtisasa və «neçə nəfərə kömək etdi» göstəricisinə baxın.',
          'Uyğunsuz və ya şübhəli profildə «Söndür» düyməsinə basın və səbəbi yazın. Mentora bildiriş gedir.',
          'Aşağıdakı sorğular cədvəlində kimin kimə yazdığını və cavabın statusunu izləyin.',
        ],
        tips: ['Söndürülmüş profili mentor özü yenidən aça bilmir; yalnız əməkdaş «Yenidən aç» edə bilər.', 'Mentor sorğunu qəbul etməyənə qədər tərəflər bir-birinin əlaqə məlumatını görmür.'],
      },
      ru: {
        title: 'Наставники',
        purpose: 'Профили наставников — клиентов с одобренной визой, которые хотят помогать другим, и запросы к ним. Контактные данные здесь не показываются.',
        steps: [
          'В списке наставников смотрите город, профессию и число людей, которым наставник помог.',
          'У неподходящего или подозрительного профиля нажмите «Отключить» и напишите причину. Наставник получит уведомление.',
          'В таблице запросов ниже следите, кто кому написал и каков статус ответа.',
        ],
        tips: ['Отключённый профиль наставник сам включить не может; это может сделать только сотрудник кнопкой «Включить снова».', 'Пока наставник не принял запрос, стороны не видят контакты друг друга.'],
      },
      en: {
        title: 'Mentors',
        purpose: 'Mentor profiles of clients whose visa was approved and who want to help others, plus the requests they receive. Contact details are never shown here.',
        steps: [
          'In the mentor list, check the city, profession and how many people each mentor helped.',
          'For an unsuitable or suspicious profile press “Deactivate” and write the reason. The mentor is notified.',
          'In the requests table below, follow who wrote to whom and the status of the answer.',
        ],
        tips: ['A deactivated profile cannot be switched back on by the mentor; only staff can with “Reactivate”.', 'Until a mentor accepts a request, neither side sees the other’s contact details.'],
      },
      de: {
        title: 'Mentoren',
        purpose: 'Mentorenprofile von Kunden mit genehmigtem Visum, die anderen helfen möchten, und die Anfragen an sie. Kontaktdaten werden hier nie angezeigt.',
        steps: [
          'In der Mentorenliste Stadt, Beruf und die Zahl der geholfenen Personen prüfen.',
          'Bei einem ungeeigneten oder verdächtigen Profil „Deaktivieren“ drücken und den Grund eintragen. Der Mentor wird benachrichtigt.',
          'In der Anfragentabelle darunter sehen Sie, wer wem geschrieben hat und wie der Status der Antwort ist.',
        ],
        tips: ['Ein deaktiviertes Profil kann der Mentor nicht selbst wieder einschalten; nur Mitarbeitende mit „Wieder aktivieren“.', 'Solange ein Mentor die Anfrage nicht annimmt, sehen sich beide Seiten nicht die Kontaktdaten.'],
      },
    },
  },
];
