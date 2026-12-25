import type { Locale } from '@prisma/client';

/** Notification to staff when a client starts an "Ekranımı göstər" session (lib/screenHelp/service.ts startSession). */
export const HELP_NOTIFY_TYPE = 'HELP_SESSION';

export const HELP_NOTIFY_TEXTS: Record<Locale, { title: string; body: (firstName: string) => string }> = {
  az: { title: 'Müştəri ekran yardımı istəyir', body: (n) => `${n || 'Müştəri'} ekranını göstərmək istəyir. Admin → Ekran yardımı bölməsində qoşulun.` },
  de: { title: 'Kunde bittet um Bildschirmhilfe', body: (n) => `${n || 'Ein Kunde'} möchte den Bildschirm zeigen. Beitreten unter Admin → Bildschirmhilfe.` },
  en: { title: 'A client asks for screen help', body: (n) => `${n || 'A client'} wants to show their screen. Join under Admin → Screen help.` },
  ru: { title: 'Клиент просит помощь с экраном', body: (n) => `${n || 'Клиент'} хочет показать экран. Подключитесь в разделе Админ → Помощь с экраном.` },
};
