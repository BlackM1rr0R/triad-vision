import type { Locale } from '@prisma/client';
import { prisma } from '../db.js';
import { DEFAULT_BRAND } from './brand/index.js';
import { textToHtml } from './cannedReplies.js';

/**
 * Starter set of team canned replies (shared MailTemplate rows, one per language) for the "/" picker and the
 * "Hazır cavablar" button. Seeded once: only while no team reply exists, and a Setting flag makes later runs no-ops
 * (the team may delete or edit them on /admin/canned-replies without them coming back). A MailTemplate needs an
 * author row, so the oldest active super admin (else admin) is the technical owner; the ids are kept in the flag so
 * the canned replies page shows them as team replies without an author.
 *
 * Wording follows the business rules: the embassy gives the appointment (we do not book it), no apostille or
 * translation offers.
 */

export const CANNED_SEED_FLAG = 'cannedRepliesSeeded';

const PHONE = DEFAULT_BRAND.phone;

type Texts = Record<Locale, { name: string; text: string }>;

export const STARTER_REPLIES: { shortcut: string; texts: Texts }[] = [
  {
    shortcut: 'sened',
    texts: {
      az: { name: 'Sənədlər alındı', text: 'Salam {{firstName}}! Sənədlərinizi aldıq, təşəkkür edirik. İndi onları yoxlayırıq. Nəticəni kabinetinizdə görəcəksiniz.' },
      de: { name: 'Unterlagen erhalten', text: 'Hallo {{firstName}}, vielen Dank, wir haben Ihre Unterlagen erhalten. Wir prüfen sie jetzt. Das Ergebnis sehen Sie in Ihrem Kundenbereich.' },
      en: { name: 'Documents received', text: 'Hello {{firstName}}, thank you, we have received your documents. We are checking them now. You will see the result in your account.' },
      ru: { name: 'Документы получены', text: 'Здравствуйте, {{firstName}}! Спасибо, мы получили ваши документы. Сейчас мы их проверяем. Результат вы увидите в личном кабинете.' },
    },
  },
  {
    shortcut: 'yeniden',
    texts: {
      az: {
        name: 'Sənəd aydın deyil',
        text: 'Salam {{firstName}}! Yüklədiyiniz sənəd aydın oxunmur. Zəhmət olmasa, onu yenidən yükləyin: yaxşı işıqda, bütün kənarları görünən, kəskin şəkil və ya PDF. Kabinetinizdə "Sənədlər" bölməsindən yükləyə bilərsiniz.',
      },
      de: {
        name: 'Dokument unleserlich',
        text: 'Hallo {{firstName}}, das hochgeladene Dokument ist leider nicht gut lesbar. Bitte laden Sie es erneut hoch: bei gutem Licht, alle Ränder sichtbar, als scharfes Foto oder PDF. Das geht in Ihrem Kundenbereich unter „Dokumente“.',
      },
      en: {
        name: 'Document unclear',
        text: 'Hello {{firstName}}, the document you uploaded is hard to read. Please upload it again: in good light, with all edges visible, as a sharp photo or PDF. You can do this in your account under "Documents".',
      },
      ru: {
        name: 'Документ нечитаемый',
        text: 'Здравствуйте, {{firstName}}! Загруженный документ плохо читается. Пожалуйста, загрузите его ещё раз: при хорошем освещении, чтобы были видны все края, чёткое фото или PDF. Это можно сделать в личном кабинете, раздел «Документы».',
      },
    },
  },
  {
    shortcut: 'gorus',
    texts: {
      az: {
        name: 'Səfirlik görüşü xatırlatması',
        text: 'Salam {{firstName}}! Xatırladırıq: səfirlik görüşünüz {{appointmentDate}}, saat {{appointmentTime}}. Ünvan: {{appointmentPlace}}. Pasportunuzu və bütün sənədlərin əslini götürün. Görüşə vaxtında gəlin.',
      },
      de: {
        name: 'Erinnerung Botschaftstermin',
        text: 'Hallo {{firstName}}, zur Erinnerung: Ihr Termin bei der Botschaft ist am {{appointmentDate}} um {{appointmentTime}}. Ort: {{appointmentPlace}}. Bitte bringen Sie Ihren Reisepass und alle Originale mit und seien Sie pünktlich.',
      },
      en: {
        name: 'Embassy appointment reminder',
        text: 'Hello {{firstName}}, a reminder: your embassy appointment is on {{appointmentDate}} at {{appointmentTime}}. Place: {{appointmentPlace}}. Please bring your passport and all original documents, and be on time.',
      },
      ru: {
        name: 'Напоминание о визите в посольство',
        text: 'Здравствуйте, {{firstName}}! Напоминаем: ваш визит в посольство — {{appointmentDate}}, в {{appointmentTime}}. Адрес: {{appointmentPlace}}. Возьмите паспорт и оригиналы всех документов. Приходите вовремя.',
      },
    },
  },
  {
    shortcut: 'odenis',
    texts: {
      az: { name: 'Ödəniş alındı', text: 'Salam {{firstName}}! Ödənişinizi aldıq, təşəkkür edirik. Onu kabinetinizdə "Ödənişlər" bölməsində görə bilərsiniz. Növbəti addım barədə sizə xəbər verəcəyik.' },
      de: { name: 'Zahlung erhalten', text: 'Hallo {{firstName}}, vielen Dank, wir haben Ihre Zahlung erhalten. Sie sehen sie in Ihrem Kundenbereich unter „Zahlungen“. Wir melden uns zum nächsten Schritt.' },
      en: { name: 'Payment received', text: 'Hello {{firstName}}, thank you, we have received your payment. You can see it in your account under "Payments". We will let you know about the next step.' },
      ru: { name: 'Оплата получена', text: 'Здравствуйте, {{firstName}}! Спасибо, мы получили вашу оплату. Её можно увидеть в личном кабинете, раздел «Платежи». Мы сообщим вам о следующем шаге.' },
    },
  },
  {
    shortcut: 'yoxlayiriq',
    texts: {
      az: { name: 'Yoxlayırıq', text: 'Salam {{firstName}}! Mesajınızı aldıq. Məlumatı yoxlayırıq və tezliklə sizə cavab yazacağıq.' },
      de: { name: 'Wir prüfen', text: 'Hallo {{firstName}}, danke für Ihre Nachricht. Wir prüfen das und melden uns in Kürze.' },
      en: { name: 'We are checking', text: 'Hello {{firstName}}, thank you for your message. We are checking this and will reply soon.' },
      ru: { name: 'Проверяем', text: 'Здравствуйте, {{firstName}}! Спасибо за сообщение. Мы проверяем информацию и скоро ответим.' },
    },
  },
  {
    shortcut: 'zeng',
    texts: {
      az: { name: 'Zəng xahişi', text: `Salam {{firstName}}! Sizinlə telefonla danışmaq istərdik. Hansı vaxt sizə rahatdır? Bizə ${PHONE} nömrəsindən də zəng edə bilərsiniz.` },
      de: { name: 'Bitte um Rückruf', text: `Hallo {{firstName}}, wir würden gern kurz mit Ihnen telefonieren. Wann passt es Ihnen? Sie erreichen uns auch unter ${PHONE}.` },
      en: { name: 'Call request', text: `Hello {{firstName}}, we would like to speak with you by phone. What time suits you? You can also call us at ${PHONE}.` },
      ru: { name: 'Просьба о звонке', text: `Здравствуйте, {{firstName}}! Мы хотели бы поговорить с вами по телефону. Когда вам удобно? Вы также можете позвонить нам: ${PHONE}.` },
    },
  },
  {
    shortcut: 'tesekkur',
    texts: {
      az: { name: 'Təşəkkür', text: 'Təşəkkür edirik, {{firstName}}! Başqa sualınız olsa, bizə yazın. Hörmətlə, {{staffFirstName}}' },
      de: { name: 'Danke', text: 'Vielen Dank, {{firstName}}! Wenn Sie weitere Fragen haben, schreiben Sie uns gern. Viele Grüße, {{staffFirstName}}' },
      en: { name: 'Thank you', text: 'Thank you, {{firstName}}! If you have any other questions, just write to us. Kind regards, {{staffFirstName}}' },
      ru: { name: 'Спасибо', text: 'Спасибо, {{firstName}}! Если появятся вопросы, напишите нам. С уважением, {{staffFirstName}}' },
    },
  },
  {
    shortcut: 'muqavile',
    texts: {
      az: { name: 'Müqavilə imzaya hazırdır', text: 'Salam {{firstName}}! Müqaviləniz hazırdır. Onu kabinetinizdə oxuyub imzalaya bilərsiniz. Sualınız varsa, imzalamadan əvvəl bizə yazın.' },
      de: { name: 'Vertrag zur Unterschrift', text: 'Hallo {{firstName}}, Ihr Vertrag ist fertig. Sie können ihn in Ihrem Kundenbereich lesen und unterschreiben. Wenn Sie Fragen haben, schreiben Sie uns bitte vor der Unterschrift.' },
      en: { name: 'Contract ready to sign', text: 'Hello {{firstName}}, your contract is ready. You can read and sign it in your account. If you have questions, please write to us before signing.' },
      ru: { name: 'Договор готов к подписи', text: 'Здравствуйте, {{firstName}}! Ваш договор готов. Вы можете прочитать и подписать его в личном кабинете. Если есть вопросы, напишите нам до подписания.' },
    },
  },
];

const LANGS: Locale[] = ['az', 'de', 'en', 'ru'];

/** Ids of the seeded rows (shown without an author). */
export const seededReplyIds = async (): Promise<Set<string>> => {
  const row = await prisma.setting.findUnique({ where: { key: CANNED_SEED_FLAG } }).catch(() => null);
  const ids = (row?.value as { ids?: unknown } | null)?.ids;
  return new Set(Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : []);
};

/**
 * Seeds the starter set once. Returns the number of rows created (0 when already done, when the team already has
 * replies, or when there is no admin to own them yet — then it tries again on the next run).
 */
export const seedTeamCannedReplies = async (now = new Date()) => {
  if (await prisma.setting.findUnique({ where: { key: CANNED_SEED_FLAG } })) return 0;
  const existing = await prisma.mailTemplate.count({ where: { shared: true, text: { not: null } } });
  if (existing > 0) {
    await prisma.setting.create({ data: { key: CANNED_SEED_FLAG, value: { at: now.toISOString(), skipped: 'TEAM_REPLIES_EXIST', ids: [] } } }).catch(() => undefined);
    return 0;
  }
  const owner =
    (await prisma.user.findFirst({ where: { role: 'SUPER_ADMIN', isActive: true }, orderBy: { createdAt: 'asc' }, select: { id: true } })) ??
    (await prisma.user.findFirst({ where: { role: 'ADMIN', isActive: true }, orderBy: { createdAt: 'asc' }, select: { id: true } }));
  if (!owner) return 0;
  // Claim first (unique key): two instances starting at once never seed twice.
  try {
    await prisma.setting.create({ data: { key: CANNED_SEED_FLAG, value: { at: now.toISOString(), ids: [] } } });
  } catch {
    return 0;
  }
  const ids: string[] = [];
  for (const r of STARTER_REPLIES) {
    for (const lang of LANGS) {
      const { name, text } = r.texts[lang];
      const row = await prisma.mailTemplate.create({ data: { userId: owner.id, shared: true, name, text, html: textToHtml(text), shortcut: r.shortcut, lang }, select: { id: true } });
      ids.push(row.id);
    }
  }
  await prisma.setting.update({ where: { key: CANNED_SEED_FLAG }, data: { value: { at: now.toISOString(), ids } } });
  return ids.length;
};
