import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { Headset, X } from 'lucide-react';
import { getImpersonation } from '@/lib/api';
import { focusBack, useHelpAction, useReportHelpUnread } from '@/lib/helpMenu';
import { registerCopy } from '@/i18n';
import { pagesLiveChatCare } from '@/i18n/pagesLiveChatCare';
import { VisitorLiveChat, loadLiveChatSession, useLiveChatUnread } from './VisitorLiveChat';

registerCopy(pagesLiveChatCare);

const LANGS = ['az', 'de', 'en', 'ru'] as const;

/**
 * Client cabinet: "Canlı dəstək" — the same live chat as on the public site (VisitorLiveChat, server /api/livechat),
 * started without the AI advisor. The signed-in client's chat is linked to the account on the server, so the
 * colleague sees who writes and the transcript is saved to the client's case when it ends. It has no button of its
 * own: it opens from the "Kömək" menu (lib/helpMenu.ts), whose closed button shows the unread replies. Not available
 * while staff view the cabinet as the client.
 */
export const CabinetLiveChat = () => {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [hasChat, setHasChat] = useState(() => !!loadLiveChatSession());
  const unread = useLiveChatUnread(!open && hasChat);
  const ui = (i18n.resolvedLanguage ?? 'az').slice(0, 2);
  const lang = (LANGS as readonly string[]).includes(ui) ? ui : 'az';

  const impersonating = getImpersonation() !== null;
  const closeRef = useRef<HTMLButtonElement>(null);
  useHelpAction('chat', !impersonating, () => setOpen(true));
  useReportHelpUnread(impersonating ? 0 : unread);

  const close = () => {
    setOpen(false);
    setHasChat(!!loadLiveChatSession());
    // The panel covered the help button: focus goes back to it once it is shown again.
    window.setTimeout(() => focusBack(null), 0);
  };
  const latestClose = useRef(close);
  latestClose.current = close;
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && latestClose.current();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (impersonating) return null;

  return (
    <>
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
            <button ref={closeRef} type="button" className="grid size-11 place-items-center rounded-lg text-muted hover:bg-sunken" aria-label={t('lcc.close')} onClick={close}>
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
