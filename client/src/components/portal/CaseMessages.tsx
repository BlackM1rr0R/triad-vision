import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, MessageCircle, RotateCw, SendHorizontal, X } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useL10n } from '@/lib/l10n';
import type { CaseDetail } from '@/lib/types';
import { RealtimeBridge } from '@/lib/realtime';
import { registerCopy } from '@/i18n';
import { pagesMessaging } from '@/i18n/pagesMessaging';
import { ChannelBadge, LiveDot, ReadTicks, TypingIndicator } from '@/components/messaging/ThreadBits';
import { useThread } from '@/components/messaging/useThread';
import { useAttachments } from '@/components/messaging/attachments';
import { AttachArea, AttachButton, useAttachPanel } from '@/components/messaging/AttachBar';
import { useApiError } from './useApiError';
import { MessageBody, ShowOriginalsToggle, TranslationNote } from '@/components/messagingPlus/MessageBody';
import { VoiceRecorder } from '@/components/messagingPlus/VoiceRecorder';
import { EmptyInbox } from '@/components/illustrations';
import { translatableText, useMessageTranslations, useShowOriginals } from '@/components/messagingPlus/useTranslations';
import { pagesClientPlus } from '@/i18n/pagesClientPlus';

import { pagesCabinetFlow } from '@/i18n/pagesCabinetFlow';
import { caseHref } from '@/pages/account/portal/useNextUp';
import { useOverlay } from '@/components/ui/overlay';
import { useIsPhone } from '@/components/staffMobile/useIsPhone';
import { chatRows } from './chatDays';

registerCopy(pagesCabinetFlow);
registerCopy(pagesMessaging);
registerCopy(pagesClientPlus);

/** Suggested short answers (cplus.chat.q.*), shown after a team message while the box is empty. */
const QUICK_REPLIES = ['yes', 'tomorrow', 'call', 'thanks', 'no'] as const;

/** What was typed but not sent, per case: kept while the client looks something up on another tab (memory only). */
const drafts = new Map<string, string>();

/** The part of the screen above the on-screen keyboard (iOS does not shrink fixed elements when it opens). */
const useVisibleArea = (active: boolean) => {
  const [area, setArea] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!active || !vv) return;
    const read = () => {
      // Pinch-zoom changes the visual viewport too: then the chat keeps the full screen.
      const keyboard = Math.abs(vv.scale - 1) < 0.05 && window.innerHeight - vv.height > 80;
      setArea(keyboard ? { height: vv.height, top: vv.offsetTop } : null);
    };
    read();
    vv.addEventListener('resize', read);
    vv.addEventListener('scroll', read);
    return () => {
      vv.removeEventListener('resize', read);
      vv.removeEventListener('scroll', read);
    };
  }, [active]);
  return active ? area : null;
};

/**
 * Chat between the client and the case manager. Phones: a full-screen view (back button, message box above the
 * keyboard and the safe area); larger screens: a card. Bubbles with day separators. The paperclip adds photos
 * and files to the message; what the case requires still belongs under "Sənədlər" (checks, review, locks), the panel links there. Messages arrive in realtime (SSE), sends are
 * optimistic, staff messages are marked as read while the thread is on screen, and the parent's
 * case query is refreshed when something new comes in (polling stays as a fallback).
 */
export const CaseMessages = ({ data, onChanged, onExit }: { data: CaseDetail; onChanged: () => Promise<unknown>; /** Phones: the back button and Escape of the full-screen view. */ onExit: () => void }) => {
  const { t } = useTranslation();
  const { date, dateTime } = useL10n();
  const { user } = useAuth();
  const onError = useApiError();
  const inputId = useId();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLTextAreaElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const [body, setText] = useState(() => drafts.get(data.id) ?? '');
  const setBody = (v: string) => {
    if (v) drafts.set(data.id, v);
    else drafts.delete(data.id);
    setText(v);
  };
  const att = useAttachments({ caseId: data.id, base: '/cases', meId: user?.id ?? '' });
  const attachPanel = useAttachPanel();
  const canSend = (!!body.trim() || att.ready) && !att.blocked;
  const phone = useIsPhone();
  // Focus goes to the title first, not into the message box: the keyboard opens when the client taps the box.
  const panelRef = useOverlay<HTMLElement>(phone, onExit, { initialFocus: titleRef });
  const area = useVisibleArea(phone);
  // Quick replies: one tap = one message (a double tap before the re-render would send it twice).
  const quickBusy = useRef(false);
  const [quickSending, setQuickSending] = useState(false);
  const meId = user?.id ?? '';

  const thread = useThread({ caseId: data.id, base: '/cases', initial: data.messages, meId, onNewMessage: () => void onChanged() });
  const { messages, typingName } = thread;
  const count = messages.length;
  const lastId = messages[count - 1]?.id;
  const last = messages[count - 1];
  // "Oxundu · 14:32" under the newest own message the team has read.
  const lastReadMineId = [...messages].reverse().find((m) => (m.author.id === meId || (!meId && m.author.role === 'CLIENT')) && m.readAt)?.id;
  const showQuick = !!last && last.author.id !== meId && last.author.role !== 'CLIENT' && !body.trim() && !att.items.length && !attachPanel.open;
  // Messaging plus: messages in the reader's language (translated on demand, cached on the server).
  const prefs = useShowOriginals();
  const tx = useMessageTranslations({
    scope: 'case',
    id: data.id,
    items: messages.filter((m) => !m.pending && !m.failed).map((m) => ({ id: m.id, text: translatableText(m), lang: m.lang ?? m.voice?.transcriptLang })),
  });

  // First view: at the newest message at once; a new one scrolls smoothly.
  const shown = useRef(false);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const still = !shown.current || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: el.scrollHeight, behavior: still ? 'auto' : 'smooth' });
    shown.current = true;
  }, [count, lastId, last?.failed, typingName, phone]);
  // The keyboard opened: keep the newest message in view.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && area) el.scrollTop = el.scrollHeight;
  }, [area]);
  // The box grows with the text (up to max-h).
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  }, [body, phone]);

  // Optimistic: the message appears at once (faded, clock icon) and the box is free for the next one;
  // the server's copy replaces it, a failed send stays in the thread with "resend" / "discard".
  const send = () => {
    const text = body.trim();
    if (!canSend || !user) return;
    setBody('');
    attachPanel.setOpen(false);
    thread
      .send(text, { id: user.id, firstName: user.firstName, lastName: user.lastName, role: user.role }, att.take())
      .then(() => void onChanged())
      .catch(onError);
  };

  const retry = (id: string) => {
    thread
      .retry(id)
      .then((ok) => ok && void onChanged())
      .catch(onError);
  };

  const isMine = (m: (typeof messages)[number]) => m.author.id === meId || (!meId && m.author.role === 'CLIENT');
  const own = { timeZone: undefined }; // the device's own time zone, like the day separators
  const dayLabel = (at: Date) => date(at, { ...own, day: 'numeric', month: 'long', year: at.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
  const manager = data.assignedStaff ? `${data.assignedStaff.firstName} ${data.assignedStaff.lastName}` : null;

  const view = (
    <section
      id="messages"
      ref={panelRef}
      tabIndex={phone ? -1 : undefined}
      role={phone ? 'dialog' : undefined}
      aria-modal={phone || undefined}
      aria-labelledby="messages-title"
      className={clsx('flex flex-col overflow-hidden outline-none', phone ? 'fixed inset-x-0 top-0 z-[75] h-dvh bg-card text-ink' : 'card scroll-mt-28 lg:scroll-mt-36')}
      style={area ? { height: area.height, top: area.top } : undefined}
    >
      <RealtimeBridge />
      <div className={clsx('flex shrink-0 items-center gap-3 border-b border-line', phone ? 'gap-2 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pr-4 pb-2' : 'px-6 py-4')}>
        {phone ? (
          <button type="button" onClick={onExit} className="grid size-11 shrink-0 place-items-center rounded-xl text-ink hover:bg-sunken" aria-label={t('cabFlow.chat.back')}>
            <ArrowLeft className="size-5 rtl:rotate-180" aria-hidden />
          </button>
        ) : (
          <span className="grid size-11 shrink-0 place-items-center rounded-xl chip-peach">
            <MessageCircle className="size-5" aria-hidden />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h3 id="messages-title" ref={titleRef} tabIndex={-1} className="type-card-title outline-none">
            {t('portal.messages.title')}
          </h3>
          {manager && <p className="truncate text-xs text-muted">{`${t('portal.manager')}: ${manager}`}</p>}
        </div>
        <LiveDot connected={thread.connected} />
      </div>

      <div
        ref={(el) => {
          scrollRef.current = el;
          thread.listRef(el);
        }}
        className={clsx('flex-1 overflow-y-auto overscroll-contain bg-sunken px-3 py-4 outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset sm:px-5', phone ? 'min-h-0' : 'h-[min(34rem,60vh)] min-h-40')}
        role="log"
        aria-label={t('cabFlow.chat.list')}
        tabIndex={0}
      >
        {count === 0 ? (
          <div className="flex flex-col items-center px-4 py-6 text-center">
            <EmptyInbox className="w-32" />
            <p className="mt-3 text-sm text-muted">{t('portal.messages.empty')}</p>
          </div>
        ) : (
          chatRows(messages, isMine).map(({ m, at, mine, day, sender }) => (
            <div key={m.id} className={clsx('flex flex-col', mine ? 'items-end' : 'items-start', day || sender ? 'mt-3 first:mt-0' : 'mt-1')}>
              {day && (
                <p className="mt-1 mb-3 self-center rounded-full border border-line bg-card px-3 py-1 text-xs font-semibold text-muted">
                  <time dateTime={m.createdAt}>{day === 'date' ? dayLabel(at) : t(`cabFlow.chat.${day}`)}</time>
                </p>
              )}
              {(sender || (m.channel && m.channel !== 'app')) && (
                <span className="mb-1 flex items-center gap-1.5 px-1 text-xs font-semibold text-muted">
                  {mine ? t('portal.messages.you') : t('portal.messages.team')}
                  <ChannelBadge channel={m.channel} />
                </span>
              )}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={clsx(
                  'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words whitespace-pre-line',
                  mine ? 'rounded-br-md bg-primary text-primary-contrast' : 'rounded-bl-md border border-line bg-card text-ink',
                  m.failed && 'bg-danger',
                )}
              >
                <MessageBody m={m} tx={tx} onDark={mine} />
              </motion.div>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 px-1 text-[11px] text-muted">
                <time dateTime={m.createdAt} title={dateTime(m.createdAt)}>
                  {date(at, { ...own, hour: '2-digit', minute: '2-digit' })}
                </time>
                {mine && <ReadTicks m={m} withTime={m.id === lastReadMineId} />}
                {m.failed && (
                  <>
                    <span className="text-danger-fg" role="alert">{t('messaging.chat.failed')}</span>
                    <button type="button" className="inline-flex min-h-8 items-center gap-0.5 font-semibold text-link hover:underline" onClick={() => retry(m.id)}>
                      <RotateCw className="size-3" aria-hidden /> {t('messaging.chat.retry')}
                    </button>
                    <button type="button" className="inline-flex min-h-8 items-center gap-0.5 text-muted hover:underline" onClick={() => thread.dismissFailed(m.id)}>
                      <X className="size-3" aria-hidden /> {t('messaging.chat.dismiss')}
                    </button>
                  </>
                )}
              </span>
            </div>
          ))
        )}
        <TypingIndicator name={typingName} />
        <TranslationNote tx={tx} />
      </div>
      <div className="shrink-0 border-t border-line px-4 pt-2">
        <ShowOriginalsToggle tx={tx} setter={prefs.set} />
      </div>

      {showQuick && (
        <div className="flex shrink-0 gap-2 overflow-x-auto px-3 pt-2 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label={t('cplus.chat.quick')}>
          {QUICK_REPLIES.map((k) => (
            <button
              key={k}
              type="button"
              className="min-h-9 shrink-0 rounded-full pointer-coarse:min-h-11 border border-line bg-card px-3 text-sm font-medium whitespace-nowrap text-ink transition-colors hover:border-primary hover:bg-sunken disabled:opacity-60"
              disabled={quickSending}
              onClick={() => {
                if (!user || quickBusy.current) return;
                quickBusy.current = true;
                setQuickSending(true);
                thread
                  .send(t(`cplus.chat.q.${k}`), { id: user.id, firstName: user.firstName, lastName: user.lastName, role: user.role })
                  .then(() => void onChanged())
                  .catch(onError)
                  .finally(() => {
                    quickBusy.current = false;
                    setQuickSending(false);
                  });
              }}
            >
              {t(`cplus.chat.q.${k}`)}
            </button>
          ))}
        </div>
      )}

      <AttachArea
        panel={attachPanel}
        att={att}
        className="shrink-0 px-2 pt-2 sm:px-3"
        onAdded={() => boxRef.current?.focus({ preventScroll: true })}
        hint={
          <>
            {t('chatFiles.docsHint')}{' '}
            <Link to={caseHref(data.id, 'docs', '#mine')} className="inline-flex min-h-6 items-center font-semibold text-link underline pointer-coarse:min-h-11">
              {t('chatFiles.docsLink')}
            </Link>
          </>
        }
      />
      <form
        className={clsx('flex shrink-0 flex-wrap items-end gap-1.5 p-2 sm:gap-2 sm:p-3', phone && !area && 'pb-[max(0.5rem,env(safe-area-inset-bottom))]')}
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <AttachButton panel={attachPanel} />
        <label htmlFor={inputId} className="sr-only">
          {t('portal.messages.placeholder')}
        </label>
        <textarea
          id={inputId}
          ref={boxRef}
          className="input max-h-40 min-h-11 min-w-32 flex-1 basis-32 resize-none max-md:max-h-32 max-md:text-base!"
          rows={1}
          maxLength={4000}
          placeholder={t('portal.messages.placeholder')}
          value={body}
          onChange={(e) => {
            setBody(e.target.value);
            if (e.target.value.trim()) thread.notifyTyping();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              send();
            }
          }}
        />
        <VoiceRecorder
          uploadUrl={`/messaging-plus/cases/${data.id}/voice`}
          maxMs={2 * 60 * 1000}
          onSent={(d) => {
            const m = (d as { message?: Parameters<typeof thread.upsert>[0] }).message;
            if (m) thread.upsert(m);
            void onChanged();
          }}
        />
        <button type="submit" className={clsx('btn-primary size-11 shrink-0 p-0', !body.trim() && !att.items.length && 'max-md:hidden!')} disabled={!canSend} aria-label={t('common.send')}>
          <SendHorizontal className="size-4.5" aria-hidden />
        </button>
      </form>
    </section>
  );
  return phone ? createPortal(view, document.body) : view;
};

export default CaseMessages;
