import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { Copy, Send, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { registerCopy } from '@/i18n';
import { useClientOnly } from '@/lib/ssr';
import { isSharePath, shareTarget, shareUrl } from '@/lib/sharePage';
import { isToolPath } from '@/components/analytics/ToolViewTracker';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';

registerCopy({
  az: { sharePage: { title: 'Bu səhifə kiməsə lazım ola bilər', text: 'Almaniyaya getmək istəyən dostunuza göndərin.', copy: 'Linki kopyala', copied: 'Link kopyalandı', more: 'Digər' } },
  de: { sharePage: { title: 'Kennen Sie jemanden, dem das hilft?', text: 'Schicken Sie diese Seite weiter.', copy: 'Link kopieren', copied: 'Link kopiert', more: 'Weitere' } },
  en: { sharePage: { title: 'Do you know someone this could help?', text: 'Send them this page.', copy: 'Copy link', copied: 'Link copied', more: 'More' } },
  ru: { sharePage: { title: 'Эта страница может кому-то пригодиться', text: 'Отправьте её другу, который собирается в Германию.', copy: 'Скопировать ссылку', copied: 'Ссылка скопирована', more: 'Ещё' } },
  tr: { sharePage: { title: 'Bu sayfa birinin işine yarayabilir', text: "Almanya'ya gitmek isteyen bir arkadaşınıza gönderin.", copy: 'Bağlantıyı kopyala', copied: 'Bağlantı kopyalandı', more: 'Diğer' } },
  uk: { sharePage: { title: 'Ця сторінка може комусь стати в пригоді', text: 'Надішліть її другові, який збирається до Німеччини.', copy: 'Скопіювати посилання', copied: 'Посилання скопійовано', more: 'Ще' } },
});

const BTN = 'inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-card px-4 text-sm font-semibold text-ink transition hover:border-primary hover:text-link';

/** "Send this page to a friend" under the public guides, tools, jobs and profession pages. No third-party scripts. */
export const SharePage = () => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const client = useClientOnly();
  if (!isSharePath(pathname, isToolPath)) return null;
  const title = () => document.title.replace(/\s*\|[^|]*$/, '');
  const open = (channel: 'whatsapp' | 'telegram' | 'facebook') => window.open(shareTarget(channel, window.location.href, title()), '_blank', 'noopener,noreferrer');
  const copy = async () => {
    const url = shareUrl(window.location.href, 'copy');
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t('sharePage.copied'));
    } catch {
      toast(url);
    }
  };
  const native = () => void navigator.share({ title: title(), url: shareUrl(window.location.href, 'native') }).catch(() => undefined);
  return (
    <aside aria-labelledby="share-page" className="border-t border-line bg-canvas print:hidden">
      <div className="container-x flex flex-col gap-4 py-8 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 id="share-page" className="font-display text-lg font-semibold text-ink">
            {t('sharePage.title')}
          </h2>
          <p className="mt-1 text-sm text-muted">{t('sharePage.text')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={BTN} onClick={() => open('whatsapp')}>
            <WhatsAppIcon className="size-4" /> WhatsApp
          </button>
          <button type="button" className={BTN} onClick={() => open('telegram')}>
            <Send className="size-4" aria-hidden /> Telegram
          </button>
          <button type="button" className={BTN} onClick={() => open('facebook')}>
            Facebook
          </button>
          <button type="button" className={BTN} onClick={() => void copy()}>
            <Copy className="size-4" aria-hidden /> {t('sharePage.copy')}
          </button>
          {client && typeof navigator.share === 'function' && (
            <button type="button" className={BTN} onClick={native}>
              <Share2 className="size-4" aria-hidden /> {t('sharePage.more')}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
};
