/** Sharing of public content pages (components/seo/SharePage.tsx). */
export type ShareChannel = 'whatsapp' | 'telegram' | 'facebook' | 'copy' | 'native';

/** The page address with the channel as traffic source, so the analytics show where visitors came from (utm_source). */
export const shareUrl = (href: string, channel: ShareChannel) => {
  const u = new URL(href);
  u.search = '';
  u.hash = '';
  u.searchParams.set('utm_source', channel === 'copy' || channel === 'native' ? 'share' : channel);
  u.searchParams.set('utm_medium', 'share');
  return u.toString();
};

export const shareTarget = (channel: 'whatsapp' | 'telegram' | 'facebook', href: string, title: string) => {
  const url = encodeURIComponent(shareUrl(href, channel));
  const text = encodeURIComponent(title);
  if (channel === 'whatsapp') return `https://wa.me/?text=${encodeURIComponent(`${title}\n${shareUrl(href, channel)}`)}`;
  if (channel === 'telegram') return `https://t.me/share/url?url=${url}&text=${text}`;
  return `https://www.facebook.com/sharer/sharer.php?u=${url}`;
};

/** Detail pages worth passing on (news articles and referral pages have their own share buttons). */
const DETAIL = /^\/(guides|visas|jobs|for|ausbildung|cities|glossary|services|events|study|ebook)\/[^/]+$/;
const LISTS = new Set(['/jobs', '/visas', '/guides', '/glossary', '/cities', '/ausbildung', '/for-workers', '/for-employers']);

export const isSharePath = (path: string, isTool: (path: string) => boolean) => DETAIL.test(path) || LISTS.has(path) || isTool(path);
