import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { ArrowRight, Ban, CheckCircle2, MailWarning, PauseCircle, Users, type LucideIcon } from 'lucide-react';
import { useClientOnly } from '@/lib/ssr';
import { currentHref } from '@/lib/auth';
import { scrollBehavior } from '@/lib/smoothScroll';
import { buttonClass } from '@/components/ui/Button';
import { fmtDate } from '@/components/admin/labels';
import { useBodyScrollLocked, useSoftKeyboardOpen } from '@/components/nav/BottomNav'; // also brings BottomNav.css (html.has-bottom-nav lifts the floating buttons)
import type { ApplyState } from './applyState';

/** True while the element with this id is (partly) on the screen. Starts as true: the bar appears once we know it is not. */
const useOnScreen = (id: string) => {
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    const el = document.getElementById(id);
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [id]);
  return seen;
};

const StateText = ({ icon: Icon, tone, children }: { icon: LucideIcon; tone: string; children: ReactNode }) => (
  <p className={clsx('flex min-w-0 items-center gap-2 text-sm leading-snug font-semibold', tone)}>
    <Icon className="size-5 shrink-0" aria-hidden /> <span className="line-clamp-2">{children}</span>
  </p>
);

/**
 * Phones (< 768 px): bar at the bottom of the vacancy page with the salary and the one action of the apply box
 * (applyState.ts: the same state, the same target). When nobody can apply it only says why. Away while the apply box
 * itself is on the screen, the keyboard is open or a dialog is up. Uses the bottom-nav mechanism
 * (html.has-bottom-nav): the page gets bottom padding and the help button, compare tray and cookie banner move above it.
 */
export const ApplyBar = ({
  state,
  salary,
  appliedAt,
  activeCaseId,
  onApply,
}: {
  state: ApplyState;
  salary: string;
  appliedAt?: string;
  activeCaseId?: string;
  /** Opens the form in the apply box (the box is scrolled to here). */
  onApply: () => void;
}) => {
  const { t } = useTranslation();
  const location = useLocation();
  const client = useClientOnly();
  const boxOnScreen = useOnScreen('apply-box');
  const keyboard = useSoftKeyboardOpen();
  const locked = useBodyScrollLocked();
  const shown = state !== 'loading' && state !== 'otherRole';
  const hidden = boxOnScreen || keyboard || locked;

  useEffect(() => {
    if (!shown) return;
    const html = document.documentElement;
    html.classList.add('has-bottom-nav');
    return () => html.classList.remove('has-bottom-nav', 'bnav-hidden');
  }, [shown]);
  useEffect(() => {
    if (shown) document.documentElement.classList.toggle('bnav-hidden', hidden);
  }, [shown, hidden]);

  if (!client || !shown) return null;

  const toBox = () => document.getElementById('apply-box')?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  const cta = buttonClass({ className: 'shrink-0' });
  const link = 'inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-link';
  const pay = salary && (
    <p className="min-w-0 font-display text-base leading-tight font-semibold text-ink">
      {salary}
      <span className="block font-sans text-xs font-medium text-muted">{t('jobsArea.common.perMonth')}</span>
    </p>
  );

  const body = () => {
    switch (state) {
      case 'deactivated':
        return <StateText icon={PauseCircle} tone="text-muted">{t('vacActive.badgeLong')}</StateText>;
      case 'full':
        return <StateText icon={Ban} tone="text-warning-fg">{t('vacPlaces.fullTitle')}</StateText>;
      case 'applied':
        return (
          <>
            <StateText icon={CheckCircle2} tone="text-success-fg">{t('jobsArea.detail.applied', { date: fmtDate(appliedAt) })}</StateText>
            <Link to="/account/applications" className={link}>
              {t('jobsArea.detail.myApplications')}
            </Link>
          </>
        );
      case 'activeCase':
        return (
          <>
            <StateText icon={CheckCircle2} tone="text-ink">{t('jobsArea.detail.activeCaseTitle')}</StateText>
            {activeCaseId && (
              <Link to={`/account/cases/${activeCaseId}`} className={link}>
                {t('jobsArea.detail.activeCaseCta')}
              </Link>
            )}
          </>
        );
      case 'verifyEmail':
        return <StateText icon={MailWarning} tone="text-warning-fg">{t('jobsArea.detail.verifyTitle')}</StateText>;
      case 'signedOut':
        return (
          <>
            {pay}
            <Link to="/login" state={{ from: currentHref(location) }} className={cta}>
              {t('homeX.job.apply')} <ArrowRight className="size-4" aria-hidden />
            </Link>
          </>
        );
      case 'referrer':
        return (
          <>
            {pay}
            <button type="button" className={cta} onClick={toBox}>
              <Users className="size-4" aria-hidden /> {t('jobsArea.detail.registerClient')}
            </button>
          </>
        );
      default:
        return (
          <>
            {pay}
            <button
              type="button"
              className={cta}
              onClick={() => {
                onApply();
                toBox();
              }}
            >
              {state === 'reapply' ? t('jobsArea.detail.reapply') : t('homeX.job.apply')} <ArrowRight className="size-4" aria-hidden />
            </button>
          </>
        );
    }
  };

  // Portal to <body>: above the footer and outside the page's own stacking context, like the bottom navigation.
  return createPortal(
    <section
      aria-label={t('homeX.job.applyBar')}
      data-testid="apply-bar"
      className={clsx(
        'fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] text-ink shadow-[0_-8px_24px_-18px_rgba(5,15,36,0.35)] transition-[transform,visibility] duration-200 motion-reduce:transition-none md:hidden',
        hidden && 'invisible translate-y-full',
      )}
    >
      <div className="container-x flex h-16 items-center justify-between gap-3">{body()}</div>
    </section>,
    document.body,
  );
};
