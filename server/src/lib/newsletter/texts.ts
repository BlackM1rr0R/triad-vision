/**
 * E-mails of the monthly newsletter (lib/newsletter/service.ts) in az / de / en / ru (tr visitors get az, uk visitors ru:
 * mailLocale). The consent wording is shown by the forms (client i18n/pagesNewsletter.ts); CONSENT_VERSION names the
 * wording a subscriber agreed to and is stored with the subscriber and in the consent log — bump it when that text changes.
 */
export const CONSENT_VERSION = '2026-12-20';

export const MAIL_LOCALES = ['az', 'de', 'en', 'ru'] as const;
export type MailLocale = (typeof MAIL_LOCALES)[number];

export const mailLocale = (raw: unknown): MailLocale => {
  const s = String(raw ?? '');
  if ((MAIL_LOCALES as readonly string[]).includes(s)) return s as MailLocale;
  if (s === 'uk') return 'ru';
  return 'az';
};

const MONTHS: Record<MailLocale, string[]> = {
  az: ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'İyun', 'İyul', 'Avqust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'],
  de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
};

/** "Dekabr 2026" from "2026-12". */
export const monthLabel = (month: string, lng: MailLocale) => {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS[lng][(m || 1) - 1] ?? ''} ${y || ''}`.trim();
};

export interface NewsletterMail {
  confirmSubject: string;
  confirmBody: string;
  confirmCta: string;
  defaultSubject: (month: string) => string;
  defaultIntro: string;
  vacanciesHeading: string;
  noVacancies: string;
  newsHeading: string;
  allVacancies: string;
  why: string;
  unsubscribe: string;
  testPrefix: string;
}

export const NEWSLETTER_MAIL: Record<MailLocale, NewsletterMail> = {
  az: {
    confirmSubject: 'Bülletenə abunəni təsdiqləyin',
    confirmBody:
      'Triad Vision aylıq bülletenə abunə olmaq istədiyinizi təsdiqləyin. Ayda bir dəfə yeni vakansiyalar, xəbərlər və faydalı bələdçilər göndərəcəyik.\n\nAbunə olmamısınızsa, bu məktubu nəzərə almayın — heç nə göndərilməyəcək.',
    confirmCta: 'Abunəni təsdiqlə',
    defaultSubject: (m) => `Triad Vision bülleteni · ${monthLabel(m, 'az')}`,
    defaultIntro: 'Salam! Bu ay Almaniyada yeni vakansiyalar və faydalı xəbərlər hazırladıq.',
    vacanciesHeading: 'Yeni vakansiyalar',
    noVacancies: 'Bu ay yeni vakansiya yoxdur — açıq vakansiyalara saytda baxa bilərsiniz.',
    newsHeading: 'Xəbərlər və bələdçilər',
    allVacancies: 'Bütün vakansiyalar',
    why: 'Bu məktubu Triad Vision bülletenə abunə olduğunuz üçün alırsınız.',
    unsubscribe: 'Abunədən çıx',
    testPrefix: '[TEST] ',
  },
  de: {
    confirmSubject: 'Bitte bestätigen Sie Ihr Newsletter-Abonnement',
    confirmBody:
      'Bitte bestätigen Sie, dass Sie den monatlichen Newsletter von Triad Vision erhalten möchten: einmal im Monat neue Stellen, Neuigkeiten und hilfreiche Ratgeber.\n\nWenn Sie das nicht angefordert haben, ignorieren Sie diese E-Mail — Sie erhalten dann nichts.',
    confirmCta: 'Abonnement bestätigen',
    defaultSubject: (m) => `Triad Vision Newsletter · ${monthLabel(m, 'de')}`,
    defaultIntro: 'Hallo! In diesem Monat haben wir neue Stellen in Deutschland und hilfreiche Neuigkeiten für Sie.',
    vacanciesHeading: 'Neue Stellen',
    noVacancies: 'Diesen Monat gibt es keine neuen Stellen — alle offenen Stellen finden Sie auf der Website.',
    newsHeading: 'Neuigkeiten und Ratgeber',
    allVacancies: 'Alle Stellen',
    why: 'Sie erhalten diese E-Mail, weil Sie den Newsletter von Triad Vision abonniert haben.',
    unsubscribe: 'Abmelden',
    testPrefix: '[TEST] ',
  },
  en: {
    confirmSubject: 'Please confirm your newsletter subscription',
    confirmBody:
      'Please confirm that you want the monthly Triad Vision newsletter: once a month, new vacancies, news and helpful guides.\n\nIf you did not ask for this, just ignore this e-mail — nothing will be sent.',
    confirmCta: 'Confirm subscription',
    defaultSubject: (m) => `Triad Vision newsletter · ${monthLabel(m, 'en')}`,
    defaultIntro: 'Hello! This month we have new vacancies in Germany and helpful news for you.',
    vacanciesHeading: 'New vacancies',
    noVacancies: 'No new vacancies this month — see all open vacancies on the website.',
    newsHeading: 'News and guides',
    allVacancies: 'All vacancies',
    why: 'You receive this e-mail because you subscribed to the Triad Vision newsletter.',
    unsubscribe: 'Unsubscribe',
    testPrefix: '[TEST] ',
  },
  ru: {
    confirmSubject: 'Подтвердите подписку на рассылку',
    confirmBody:
      'Подтвердите, что хотите получать ежемесячную рассылку Triad Vision: раз в месяц новые вакансии, новости и полезные гиды.\n\nЕсли вы не подписывались, просто проигнорируйте это письмо — ничего отправлено не будет.',
    confirmCta: 'Подтвердить подписку',
    defaultSubject: (m) => `Рассылка Triad Vision · ${monthLabel(m, 'ru')}`,
    defaultIntro: 'Здравствуйте! В этом месяце у нас новые вакансии в Германии и полезные новости.',
    vacanciesHeading: 'Новые вакансии',
    noVacancies: 'В этом месяце новых вакансий нет — все открытые вакансии на сайте.',
    newsHeading: 'Новости и гиды',
    allVacancies: 'Все вакансии',
    why: 'Вы получаете это письмо, потому что подписались на рассылку Triad Vision.',
    unsubscribe: 'Отписаться',
    testPrefix: '[ТЕСТ] ',
  },
};
