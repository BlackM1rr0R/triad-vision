import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { Headset, X } from 'lucide-react';
import { getImpersonation } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { pagesLiveChatCare } from '@/i18n/pagesLiveChatCare';
import { VisitorLiveChat, loadLiveChatSession, useLiveChatUnread } from './VisitorLiveChat';

registerCopy(pagesLiveChatCare);

const LANGS = ['az', 'de', 'en', 'ru'] as const;

/**
 * Client cabinet: "Canlı dəstək" — the same live chat as on the public site (VisitorLiveChat, server /api/livechat),
 * started without the AI advisor. The signed-in client's chat is linked to the account on the server, so the
 * colleague sees who writes and the transcript is saved to the client's case when it ends. Unread replies while the
 * panel is closed: badge on the button. Hidden while staff view the cabinet as the client.
 */
export const CabinetLiveChat = () => {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [hasChat, setHasChat] = useState(() => !!loadLiveChatSession());
  const unread = useLiveChatUnread(!open && hasChat);
  const ui = (i18n.resolvedLanguage ?? 'az').slice(0, 2);
  const lang = (LANGS as readonly string[]).includes(ui) ? ui : 'az';

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (getImpersonation() !== null) return null;
  const close = () => {
    setOpen(false);
    setHasChat(!!loadLiveChatSession());
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={unread ? `${t('lcc.cabinetButton')} · ${t('lcc.unreadBadge', { count: unread })}` : t('lcc.cabinetButton')}
          title={t('lcc.cabinetButton')}
          className="fixed right-[5.25rem] bottom-[5.25rem] z-40 grid size-12 place-items-center rounded-full border border-line bg-card text-link shadow-[var(--tv-shadow-raised)] transition-colors hover:bg-sunken sm:right-[5.75rem] sm:bottom-[6.25rem]"
        >
          <Headset className="size-5" aria-hidden />
          {unread > 0 && (
            <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white tabular-nums" aria-hidden>
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
      )}
      {open && (
        <div
          role="dialog"
          aria-label={t('lcc.cabinetTitle')}
          className={clsx(
            'fixed inset-0 z-[60] flex flex-col overflow-hidden bg-card shadow-[var(--tv-shadow-raised)]',
            'sm:inset-auto sm:right-6 sm:bottom-6 sm:h-[min(38rem,calc(100dvh-3rem))] sm:w-[24rem] sm:rounded-2xl sm:border sm:border-line',
          )}
        >
          <div className="flex items-center gap-2 border-b border-line px-3 py-2">
            <Headset className="size-4 text-link" aria-hidden />
            <p className="min-w-0 flex-1 truncate text-sm font-bold text-ink">{t('lcc.cabinetTitle')}</p>
            <button type="button" className="grid size-10 place-items-center rounded-lg text-muted hover:bg-sunken" aria-label={t('lcc.close')} onClick={close}>
              <X className="size-4" aria-hidden />
            </button>
          </div>
          <VisitorLiveChat transcript={[]} lang={lang} reason="button" onBack={close} backLabel={t('lcc.close')} intro={t('lcc.cabinetIntro')} />
        </div>
      )}
    </>
  );
};

export default CabinetLiveChat;
