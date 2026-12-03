/**
 * Mail from a big provider that PASSED SPF/DKIM/DMARC must not sit in Junk (Stalwart's own spam filter scores
 * fresh domains without sender history high, so even Gmail -> our domain landed in Spam). When a NEW message
 * arrives in the Junk folder of one of OUR mailboxes, the sync moves it to the Inbox if:
 *   - the sender is trusted (a colleague pressed "Spam deyil" for this address: MailTrustedSender), or
 *   - our server's own Authentication-Results header says dmarc=pass (or spf+dkim pass aligned with From) and the
 *     From domain belongs to a major provider (list below), and the spam score is not extreme.
 * Pure functions here (unit-tested); the move is in lib/mail/sync.ts. Messages the user moved to Junk by hand never
 * come back: only rows that are new to the database are rescued.
 */

export const TRUSTED_PROVIDER_DOMAINS = [
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'yahoo.com',
  'icloud.com',
  'me.com',
  'yandex.ru',
  'yandex.com',
  'yandex.az',
  'ya.ru',
  'mail.ru',
  'bk.ru',
  'inbox.ru',
  'list.ru',
  'proton.me',
  'protonmail.com',
] as const;

/** Above this X-Spam score even an authenticated message stays in Junk (real spam sent from a big provider). */
export const RESCUE_MAX_SCORE = 12;

const isTrustedDomain = (domain: string) => TRUSTED_PROVIDER_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`));

const resultOf = (ar: string, method: string) => new RegExp(String.raw`(?:^|[;\s])${method}\s*=\s*([a-z]+)`, 'i').exec(ar)?.[1]?.toLowerCase() ?? null;

/** Header-from domain that authenticated, per the Authentication-Results of OUR server (authserv-id ends with `ownDomain`). */
const ownResults = (headers: string | string[] | undefined | null, ownDomain: string): string | null => {
  const list = (Array.isArray(headers) ? headers : headers ? [headers] : []).map((h) => h.replace(/\s+/g, ' ').trim());
  // Only the header added by our own server counts (a sender can put any Authentication-Results into its message,
  // even one claiming our authserv-id). Our MTA prepends its header, so it is the topmost one: only that one is read.
  const top = list[0];
  if (!top) return null;
  const id = top.split(';', 1)[0]!.trim().toLowerCase();
  const own = ownDomain.toLowerCase();
  return id === own || id.endsWith(`.${own}`) ? top : null;
};

export interface JunkRescueInput {
  fromAddr: string | null;
  authenticationResults?: string | string[] | null;
  spamStatus?: string | null;
  /** Addresses a colleague marked "Spam deyil" in this mailbox (lowercase). */
  trustedSenders?: Iterable<string>;
  /** Domain of our own server (authserv-id suffix), e.g. triad-vision.de */
  ownDomain: string;
}

export const spamScoreOf = (status: string | null | undefined): number | null => {
  const m = /score\s*=\s*(-?\d+(?:\.\d+)?)/i.exec(status ?? '');
  return m ? Number(m[1]) : null;
};

export const shouldRescueFromJunk = (i: JunkRescueInput): boolean => {
  const from = (i.fromAddr ?? '').trim().toLowerCase();
  const at = from.lastIndexOf('@');
  if (at < 1) return false;
  const ar = ownResults(i.authenticationResults, i.ownDomain);
  const failed = !!ar && ['dmarc', 'dkim', 'spf'].some((m) => ['fail', 'softfail'].includes(resultOf(ar, m) ?? ''));
  if (new Set(i.trustedSenders ?? []).has(from)) return !failed;
  if (!ar) return false;
  const domain = from.slice(at + 1);
  if (!isTrustedDomain(domain)) return false;
  const score = spamScoreOf(i.spamStatus);
  if (score !== null && score > RESCUE_MAX_SCORE) return false;
  if (resultOf(ar, 'dmarc') === 'pass') return true;
  // No DMARC verdict: both SPF and DKIM must pass for the From domain.
  return resultOf(ar, 'spf') === 'pass' && resultOf(ar, 'dkim') === 'pass';
};
