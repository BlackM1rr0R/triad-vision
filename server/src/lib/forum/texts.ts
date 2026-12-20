/**
 * Server texts of the client forum "İcma" (reply notifications) in az / de / en / ru (the user's locale).
 */
type Loc = 'az' | 'de' | 'en' | 'ru';

export const FORUM_TEXTS: Record<Loc, { replyTitle: string; replyBody: (title: string) => string; bestTitle: string; bestBody: (title: string) => string; cta: string }> = {
  az: {
    replyTitle: 'İcmada yeni cavab',
    replyBody: (t) => `«${t}» mövzusuna yeni cavab yazılıb.\n\nBu bildirişləri İcma bölməsində söndürə bilərsiniz.`,
    bestTitle: 'Cavabınız ən yaxşı cavab seçildi',
    bestBody: (t) => `«${t}» mövzusunda cavabınız ən yaxşı cavab kimi qeyd olundu. Təşəkkür edirik!`,
    cta: 'Mövzunu aç',
  },
  de: {
    replyTitle: 'Neue Antwort in der Community',
    replyBody: (t) => `Im Thema „${t}“ gibt es eine neue Antwort.\n\nDiese Benachrichtigungen können Sie in der Community abschalten.`,
    bestTitle: 'Ihre Antwort wurde als beste Antwort markiert',
    bestBody: (t) => `Ihre Antwort im Thema „${t}“ wurde als beste Antwort markiert. Vielen Dank!`,
    cta: 'Thema öffnen',
  },
  en: {
    replyTitle: 'New reply in the community',
    replyBody: (t) => `There is a new reply in “${t}”.\n\nYou can switch these notifications off in the community section.`,
    bestTitle: 'Your answer was marked as the best answer',
    bestBody: (t) => `Your answer in “${t}” was marked as the best answer. Thank you!`,
    cta: 'Open topic',
  },
  ru: {
    replyTitle: 'Новый ответ в сообществе',
    replyBody: (t) => `В теме «${t}» появился новый ответ.\n\nЭти уведомления можно отключить в разделе «Сообщество».`,
    bestTitle: 'Ваш ответ отмечен как лучший',
    bestBody: (t) => `Ваш ответ в теме «${t}» отмечен как лучший. Спасибо!`,
    cta: 'Открыть тему',
  },
};

export const forumText = (locale: string | null | undefined) => FORUM_TEXTS[(['az', 'de', 'en', 'ru'] as const).find((l) => l === locale) ?? 'az'];
