/**
 * Client cabinet extras: the restored form draft note (lib/formDraft) and the "write your review" card on the
 * cabinet home (components/portal/ReviewInviteCard). Registered with registerCopy(pagesClientCare) by those modules.
 */
const az = {
  ccare: {
    pulseAdmin: {
      title: 'Mərhələ sorğuları',
      average: 'Orta qiymət',
      sent: 'Göndərilib',
      answered: 'Cavab verilib',
      recent: 'Son şərhlər',
      none: 'Hələ şərh yoxdur.',
      milestones: { CONTRACT_SIGNED: 'Müqavilə imzalandı', EMBASSY_REVIEW: 'Səfirlik sənədləri', APPOINTMENT_SCHEDULED: 'Görüş təyin edildi' },
    },
    pulse: {
      title: 'Bu mərhələ necə keçdi?',
      q1: 'Razı qaldınızmı?',
      q2: 'Nə çətin idi? (istəyə görə)',
      placeholder: 'İstəsəniz yazın',
      send: 'Göndər',
      thanks: 'Təşəkkür edirik, cavabınız qəbul edildi.',
      error: 'Göndərmək alınmadı. Yenidən cəhd edin.',
      scores: ['Çox narazı', 'Narazı', 'Orta', 'Razı', 'Çox razı'],
    },
    draft: {
      restored: 'Yarımçıq qalan məlumatlarınızı bərpa etdik.',
      clear: 'Təmizlə',
    },
    review: {
      title: 'Rəyinizi yazın',
      text: 'Vizanız təsdiqlənib, təbrik edirik! Təcrübənizi bölüşün. Rəyiniz başqa müştərilərə qərar verməkdə kömək edir. Cəmi 2 dəqiqə çəkir.',
      cta: 'Rəy yazın',
    },
  },
};

type Copy = typeof az;

const de: Copy = {
  ccare: {
    pulseAdmin: {
      title: 'Stufenumfragen',
      average: 'Durchschnitt',
      sent: 'Gesendet',
      answered: 'Beantwortet',
      recent: 'Neueste Kommentare',
      none: 'Noch keine Kommentare.',
      milestones: { CONTRACT_SIGNED: 'Vertrag unterschrieben', EMBASSY_REVIEW: 'Botschaftsunterlagen', APPOINTMENT_SCHEDULED: 'Termin gesetzt' },
    },
    pulse: {
      title: 'Wie lief dieser Schritt?',
      q1: 'Waren Sie zufrieden?',
      q2: 'Was war schwierig? (optional)',
      placeholder: 'Schreiben Sie, wenn Sie möchten',
      send: 'Senden',
      thanks: 'Vielen Dank, Ihre Antwort ist angekommen.',
      error: 'Senden nicht möglich. Bitte erneut versuchen.',
      scores: ['Sehr unzufrieden', 'Unzufrieden', 'Mittel', 'Zufrieden', 'Sehr zufrieden'],
    },
    draft: {
      restored: 'Wir haben Ihre nicht gespeicherten Eingaben wiederhergestellt.',
      clear: 'Verwerfen',
    },
    review: {
      title: 'Schreiben Sie Ihre Bewertung',
      text: 'Ihr Visum wurde erteilt, herzlichen Glückwunsch! Teilen Sie Ihre Erfahrung. Ihre Bewertung hilft anderen Kunden bei der Entscheidung. Es dauert nur 2 Minuten.',
      cta: 'Bewertung schreiben',
    },
  },
};

const en: Copy = {
  ccare: {
    pulseAdmin: {
      title: 'Stage surveys',
      average: 'Average',
      sent: 'Sent',
      answered: 'Answered',
      recent: 'Latest comments',
      none: 'No comments yet.',
      milestones: { CONTRACT_SIGNED: 'Contract signed', EMBASSY_REVIEW: 'Embassy documents', APPOINTMENT_SCHEDULED: 'Appointment set' },
    },
    pulse: {
      title: 'How did this step go?',
      q1: 'Were you satisfied?',
      q2: 'What was difficult? (optional)',
      placeholder: 'Write if you like',
      send: 'Send',
      thanks: 'Thank you, your answer was received.',
      error: 'Could not send. Please try again.',
      scores: ['Very unhappy', 'Unhappy', 'Okay', 'Happy', 'Very happy'],
    },
    draft: {
      restored: 'We restored what you had entered.',
      clear: 'Clear',
    },
    review: {
      title: 'Write your review',
      text: 'Your visa was approved, congratulations! Share your experience. Your review helps other clients decide. It takes only 2 minutes.',
      cta: 'Write a review',
    },
  },
};

const ru: Copy = {
  ccare: {
    pulseAdmin: {
      title: 'Опросы по этапам',
      average: 'Средняя оценка',
      sent: 'Отправлено',
      answered: 'Отвечено',
      recent: 'Последние комментарии',
      none: 'Комментариев пока нет.',
      milestones: { CONTRACT_SIGNED: 'Договор подписан', EMBASSY_REVIEW: 'Документы для посольства', APPOINTMENT_SCHEDULED: 'Запись назначена' },
    },
    pulse: {
      title: 'Как прошёл этот этап?',
      q1: 'Вы остались довольны?',
      q2: 'Что было сложно? (необязательно)',
      placeholder: 'Напишите, если хотите',
      send: 'Отправить',
      thanks: 'Спасибо, ваш ответ получен.',
      error: 'Не удалось отправить. Попробуйте ещё раз.',
      scores: ['Очень недоволен', 'Недоволен', 'Средне', 'Доволен', 'Очень доволен'],
    },
    draft: {
      restored: 'Мы восстановили введённые вами данные.',
      clear: 'Очистить',
    },
    review: {
      title: 'Напишите отзыв',
      text: 'Ваша виза одобрена, поздравляем! Поделитесь опытом. Ваш отзыв помогает другим клиентам принять решение. Это займёт всего 2 минуты.',
      cta: 'Написать отзыв',
    },
  },
};

const tr: Copy = {
  ccare: {
    pulseAdmin: {
      title: 'Aşama anketleri',
      average: 'Ortalama',
      sent: 'Gönderilen',
      answered: 'Yanıtlanan',
      recent: 'Son yorumlar',
      none: 'Henüz yorum yok.',
      milestones: { CONTRACT_SIGNED: 'Sözleşme imzalandı', EMBASSY_REVIEW: 'Büyükelçilik belgeleri', APPOINTMENT_SCHEDULED: 'Randevu belirlendi' },
    },
    pulse: {
      title: 'Bu adım nasıl geçti?',
      q1: 'Memnun kaldınız mı?',
      q2: 'Ne zordu? (isteğe bağlı)',
      placeholder: 'İsterseniz yazın',
      send: 'Gönder',
      thanks: 'Teşekkürler, yanıtınız alındı.',
      error: 'Gönderilemedi. Lütfen tekrar deneyin.',
      scores: ['Çok memnuniyetsiz', 'Memnuniyetsiz', 'Orta', 'Memnun', 'Çok memnun'],
    },
    draft: {
      restored: 'Girdiğiniz bilgileri geri yükledik.',
      clear: 'Temizle',
    },
    review: {
      title: 'Yorumunuzu yazın',
      text: 'Vizeniz onaylandı, tebrikler! Deneyiminizi paylaşın. Yorumunuz diğer müşterilerin karar vermesine yardımcı olur. Sadece 2 dakika sürer.',
      cta: 'Yorum yazın',
    },
  },
};

const uk: Copy = {
  ccare: {
    pulseAdmin: {
      title: 'Опитування за етапами',
      average: 'Середня оцінка',
      sent: 'Надіслано',
      answered: 'Відповіли',
      recent: 'Останні коментарі',
      none: 'Коментарів поки немає.',
      milestones: { CONTRACT_SIGNED: 'Договір підписано', EMBASSY_REVIEW: 'Документи для посольства', APPOINTMENT_SCHEDULED: 'Запис призначено' },
    },
    pulse: {
      title: 'Як минув цей етап?',
      q1: 'Ви лишилися задоволені?',
      q2: 'Що було складно? (необов’язково)',
      placeholder: 'Напишіть, якщо хочете',
      send: 'Надіслати',
      thanks: 'Дякуємо, вашу відповідь отримано.',
      error: 'Не вдалося надіслати. Спробуйте ще раз.',
      scores: ['Дуже незадоволений', 'Незадоволений', 'Середньо', 'Задоволений', 'Дуже задоволений'],
    },
    draft: {
      restored: 'Ми відновили введені вами дані.',
      clear: 'Очистити',
    },
    review: {
      title: 'Напишіть відгук',
      text: 'Вашу візу схвалено, вітаємо! Поділіться досвідом. Ваш відгук допомагає іншим клієнтам ухвалити рішення. Це займе лише 2 хвилини.',
      cta: 'Написати відгук',
    },
  },
};

export const pagesClientCare = { az, de, en, ru, tr, uk };
