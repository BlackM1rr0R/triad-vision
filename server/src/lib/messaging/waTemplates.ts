import type { Locale, Prisma } from '@prisma/client';
import { prisma } from '../../db.js';

/**
 * Approved WhatsApp templates for business-initiated reminders (Admin → Messaging → Providers).
 *
 * Meta only delivers free text inside the 24-hour customer service window; a reminder we start ourselves (missing
 * documents, appointment reminders) needs a template the owner created and Meta approved. Per reminder kind the admin
 * sets the template name and the language code; an empty name keeps today's behaviour (missing documents: no
 * WhatsApp; appointments: the free text / WHATSAPP_TEMPLATE_<KEY> env fallback in outbound.ts). An empty language
 * means "the client's language" (az / de / en / ru — the same template name in each language in Meta).
 *
 * Body variables are positional ({{1}}, {{2}} …) and fixed per kind (WA_TEMPLATE_VARS): Meta refuses a send whose
 * parameter count differs from the approved template, so the order below is the contract with the owner's templates.
 */

export const WA_TEMPLATE_KINDS = ['MISSING_DOCS', 'APPOINTMENT_EMBASSY', 'GERMAN_EXAM', 'BOOKING', 'INTERVIEW'] as const;
export type WaTemplateKind = (typeof WA_TEMPLATE_KINDS)[number];

export interface WaTemplateChoice {
  /** Approved template name in Meta (lowercase, digits, underscore); '' = not used. */
  name: string;
  /** Meta language code (az, de, en, en_US, ru …); '' = the client's language. */
  lang: string;
}
export type WaTemplateSettings = Record<WaTemplateKind, WaTemplateChoice>;

export const WA_TEMPLATES_SETTINGS_KEY = 'whatsappTemplates';

/** Variables of each kind, in {{n}} order. */
export const WA_TEMPLATE_VARS: Record<WaTemplateKind, readonly ('firstName' | 'count' | 'documents' | 'dateTime')[]> = {
  MISSING_DOCS: ['firstName', 'count', 'documents'],
  APPOINTMENT_EMBASSY: ['firstName', 'dateTime'],
  GERMAN_EXAM: ['firstName', 'dateTime'],
  BOOKING: ['firstName', 'dateTime'],
  INTERVIEW: ['firstName', 'dateTime'],
};

export const TEMPLATE_NAME = /^[a-z0-9_]{1,512}$/;
export const TEMPLATE_LANG = /^[a-z]{2,3}(_[A-Z]{2})?$/;

const EMPTY: WaTemplateChoice = { name: '', lang: '' };

/** Cleans stored / submitted values: invalid names or languages count as empty. */
export const normaliseWaTemplates = (raw: unknown): WaTemplateSettings => {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<WaTemplateKind, Partial<WaTemplateChoice>>>;
  return Object.fromEntries(
    WA_TEMPLATE_KINDS.map((k) => {
      const name = String(v[k]?.name ?? '').trim();
      const lang = String(v[k]?.lang ?? '').trim();
      return [k, { name: TEMPLATE_NAME.test(name) ? name : '', lang: TEMPLATE_LANG.test(lang) ? lang : '' }];
    }),
  ) as WaTemplateSettings;
};

export const getWaTemplates = async (): Promise<WaTemplateSettings> => {
  try {
    const row = await prisma.setting.findUnique({ where: { key: WA_TEMPLATES_SETTINGS_KEY } });
    return normaliseWaTemplates(row?.value);
  } catch {
    return normaliseWaTemplates(null);
  }
};

export const saveWaTemplates = async (s: unknown): Promise<WaTemplateSettings> => {
  const value = normaliseWaTemplates(s);
  const json = value as unknown as Prisma.InputJsonObject;
  await prisma.setting.upsert({ where: { key: WA_TEMPLATES_SETTINGS_KEY }, update: { value: json }, create: { key: WA_TEMPLATES_SETTINGS_KEY, value: json } });
  return value;
};

/** Meta language code of a client locale. */
const META_LANG: Record<Locale, string> = { az: 'az', de: 'de', en: 'en', ru: 'ru' };

/** Template to use for a kind and a client locale, or null (= today's behaviour). */
export const templateFor = (settings: WaTemplateSettings, kind: WaTemplateKind, locale: Locale | null | undefined): { name: string; lang: string } | null => {
  const c = settings[kind] ?? EMPTY;
  if (!c.name) return null;
  return { name: c.name, lang: c.lang || META_LANG[locale ?? 'az'] || 'az' };
};

/** Meta rejects parameters with new lines, tabs or more than 4 spaces in a row; also kept short. */
export const cleanParam = (s: string, max = 300) => {
  const one = s.replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim();
  return (one.length > max ? `${one.slice(0, max - 1)}…` : one) || '—';
};

export interface WaTemplateVars {
  firstName?: string | null;
  count?: number;
  documents?: string[];
  dateTime?: string;
}

/** Positional body parameters of a kind. */
export const templateParams = (kind: WaTemplateKind, vars: WaTemplateVars): string[] =>
  WA_TEMPLATE_VARS[kind].map((v) => {
    if (v === 'firstName') return cleanParam(vars.firstName ?? '');
    if (v === 'count') return String(vars.count ?? vars.documents?.length ?? 0);
    if (v === 'documents') return cleanParam((vars.documents ?? []).join(', '), 500);
    return cleanParam(vars.dateTime ?? '');
  });

// ─── Help for the owner: templates to create in Meta ──────────────────

/** Suggested template names and example bodies (az / de / ru / en) shown on the admin page. */
export const SUGGESTED_TEMPLATES: Record<WaTemplateKind, { name: string; category: 'UTILITY'; body: Record<'az' | 'de' | 'ru' | 'en', string> }> = {
  MISSING_DOCS: {
    name: 'missing_documents_reminder',
    category: 'UTILITY',
    body: {
      az: 'Salam {{1}}! Müraciətiniz üçün hələ {{2}} sənəd lazımdır: {{3}}. Onları kabinetinizdə yükləyin. Sualınız varsa, bu mesaja cavab yazın.',
      de: 'Hallo {{1}}! Für Ihren Antrag fehlen noch {{2}} Dokumente: {{3}}. Bitte laden Sie sie in Ihrem Kundenbereich hoch. Bei Fragen antworten Sie einfach auf diese Nachricht.',
      ru: 'Здравствуйте, {{1}}! Для вашей заявки ещё нужно {{2}} док.: {{3}}. Загрузите их в личном кабинете. Если есть вопросы, ответьте на это сообщение.',
      en: 'Hello {{1}}! Your application still needs {{2}} document(s): {{3}}. Please upload them in your account. If you have questions, just reply to this message.',
    },
  },
  APPOINTMENT_EMBASSY: {
    name: 'embassy_appointment_reminder',
    category: 'UTILITY',
    body: {
      az: 'Salam {{1}}! Xatırlatma: səfirlik görüşünüz {{2}} tarixindədir. Pasportunuzu və bütün sənədlərinizi götürün.',
      de: 'Hallo {{1}}! Erinnerung: Ihr Botschaftstermin ist am {{2}}. Bitte bringen Sie Ihren Reisepass und alle Unterlagen mit.',
      ru: 'Здравствуйте, {{1}}! Напоминание: ваш визит в посольство — {{2}}. Возьмите паспорт и все документы.',
      en: 'Hello {{1}}! Reminder: your embassy appointment is on {{2}}. Please bring your passport and all documents.',
    },
  },
  GERMAN_EXAM: {
    name: 'german_exam_reminder',
    category: 'UTILITY',
    body: {
      az: 'Salam {{1}}! Xatırlatma: alman dili imtahanınız {{2}} tarixindədir. Pasportunuzu götürün. Uğurlar!',
      de: 'Hallo {{1}}! Erinnerung: Ihre Deutschprüfung ist am {{2}}. Bitte bringen Sie Ihren Reisepass mit. Viel Erfolg!',
      ru: 'Здравствуйте, {{1}}! Напоминание: ваш экзамен по немецкому — {{2}}. Возьмите паспорт. Удачи!',
      en: 'Hello {{1}}! Reminder: your German exam is on {{2}}. Please bring your passport. Good luck!',
    },
  },
  BOOKING: {
    name: 'consultation_reminder',
    category: 'UTILITY',
    body: {
      az: 'Salam {{1}}! Xatırlatma: bizimlə görüşünüz {{2}} tarixindədir. Vaxtı dəyişmək lazımdırsa, bu mesaja cavab yazın.',
      de: 'Hallo {{1}}! Erinnerung: Ihr Termin bei uns ist am {{2}}. Wenn Sie ihn verschieben möchten, antworten Sie auf diese Nachricht.',
      ru: 'Здравствуйте, {{1}}! Напоминание: ваша встреча с нами — {{2}}. Если нужно перенести, ответьте на это сообщение.',
      en: 'Hello {{1}}! Reminder: your appointment with us is on {{2}}. If you need to change it, reply to this message.',
    },
  },
  INTERVIEW: {
    name: 'job_interview_reminder',
    category: 'UTILITY',
    body: {
      az: 'Salam {{1}}! Xatırlatma: iş müsahibəniz {{2}} tarixindədir. Uğurlar!',
      de: 'Hallo {{1}}! Erinnerung: Ihr Vorstellungsgespräch ist am {{2}}. Viel Erfolg!',
      ru: 'Здравствуйте, {{1}}! Напоминание: ваше собеседование — {{2}}. Удачи!',
      en: 'Hello {{1}}! Reminder: your job interview is on {{2}}. Good luck!',
    },
  },
};
