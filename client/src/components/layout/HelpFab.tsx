import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { m as motion } from 'framer-motion';
import { Accessibility, ArrowUp, Bug, ChevronRight, Headset, LifeBuoy, MessageCircleQuestion, MessageSquareText, Phone, Route, Sparkles } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { useOverlay } from '../ui/overlay';
import { useSiteContent } from '@/lib/content';
import { focusBack, openHelpAction, useHelpActions, useHelpFab, useHelpUnread, type HelpAction } from '@/lib/helpMenu';
import { scrollToTop } from './Effects';

/*
 * Phones (< 640 px): ONE round "Kömək" button replaces the floating stack (accessibility, AI advisor or the
 * client AI, WhatsApp, back to top, "Problem bildir"), which covered the content. It opens a bottom sheet
 * (the design-system Modal: focus trap, Escape, focus return, safe-area padding) listing what is available
 * on this route; each entry opens the existing feature through lib/helpMenu.ts. Desktop keeps the stack.
 * Client cabinet (`cabinet`): the same single button on every screen size, also for the live chat (unread replies
 * show on the closed button); from sm up the list opens as a small popover above the button.
 * Copy is inline (six site languages) so the shell does not pull a copy bundle.
 */
const COPY = {
  az: { open: 'Kömək', chat: 'Canlı dəstək', chatHint: 'Əməkdaşımızla yazışın', unread: 'Oxunmamış mesaj: {n}', title: 'Sizə necə kömək edək?', advisor: 'AI məsləhətçi', advisorHint: 'Viza və iş haqqında suallar', ai: 'AI köməkçi', aiHint: 'Müraciətiniz üzrə suallar', whatsapp: 'WhatsApp', whatsappHint: 'Bizə yazın', call: 'Zəng edin', callback: 'Bizə yazın', callbackHint: 'Sualınızı yazın, cavab verək', a11y: 'Əlçatanlıq parametrləri', a11yHint: 'Şrift, kontrast, səsləndirmə', problem: 'Problem bildir', problemHint: 'Saytda nəsə işləmir?', tour: 'Bələdçi turu', tourHint: 'Əsas yerləri bir dəqiqədə göstərək', top: 'Yuxarı qayıt', close: 'Bağla' },
  de: { open: 'Hilfe', chat: 'Live-Support', chatHint: 'Schreiben Sie unserem Team', unread: 'Ungelesene Nachrichten: {n}', title: 'Wie können wir helfen?', advisor: 'KI-Berater', advisorHint: 'Fragen zu Visum und Arbeit', ai: 'KI-Assistent', aiHint: 'Fragen zu Ihrem Antrag', whatsapp: 'WhatsApp', whatsappHint: 'Schreiben Sie uns', call: 'Anrufen', callback: 'Schreiben Sie uns', callbackHint: 'Wir antworten Ihnen', a11y: 'Barrierefreiheit', a11yHint: 'Schrift, Kontrast, Vorlesen', problem: 'Problem melden', problemHint: 'Funktioniert etwas nicht?', tour: 'Geführte Tour', tourHint: 'Das Wichtigste in einer Minute', top: 'Nach oben', close: 'Schließen' },
  en: { open: 'Help', chat: 'Live support', chatHint: 'Chat with our team', unread: 'Unread messages: {n}', title: 'How can we help?', advisor: 'AI advisor', advisorHint: 'Questions about visas and work', ai: 'AI assistant', aiHint: 'Questions about your application', whatsapp: 'WhatsApp', whatsappHint: 'Write to us', call: 'Call us', callback: 'Write to us', callbackHint: 'We will answer you', a11y: 'Accessibility settings', a11yHint: 'Text size, contrast, read aloud', problem: 'Report a problem', problemHint: 'Something not working?', tour: 'Guided tour', tourHint: 'The main parts in a minute', top: 'Back to top', close: 'Close' },
  ru: { open: 'Помощь', chat: 'Онлайн-поддержка', chatHint: 'Напишите нашему сотруднику', unread: 'Непрочитанные сообщения: {n}', title: 'Чем мы можем помочь?', advisor: 'AI-консультант', advisorHint: 'Вопросы о визе и работе', ai: 'AI-помощник', aiHint: 'Вопросы по вашему делу', whatsapp: 'WhatsApp', whatsappHint: 'Напишите нам', call: 'Позвонить', callback: 'Написать нам', callbackHint: 'Мы ответим вам', a11y: 'Доступность', a11yHint: 'Шрифт, контраст, озвучивание', problem: 'Сообщить о проблеме', problemHint: 'Что-то не работает?', tour: 'Обзорный тур', tourHint: 'Главное за минуту', top: 'Наверх', close: 'Закрыть' },
  tr: { open: 'Yardım', chat: 'Canlı destek', chatHint: 'Ekibimizle yazışın', unread: 'Okunmamış mesaj: {n}', title: 'Size nasıl yardımcı olabiliriz?', advisor: 'AI danışman', advisorHint: 'Vize ve iş hakkında sorular', ai: 'AI asistan', aiHint: 'Başvurunuzla ilgili sorular', whatsapp: 'WhatsApp', whatsappHint: 'Bize yazın', call: 'Bizi arayın', callback: 'Bize yazın', callbackHint: 'Size cevap verelim', a11y: 'Erişilebilirlik ayarları', a11yHint: 'Yazı boyutu, kontrast, sesli okuma', problem: 'Sorun bildir', problemHint: 'Bir şey çalışmıyor mu?', tour: 'Rehberli tur', tourHint: 'Ana bölümler bir dakikada', top: 'Yukarı dön', close: 'Kapat' },
  uk: { open: 'Допомога', chat: 'Онлайн-підтримка', chatHint: 'Напишіть нашому співробітнику', unread: 'Непрочитані повідомлення: {n}', title: 'Чим ми можемо допомогти?', advisor: 'AI-консультант', advisorHint: 'Питання про візу та роботу', ai: 'AI-помічник', aiHint: 'Питання щодо вашої справи', whatsapp: 'WhatsApp', whatsappHint: 'Напишіть нам', call: 'Зателефонувати', callback: 'Написати нам', callbackHint: 'Ми відповімо вам', a11y: 'Доступність', a11yHint: 'Шрифт, контраст, озвучення', problem: 'Повідомити про проблему', problemHint: 'Щось не працює?', tour: 'Оглядовий тур', tourHint: 'Головне за хвилину', top: 'Угору', close: 'Закрити' },
} as const;
type Copy = (typeof COPY)[keyof typeof COPY];

const WhatsAppIcon = () => (
  <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3a.5.5 0 0 0 0-.4l-.8-1.9c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.4.8 3.2.6a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.2-.2-.5-.3Z" />
  </svg>
);

const Item = ({ icon, tone, label, hint, badge, onClick, href, external }: { icon: ReactNode; tone: string; label: string; hint?: string; badge?: number; onClick?: () => void; href?: string; external?: boolean }) => {
  const body = (
    <>
      <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${tone}`}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      {!!badge && (
        <span className="grid min-w-5 shrink-0 place-items-center rounded-full bg-danger px-1.5 text-[11px] leading-5 font-bold text-white tabular-nums" aria-hidden>
          {badge > 9 ? '9+' : badge}
        </span>
      )}
      <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
    </>
  );
  const cls = 'flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-sunken focus-visible:bg-sunken';
  return (
    <li>
      {href ? (
        <a href={href} className={cls} onClick={onClick} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>
          {body}
        </a>
      ) : (
        <button type="button" className={cls} onClick={onClick}>
          {body}
        </button>
      )}
    </li>
  );
};

/** Below this width the page has no gutter wide enough for the button: it steps aside while the reader scrolls down. */
const GUTTER_WIDTH = 1360;

/** True while the page is being read downwards (the button would lie on the cards); scrolling up or the page's end brings it back. */
const useScrolledAway = (enabled: boolean) => {
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (!enabled) return setAway(false);
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const end = y + window.innerHeight >= document.documentElement.scrollHeight - 80;
      if (window.innerWidth >= GUTTER_WIDTH || y < 80 || end) setAway(false);
      else if (Math.abs(y - last) > 8) setAway(y > last);
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [enabled]);
  return away;
};

/** Round "Kömək" button + the help list. Rendered inside the floating-actions stack; phones only unless `cabinet`. */
export const HelpFab = ({ cabinet = false }: { cabinet?: boolean }) => {
  const { i18n } = useTranslation();
  const copy: Copy = COPY[(i18n.resolvedLanguage?.slice(0, 2) ?? 'az') as keyof typeof COPY] ?? COPY.az;
  const navigate = useNavigate();
  const { data } = useSiteContent();
  const actions = useHelpActions();
  const unread = useHelpUnread();
  // "sheet": bottom sheet (phones); "menu": popover above the button (cabinet, from sm up).
  const [open, setOpen] = useState<false | 'sheet' | 'menu'>(false);
  const [scrolled, setScrolled] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  useHelpFab(cabinet);
  const away = useScrolledAway(cabinet) && !open && !unread;

  const closeMenu = () => {
    setOpen(false);
    focusBack(btnRef.current);
  };
  const menuRef = useOverlay<HTMLDivElement>(open === 'menu', closeMenu, { lockScroll: false, trapFocus: false, restoreFocus: false });
  // The popover is not modal: a press outside (or tabbing out) closes it and leaves the focus where it goes.
  useEffect(() => {
    if (open !== 'menu') return;
    const outside = (e: Event) => {
      const el = e.target as Node | null;
      if (el && !menuRef.current?.contains(el) && !btnRef.current?.contains(el)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open, menuRef]);

  const wa = data?.settings.contact?.whatsapp.replace(/\D/g, '');
  const phone = data?.settings.contact?.phone?.replace(/[^\d+]/g, '');
  const unreadLabel = unread ? copy.unread.replace('{n}', String(unread)) : undefined;

  const close = () => (open === 'menu' ? closeMenu() : setOpen(false));
  /** Close the list first (focus returns to the button), then open the feature, which takes focus. */
  const run = (fn: () => void) => {
    close();
    window.setTimeout(fn, 220);
  };
  const feature = (a: HelpAction) => () => run(() => openHelpAction(a));

  const list = (
    <ul className={clsx('space-y-0.5 px-3 py-3', open !== 'menu' && 'pb-[max(0.75rem,env(safe-area-inset-bottom))]')}>
      {actions.has('chat') && <Item icon={<Headset className="size-5" aria-hidden />} tone="chip-soft" label={copy.chat} hint={unreadLabel ?? copy.chatHint} badge={unread} onClick={feature('chat')} />}
      {actions.has('advisor') && <Item icon={<MessageCircleQuestion className="size-5" aria-hidden />} tone="chip-soft" label={copy.advisor} hint={copy.advisorHint} onClick={feature('advisor')} />}
      {actions.has('ai') && <Item icon={<Sparkles className="size-5" aria-hidden />} tone="chip-soft" label={copy.ai} hint={copy.aiHint} onClick={feature('ai')} />}
      {wa && <Item icon={<WhatsAppIcon />} tone="bg-[#25d366] text-white" label={copy.whatsapp} hint={copy.whatsappHint} href={`https://wa.me/${wa}`} external onClick={close} />}
      {phone && <Item icon={<Phone className="size-5" aria-hidden />} tone="chip-sky" label={copy.call} hint={data?.settings.contact?.phone} href={`tel:${phone}`} onClick={close} />}
      {/* The cabinet has the live chat and the case messages instead of the public message form. */}
      {!actions.has('chat') && <Item icon={<MessageSquareText className="size-5" aria-hidden />} tone="chip-sky" label={copy.callback} hint={copy.callbackHint} onClick={() => run(() => navigate('/contact#write-us'))} />}
      {actions.has('tour') && <Item icon={<Route className="size-5" aria-hidden />} tone="chip-soft" label={copy.tour} hint={copy.tourHint} onClick={feature('tour')} />}
      {actions.has('a11y') && <Item icon={<Accessibility className="size-5" aria-hidden />} tone="bg-sunken text-ink" label={copy.a11y} hint={copy.a11yHint} onClick={feature('a11y')} />}
      {actions.has('problem') && <Item icon={<Bug className="size-5" aria-hidden />} tone="bg-sunken text-ink" label={copy.problem} hint={copy.problemHint} onClick={feature('problem')} />}
      {scrolled && <Item icon={<ArrowUp className="size-5" aria-hidden />} tone="bg-sunken text-ink" label={copy.top} onClick={() => run(() => scrollToTop())} />}
    </ul>
  );

  return (
    <div className={clsx('relative', !cabinet && 'sm:hidden')}>
      <motion.button
        ref={btnRef}
        type="button"
        data-help-fab
        aria-label={unreadLabel ? `${copy.open} · ${unreadLabel}` : copy.open}
        aria-haspopup="dialog"
        aria-expanded={!!open}
        aria-controls={open === 'menu' ? menuId : undefined}
        title={cabinet ? copy.open : undefined}
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ delay: 1.2, type: 'spring' }}
        onClick={() => {
          if (open) return close();
          setScrolled(window.scrollY > 400);
          setOpen(cabinet && window.matchMedia('(min-width: 640px)').matches ? 'menu' : 'sheet');
        }}
        className={clsx(
          'relative grid place-items-center rounded-full bg-primary text-primary-contrast shadow-[var(--tv-shadow-raised)] hover:bg-primary-hover',
          cabinet
            ? // 48 px: fits into the page gutter on wide screens; the labelled pill only where there is room for it.
              'size-12 transition-opacity duration-200 motion-reduce:transition-none 2xl:flex 2xl:w-auto 2xl:gap-2 2xl:px-5 2xl:text-sm 2xl:font-semibold'
            : 'size-14',
          away && 'pointer-events-none opacity-0 focus-visible:pointer-events-auto focus-visible:opacity-100',
        )}
      >
        <LifeBuoy className={cabinet ? 'size-6' : 'size-7'} aria-hidden />
        {cabinet && (
          <span className="hidden 2xl:inline" aria-hidden>
            {copy.open}
          </span>
        )}
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] leading-5 font-bold text-white tabular-nums ring-2 ring-card" aria-hidden data-testid="help-unread">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </motion.button>

      {open === 'menu' && (
        <div
          ref={menuRef}
          id={menuId}
          role="dialog"
          aria-label={copy.title}
          tabIndex={-1}
          className="absolute right-0 bottom-full mb-3 max-h-[calc(100dvh-10rem)] w-80 overflow-y-auto overscroll-contain rounded-2xl border border-line bg-raised text-ink shadow-[var(--tv-shadow-overlay)] outline-none"
          data-testid="help-menu"
        >
          {list}
        </div>
      )}
      <Modal open={open === 'sheet'} onClose={() => setOpen(false)} title={copy.title} closeLabel={copy.close} size="sm" zIndex={85} padded={false}>
        {list}
      </Modal>
    </div>
  );
};

export default HelpFab;
