// Automatic greetings (server lib/greetings): the opt-out switch in the profile. Registered by pages/account/Profile.

const az = {
  greet: {
    profileLabel: 'Avtomatik təbriklər',
    profileHint: 'Ad gününüz, vizanızın ildönümü və ilk iş gününüzdə kabinetdə və e-poçtla təbrik.',
  },
};

type Copy = typeof az;

const de: Copy = {
  greet: {
    profileLabel: 'Automatische Glückwünsche',
    profileHint: 'Glückwünsche zum Geburtstag, zum Jahrestag des Visums und zum ersten Arbeitstag im Portal und per E-Mail.',
  },
};

const en: Copy = {
  greet: {
    profileLabel: 'Automatic greetings',
    profileHint: 'Greetings on your birthday, your visa anniversary and your first work day, in the portal and by e-mail.',
  },
};

const ru: Copy = {
  greet: {
    profileLabel: 'Автоматические поздравления',
    profileHint: 'Поздравления с днём рождения, годовщиной визы и первым рабочим днём в кабинете и по e-mail.',
  },
};

export const pagesGreetings = { az, de, en, ru };
