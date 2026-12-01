import { prisma } from '../db.js';
import { brandSync } from './brand/index.js';
import { renderEmail, sendMailDetailed } from './mailer.js';
import { FORCED_CATEGORY_HEADER, forcedCategoryHeaderValue } from './ai/features/mailTriage.js';

/**
 * The website's single "Bizə yazın" message form (POST /api/public/inquiries) is delivered as a real e-mail to the
 * team's shared mailbox (the public contact address, info@…), so it shows up in Workspace › Mail.
 *  - Reply-To = the sender, so "Reply" in the Mail UI answers the person.
 *  - X-Triad-Category: candidate (company kind: employer) → the Mail triage files it under "Namizədlər" by rule,
 *    with no AI call (lib/ai/features/mailTriage.ts detectForcedCategory).
 */

const FALLBACK_MAILBOX = 'info@triad-vision.de';

/** The shared mailbox: the public contact e-mail (Setting `contact`), else the brand support address, else info@. */
export const siteMessageMailbox = async (): Promise<string> => {
  const row = await prisma.setting.findUnique({ where: { key: 'contact' } });
  const v = row?.value && typeof row.value === 'object' && !Array.isArray(row.value) ? (row.value as { email?: unknown }).email : null;
  const fromSetting = typeof v === 'string' ? v.trim() : '';
  return fromSetting || brandSync().supportEmail || FALLBACK_MAILBOX;
};

export const siteMessageSubject = (name: string) => `Saytdan mesaj — ${name.replace(/[\r\n]+/g, ' ').trim().slice(0, 120)}`;

export interface SiteMessage {
  kind: 'company' | 'contact';
  contactName: string;
  email: string;
  phone?: string | null;
  companyName?: string | null;
  sector?: string | null;
  workersNeeded?: number | null;
  locale: string;
  message: string;
}

/** Never throws (the inquiry is already stored). Returns the mail outcome. */
export const deliverSiteMessage = async (m: SiteMessage) => {
  try {
    const lines = [
      m.kind === 'company' ? 'Növ: Şirkət əməkdaşlıq təklifi' : 'Növ: Bizə yazın (sayt)',
      m.companyName ? `Şirkət: ${m.companyName}` : null,
      `Ad: ${m.contactName}`,
      `Email: ${m.email}`,
      m.phone ? `Telefon: ${m.phone}` : null,
      m.sector ? `Sahə: ${m.sector}` : null,
      m.workersNeeded ? `Lazım olan işçi sayı: ${m.workersNeeded}` : null,
      `Dil: ${m.locale}`,
      '',
      m.message,
    ].filter((l): l is string => l !== null);
    const text = lines.join('\n');
    return await sendMailDetailed({
      to: await siteMessageMailbox(),
      subject: siteMessageSubject(m.contactName),
      html: renderEmail(siteMessageSubject(m.contactName), text),
      text,
      replyTo: m.email,
      headers: { [FORCED_CATEGORY_HEADER]: forcedCategoryHeaderValue(m.kind === 'company' ? 'employer' : 'candidate') },
      category: 'SITE_MESSAGE',
    });
  } catch (err) {
    console.error('[site-message] delivery failed', err);
    return null;
  }
};
