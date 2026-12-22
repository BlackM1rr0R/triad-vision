import type { Locale } from '@prisma/client';

/** In-app notification of the stage pulse per client language (no e-mail is ever sent for it). */
const texts: Record<Locale, { title: string; body: (firstName: string) => string }> = {
  az: { title: 'Qısa sorğu: 2 sual', body: (n) => `Hörmətli ${n}, bu mərhələ necə keçdi? Kabinetdə iki qısa suala cavab verin.` },
  de: { title: 'Kurze Frage: 2 Fragen', body: (n) => `Hallo ${n}, wie lief dieser Schritt? Beantworten Sie zwei kurze Fragen im Kundenbereich.` },
  en: { title: 'Quick check: 2 questions', body: (n) => `Hello ${n}, how did this step go? Answer two short questions in your account.` },
  ru: { title: 'Короткий опрос: 2 вопроса', body: (n) => `Здравствуйте, ${n}! Как прошёл этот этап? Ответьте на два коротких вопроса в кабинете.` },
};

export const pulseTexts = (locale: Locale | string | null | undefined) => texts[(locale && locale in texts ? locale : 'az') as Locale];
