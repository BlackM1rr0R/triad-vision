// Passport number: country select and the inline format error (sign-up form, partner "add client" forms).
// Registered with registerCopy(pagesPassport) by components/auth/PassportCountrySelect.tsx.
const az = {
  passportNumber: {
    country: 'Pasportu verən ölkə',
    error: 'Pasport nömrəsi düzgün deyil (məs. C01234567)',
    countries: { AZ: 'Azərbaycan', GE: 'Gürcüstan', TR: 'Türkiyə', UA: 'Ukrayna', RU: 'Rusiya', KZ: 'Qazaxıstan', UZ: 'Özbəkistan', OTHER: 'Digər ölkə' },
  },
};
const de = {
  passportNumber: {
    country: 'Ausstellungsland des Passes',
    error: 'Die Passnummer ist ungültig (z. B. C01234567)',
    countries: { AZ: 'Aserbaidschan', GE: 'Georgien', TR: 'Türkei', UA: 'Ukraine', RU: 'Russland', KZ: 'Kasachstan', UZ: 'Usbekistan', OTHER: 'Anderes Land' },
  },
};
const en = {
  passportNumber: {
    country: 'Passport issuing country',
    error: 'The passport number is not valid (e.g. C01234567)',
    countries: { AZ: 'Azerbaijan', GE: 'Georgia', TR: 'Turkey', UA: 'Ukraine', RU: 'Russia', KZ: 'Kazakhstan', UZ: 'Uzbekistan', OTHER: 'Other country' },
  },
};
const ru = {
  passportNumber: {
    country: 'Страна выдачи паспорта',
    error: 'Номер паспорта указан неверно (напр. C01234567)',
    countries: { AZ: 'Азербайджан', GE: 'Грузия', TR: 'Турция', UA: 'Украина', RU: 'Россия', KZ: 'Казахстан', UZ: 'Узбекистан', OTHER: 'Другая страна' },
  },
};
const tr = {
  passportNumber: {
    country: 'Pasaportu veren ülke',
    error: 'Pasaport numarası geçerli değil (örn. C01234567)',
    countries: { AZ: 'Azerbaycan', GE: 'Gürcistan', TR: 'Türkiye', UA: 'Ukrayna', RU: 'Rusya', KZ: 'Kazakistan', UZ: 'Özbekistan', OTHER: 'Diğer ülke' },
  },
};
const uk = {
  passportNumber: {
    country: 'Країна видачі паспорта',
    error: 'Номер паспорта недійсний (напр. C01234567)',
    countries: { AZ: 'Азербайджан', GE: 'Грузія', TR: 'Туреччина', UA: 'Україна', RU: 'Росія', KZ: 'Казахстан', UZ: 'Узбекистан', OTHER: 'Інша країна' },
  },
};

export const pagesPassport = { az, de, en, ru, tr, uk };
