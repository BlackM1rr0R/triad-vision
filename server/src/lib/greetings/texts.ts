/** Greeting texts (in-app notification + e-mail), az / de / en / ru. */
export type GreetingLocale = 'az' | 'de' | 'en' | 'ru';
export const asGreetingLocale = (v: unknown): GreetingLocale => (v === 'de' || v === 'en' || v === 'ru' ? v : 'az');

interface Texts {
  birthdayTitle: (name: string) => string;
  birthdayBody: string;
  visaTitle: (years: number) => string;
  visaBody: (years: number) => string;
  workTitle: string;
  workBody: (employer: string | null) => string;
  optOut: string;
  cta: string;
}

export const GREETING_TEXTS: Record<GreetingLocale, Texts> = {
  az: {
    birthdayTitle: (n) => `Ad gününüz mübarək, ${n}!`,
    birthdayBody: 'Triad Vision komandası sizə cansağlığı, uğur və Almaniyada xoş günlər arzulayır.',
    visaTitle: (y) => (y === 1 ? 'Vizanızın bir illiyi mübarək!' : `Vizanızın ${y} illiyi mübarək!`),
    visaBody: (y) => `${y === 1 ? 'Bir il' : `${y} il`} əvvəl bu gün vizanız təsdiqləndi. Yolunuzun bir hissəsi olduğumuz üçün şadıq. Sualınız olsa, biz həmişə buradayıq.`,
    workTitle: 'Yeni işinizdə uğurlar!',
    workBody: (e) => `Bu gün ${e ? `${e} şirkətində ` : ''}ilk iş gününüzdür. Sizə uğurlar arzulayırıq! İlk günlərdə sualınız olsa, kabinetdən bizə yazın.`,
    optOut: 'Bu təbrikləri istəmirsinizsə, profildə "Avtomatik təbriklər" seçimini söndürün.',
    cta: 'Kabinetə keç',
  },
  de: {
    birthdayTitle: (n) => `Alles Gute zum Geburtstag, ${n}!`,
    birthdayBody: 'Das Team von Triad Vision wünscht Ihnen Gesundheit, Erfolg und eine schöne Zeit in Deutschland.',
    visaTitle: (y) => (y === 1 ? 'Ein Jahr Visum, herzlichen Glückwunsch!' : `${y} Jahre Visum, herzlichen Glückwunsch!`),
    visaBody: (y) => `Heute vor ${y === 1 ? 'einem Jahr' : `${y} Jahren`} wurde Ihr Visum erteilt. Wir freuen uns, ein Teil Ihres Weges zu sein. Bei Fragen sind wir jederzeit für Sie da.`,
    workTitle: 'Viel Erfolg im neuen Job!',
    workBody: (e) => `Heute ist Ihr erster Arbeitstag${e ? ` bei ${e}` : ''}. Wir wünschen Ihnen viel Erfolg! Bei Fragen in den ersten Tagen schreiben Sie uns im Portal.`,
    optOut: 'Keine Glückwünsche mehr? Schalten Sie im Profil „Automatische Glückwünsche“ aus.',
    cta: 'Zum Portal',
  },
  en: {
    birthdayTitle: (n) => `Happy birthday, ${n}!`,
    birthdayBody: 'The Triad Vision team wishes you good health, success and a wonderful time in Germany.',
    visaTitle: (y) => (y === 1 ? 'Happy one-year visa anniversary!' : `Happy ${y}-year visa anniversary!`),
    visaBody: (y) => `${y === 1 ? 'One year' : `${y} years`} ago today your visa was approved. We are glad to be part of your journey. If you have any questions, we are always here.`,
    workTitle: 'Good luck in your new job!',
    workBody: (e) => `Today is your first day at work${e ? ` at ${e}` : ''}. We wish you every success! If you have questions in the first days, write to us in the portal.`,
    optOut: 'Prefer no greetings? Turn off “Automatic greetings” in your profile.',
    cta: 'Open the portal',
  },
  ru: {
    birthdayTitle: (n) => `С днём рождения, ${n}!`,
    birthdayBody: 'Команда Triad Vision желает вам здоровья, успехов и хороших дней в Германии.',
    visaTitle: (y) => (y === 1 ? 'Год с получения визы — поздравляем!' : `${y} года(лет) с получения визы — поздравляем!`),
    visaBody: (y) => `Ровно ${y === 1 ? 'год' : `${y} года(лет)`} назад в этот день ваша виза была одобрена. Мы рады быть частью вашего пути. Если есть вопросы, мы всегда на связи.`,
    workTitle: 'Удачи на новой работе!',
    workBody: (e) => `Сегодня ваш первый рабочий день${e ? ` в ${e}` : ''}. Желаем успехов! Если в первые дни появятся вопросы, напишите нам в личном кабинете.`,
    optOut: 'Не хотите получать поздравления? Отключите «Автоматические поздравления» в профиле.',
    cta: 'Открыть кабинет',
  },
};
