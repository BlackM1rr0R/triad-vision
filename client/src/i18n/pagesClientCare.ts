/**
 * Client cabinet extras: the restored form draft note (lib/formDraft) and the "write your review" card on the
 * cabinet home (components/portal/ReviewInviteCard). Registered with registerCopy(pagesClientCare) by those modules.
 */
const az = {
  ccare: {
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
