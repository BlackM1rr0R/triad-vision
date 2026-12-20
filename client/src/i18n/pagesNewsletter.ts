/**
 * Monthly newsletter: sign-up form (news page, /newsletter), confirm / unsubscribe page (/newsletter?token=…&action=…)
 * and the cabinet checkbox (profile). newsletter.form.consent is the consent wording — when it changes, bump
 * CONSENT_VERSION in server/src/lib/newsletter/texts.ts. The e-mails come from the server (az / de / en / ru).
 */
const az = {
  newsletter: {
    form: {
      title: 'Aylıq bülleten',
      intro: 'Ayda bir dəfə: Almaniyada yeni vakansiyalar, xəbərlər və faydalı bələdçilər. Pulsuzdur.',
      email: 'E-poçt',
      consent: 'Razıyam ki, Triad Vision bu e-poçta ayda bir dəfə bülleten göndərsin. Abunədən istənilən vaxt bir kliklə çıxmaq olar.',
      privacy: 'Məxfilik',
      submit: 'Abunə ol',
      checkMail: 'Az qaldı: e-poçtunuza təsdiq məktubu göndərdik. Linkə basın — təsdiq olmadan heç nə göndərmirik.',
      error: 'Alınmadı. Zəhmət olmasa bir az sonra yenidən cəhd edin.',
    },
    page: {
      title: 'Bülleten',
      loading: 'Yüklənir…',
      invalid: 'Link etibarsızdır və ya abunə artıq silinib.',
      confirmed: 'Təşəkkürlər! {{email}} ünvanı bülletenə abunə oldu.',
      unsubscribeText: '{{email}} ünvanına bülleten göndərilməsi dayandırılsın?',
      unsubscribeBtn: 'Abunədən çıx',
      unsubscribed: 'Abunədən çıxdınız. Məlumatlar 30 gündən sonra silinir.',
      notSubscribed: 'Bu ünvan hazırda abunə deyil.',
      back: 'Vakansiyalara bax',
    },
    cabinet: {
      label: 'Aylıq bülleten',
      hint: 'Ayda bir dəfə yeni vakansiyalar və xəbərlər hesabınızın e-poçtuna.',
      on: 'Bülletenə abunə oldunuz.',
      off: 'Bülletendən çıxdınız.',
    },
  },
};

const de: typeof az = {
  newsletter: {
    form: {
      title: 'Monatlicher Newsletter',
      intro: 'Einmal im Monat: neue Stellen in Deutschland, Neuigkeiten und hilfreiche Ratgeber. Kostenlos.',
      email: 'E-Mail',
      consent: 'Ich bin einverstanden, dass Triad Vision mir an diese Adresse einmal im Monat einen Newsletter schickt. Abmelden ist jederzeit mit einem Klick möglich.',
      privacy: 'Datenschutz',
      submit: 'Abonnieren',
      checkMail: 'Fast geschafft: Wir haben Ihnen eine Bestätigungs-E-Mail geschickt. Bitte klicken Sie auf den Link — ohne Bestätigung senden wir nichts.',
      error: 'Das hat nicht geklappt. Bitte später erneut versuchen.',
    },
    page: {
      title: 'Newsletter',
      loading: 'Wird geladen…',
      invalid: 'Der Link ist ungültig oder das Abonnement wurde bereits gelöscht.',
      confirmed: 'Danke! {{email}} hat den Newsletter abonniert.',
      unsubscribeText: 'Keinen Newsletter mehr an {{email}} senden?',
      unsubscribeBtn: 'Abmelden',
      unsubscribed: 'Sie sind abgemeldet. Die Daten werden nach 30 Tagen gelöscht.',
      notSubscribed: 'Diese Adresse ist derzeit nicht angemeldet.',
      back: 'Zu den Stellen',
    },
    cabinet: {
      label: 'Monatlicher Newsletter',
      hint: 'Einmal im Monat neue Stellen und Neuigkeiten an die E-Mail Ihres Kontos.',
      on: 'Newsletter abonniert.',
      off: 'Newsletter abbestellt.',
    },
  },
};

const en: typeof az = {
  newsletter: {
    form: {
      title: 'Monthly newsletter',
      intro: 'Once a month: new vacancies in Germany, news and helpful guides. Free.',
      email: 'E-mail',
      consent: 'I agree that Triad Vision sends a newsletter to this address once a month. You can unsubscribe at any time with one click.',
      privacy: 'Privacy',
      submit: 'Subscribe',
      checkMail: 'Almost done: we sent you a confirmation e-mail. Please click the link — nothing is sent without your confirmation.',
      error: 'That did not work. Please try again later.',
    },
    page: {
      title: 'Newsletter',
      loading: 'Loading…',
      invalid: 'The link is invalid or the subscription was already deleted.',
      confirmed: 'Thank you! {{email}} is now subscribed.',
      unsubscribeText: 'Stop sending the newsletter to {{email}}?',
      unsubscribeBtn: 'Unsubscribe',
      unsubscribed: 'You are unsubscribed. The data is deleted after 30 days.',
      notSubscribed: 'This address is not subscribed at the moment.',
      back: 'See vacancies',
    },
    cabinet: {
      label: 'Monthly newsletter',
      hint: 'Once a month, new vacancies and news to your account e-mail.',
      on: 'Subscribed to the newsletter.',
      off: 'Unsubscribed from the newsletter.',
    },
  },
};

const ru: typeof az = {
  newsletter: {
    form: {
      title: 'Ежемесячная рассылка',
      intro: 'Раз в месяц: новые вакансии в Германии, новости и полезные гиды. Бесплатно.',
      email: 'E-mail',
      consent: 'Я согласен(на), что Triad Vision раз в месяц присылает рассылку на этот адрес. Отписаться можно в любой момент одним кликом.',
      privacy: 'Конфиденциальность',
      submit: 'Подписаться',
      checkMail: 'Почти готово: мы отправили письмо для подтверждения. Нажмите на ссылку — без подтверждения мы ничего не отправляем.',
      error: 'Не получилось. Попробуйте позже.',
    },
    page: {
      title: 'Рассылка',
      loading: 'Загрузка…',
      invalid: 'Ссылка недействительна или подписка уже удалена.',
      confirmed: 'Спасибо! {{email}} подписан(а) на рассылку.',
      unsubscribeText: 'Больше не отправлять рассылку на {{email}}?',
      unsubscribeBtn: 'Отписаться',
      unsubscribed: 'Вы отписались. Данные удаляются через 30 дней.',
      notSubscribed: 'Этот адрес сейчас не подписан.',
      back: 'К вакансиям',
    },
    cabinet: {
      label: 'Ежемесячная рассылка',
      hint: 'Раз в месяц новые вакансии и новости на e-mail вашего аккаунта.',
      on: 'Вы подписались на рассылку.',
      off: 'Вы отписались от рассылки.',
    },
  },
};

const tr: typeof az = {
  newsletter: {
    form: {
      title: 'Aylık bülten',
      intro: 'Ayda bir kez: Almanya’da yeni iş ilanları, haberler ve faydalı rehberler. Ücretsiz.',
      email: 'E-posta',
      consent: 'Triad Vision’ın bu adrese ayda bir bülten göndermesini kabul ediyorum. Abonelikten istediğim zaman tek tıkla çıkabilirim.',
      privacy: 'Gizlilik',
      submit: 'Abone ol',
      checkMail: 'Az kaldı: onay e-postası gönderdik. Bağlantıya tıklayın — onay olmadan hiçbir şey göndermiyoruz.',
      error: 'Olmadı. Lütfen biraz sonra tekrar deneyin.',
    },
    page: {
      title: 'Bülten',
      loading: 'Yükleniyor…',
      invalid: 'Bağlantı geçersiz veya abonelik zaten silinmiş.',
      confirmed: 'Teşekkürler! {{email}} bültene abone oldu.',
      unsubscribeText: '{{email}} adresine bülten gönderimi durdurulsun mu?',
      unsubscribeBtn: 'Abonelikten çık',
      unsubscribed: 'Abonelikten çıktınız. Veriler 30 gün sonra silinir.',
      notSubscribed: 'Bu adres şu anda abone değil.',
      back: 'İlanlara bak',
    },
    cabinet: {
      label: 'Aylık bülten',
      hint: 'Ayda bir kez yeni ilanlar ve haberler hesabınızın e-postasına.',
      on: 'Bültene abone oldunuz.',
      off: 'Bültenden çıktınız.',
    },
  },
};

const uk: typeof az = {
  newsletter: {
    form: {
      title: 'Щомісячна розсилка',
      intro: 'Раз на місяць: нові вакансії в Німеччині, новини та корисні гіди. Безкоштовно.',
      email: 'E-mail',
      consent: 'Я погоджуюся, що Triad Vision раз на місяць надсилає розсилку на цю адресу. Відписатися можна будь-коли одним кліком.',
      privacy: 'Конфіденційність',
      submit: 'Підписатися',
      checkMail: 'Майже готово: ми надіслали лист для підтвердження. Натисніть посилання — без підтвердження ми нічого не надсилаємо.',
      error: 'Не вдалося. Спробуйте пізніше.',
    },
    page: {
      title: 'Розсилка',
      loading: 'Завантаження…',
      invalid: 'Посилання недійсне або підписку вже видалено.',
      confirmed: 'Дякуємо! {{email}} підписано на розсилку.',
      unsubscribeText: 'Більше не надсилати розсилку на {{email}}?',
      unsubscribeBtn: 'Відписатися',
      unsubscribed: 'Ви відписалися. Дані видаляються через 30 днів.',
      notSubscribed: 'Ця адреса зараз не підписана.',
      back: 'До вакансій',
    },
    cabinet: {
      label: 'Щомісячна розсилка',
      hint: 'Раз на місяць нові вакансії та новини на e-mail вашого акаунта.',
      on: 'Ви підписалися на розсилку.',
      off: 'Ви відписалися від розсилки.',
    },
  },
};

export const pagesNewsletter = { az, de, en, ru, tr, uk };
