import { Link, useLocation, useOutlet } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import type { LucideIcon } from 'lucide-react';
import { BookUser, Cake, House } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { ClientAvatar } from '@/components/ui/ClientAvatar';
import { hiddenBadge, navSlots, toolOfLocation, toolPath } from '@/lib/portalTools';
import { profileCompleteness } from '@/components/portal/profileFields';
import { ProgressRing } from '@/components/portal/ProgressRing';
import { usePortalNav } from '@/components/portal/usePortalNav';
import { ALL_TOOLS_ICON, TOOL_ICON, stageLabel, toolLabel } from '@/components/portal/portalToolMeta';
import { registerCopy, registerLazyCopy } from '@/i18n';
import pagesAccount from '@/i18n/pagesAccount?lazy-copy';
import { VerifyBanner } from '@/components/auth/VerifyBanner';
import pagesJobs from '@/i18n/pagesJobs?lazy-copy';
import pagesJourney from '@/i18n/pagesJourney?lazy-copy';
import { pagesSign } from '@/i18n/pagesSign';
import AiLauncher from '@/components/ai/AiLauncher';
import { lazy, Suspense } from 'react';
import { BottomNavPortal } from '@/components/nav/BottomNavPortal';
import { CLIENT_TOUR, TourHost, TourRestartButton } from '@/components/onboarding';
import { pagesPortalUx } from '@/i18n/pagesPortalUx';
import { pagesPortalNav } from '@/i18n/pagesPortalNav';
import { pagesWaitingRoom } from '@/i18n/pagesWaitingRoom';
import { pagesPortalStage } from '@/i18n/pagesPortalStage';
import { FamilySwitcher } from '@/components/portal/FamilySwitcher'; // family member cases: "Mən" / spouse / child chips
import { OfflineBadge } from '@/components/offline/OfflineBadge'; // "no internet — offline documents" strip
import { openActions } from '@/components/notifications/center/clientGroups';
import { NotificationBell } from '@/components/notifications/center/NotificationCenter'; // header bell: notification center panel
import { PageHelpButton } from '@/components/pageHelp/PageHelpButton'; // page help "?" (what is this page)
import { ApprovedCelebration } from './portal/ApprovedCelebration';
import { GreetingLine } from '@/components/portal/GreetingLine'; // days since the case started, destination city once it may be shown
import { StatusLine } from '@/components/portal/StatusLine'; // plain status line: stage + what is required from the client // visa approved: one-time celebration screen

registerLazyCopy(pagesAccount, pagesJobs, pagesJourney); // only the copy of the language in use, awaited before the page renders (vite/lazyCopy.ts)
registerCopy(pagesSign);
registerCopy(pagesPortalUx);
registerCopy(pagesPortalNav);
registerCopy(pagesWaitingRoom);
registerCopy(pagesPortalStage);
const CabinetLiveChat = lazy(() => import('@/components/livechat/CabinetLiveChat')); // "Canlı dəstək": live chat with the team (read receipts, transcript to the case)

const Badge = ({ count, label }: { count: number; label: string }) => (
  <AnimatePresence>
    {count > 0 && (
      <motion.span
        key="badge"
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        exit={{ scale: 0 }}
        className="relative grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1.5 text-[11px] leading-none font-bold text-white"
      >
        <span aria-hidden>{count > 99 ? '99+' : count}</span>
        <span className="sr-only">{label}</span>
      </motion.span>
    )}
  </AnimatePresence>
);

/** One pill of the section bar (desktop) or the sub-tab row. */
const NavPill = ({
  to,
  label,
  icon: Icon,
  active,
  within,
  badge,
  badgeLabel,
  tour,
  layoutId,
  small,
}: {
  to: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  /** The open page belongs to this pill but is not its own link target ("All tools · CV"): aria-current="true". */
  within?: boolean;
  badge: number;
  badgeLabel: string;
  tour?: string;
  layoutId: string;
  small?: boolean;
}) => (
  <Link
    to={to}
    className={clsx(
      'relative flex shrink-0 snap-start items-center gap-2 font-semibold whitespace-nowrap transition-colors',
      small ? 'min-h-11 rounded-full px-3.5 py-2 text-sm' : 'min-h-12 rounded-t-xl px-3.5 py-3 text-sm sm:px-4',
      active ? 'text-primary' : 'text-muted hover:bg-sunken hover:text-ink',
    )}
    aria-current={active ? (within ? 'true' : 'page') : undefined}
    data-tour={tour}
  >
    {active && (
      <motion.span
        layoutId={layoutId}
        className={small ? 'absolute inset-0 rounded-full border border-line bg-sunken' : 'absolute inset-x-2 -bottom-px h-[3px] rounded-full bg-highlight'}
        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        aria-hidden
      />
    )}
    <Icon className="relative size-4 shrink-0" aria-hidden />
    <span className="relative">{label}</span>
    <Badge count={badge} label={badgeLabel} />
  </Link>
);

/**
 * Client portal shell, stage-based: five tabs, the same on phones (BottomNavPortal) and desktops — Home, three tools
 * the server features for the client's stage (GET /api/account/next-step → portal.featured, lib/account/portalStage.ts;
 * picked by navSlots) and "All tools" (/account/all), where everything else lives. A page outside the five tabs marks
 * "All tools" and names itself there ("Bütün imkanlar · CV").
 */
export default function AccountLayout() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { pathname, search } = useLocation();
  const outlet = useOutlet();
  const nav = usePortalNav();
  const isClient = user?.role === 'CLIENT';
  const completeness = profileCompleteness(user);

  const here = toolOfLocation(pathname, search);
  const linkCtx = { caseId: nav.caseId, caseCount: nav.caseCount, approvedCaseId: nav.approvedCaseId };
  const menu = navSlots(nav.featured, linkCtx);
  // The open page when it is none of the tabs: named on the "All tools" tab.
  const outside = here && here !== 'home' && here !== 'all' && !menu.includes(here) ? here : null;
  const allBadge = hiddenBadge(menu, nav.badges);
  const countLabel = (n: number) => t('pux.nav.badge', { count: n });

  return (
    <div className="min-h-screen bg-canvas pt-20 pb-10 sm:pt-28 sm:pb-16 lg:pt-40">
      <div className="container-x">
        {/* z-30: the header is its own stacking context (view-transition-name), so the notification panel and
            other header popovers only stay above the page content below when the header itself is lifted. */}
        <header className="vt-portal-header relative z-40 rounded-3xl border border-line bg-card px-3.5 py-2.5 shadow-[var(--tv-shadow-card)] sm:px-8 sm:pt-7 md:pb-0">
          <div>
            {/* Phones: one compact row (name, help, bell, profile ring); the e-mail address stays in the profile and
                the guided tour in the "Kömək" menu, so the next-step card starts higher. From sm up: the full header. */}
            <div className="flex items-center gap-2 sm:items-start sm:gap-4">
              <div className="min-w-0 flex-1">
                <motion.span className="type-overline hidden flex-wrap items-center gap-x-2 gap-y-0.5 text-muted sm:inline-flex" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                  <span className="size-1.5 rounded-full bg-highlight" aria-hidden />
                  <span className="whitespace-nowrap">{t('portal.title')}</span>
                  {isClient && nav.overview && <span className="font-semibold normal-case"> · {nav.portalStage ? stageLabel(t, nav.portalStage) : t(`pnav.stage.${nav.stage}`)}</span>}
                </motion.span>
                <motion.h1
                  className="type-page-title break-words text-ink max-sm:line-clamp-2 max-sm:text-lg max-sm:leading-tight sm:mt-2"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.05 }}
                >
                  {t('portal.hello')}, {user?.firstName}
                </motion.h1>
                {isClient && <GreetingLine nav={nav} />}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {/* Page help "?" for the open portal page (lib/pageHelp; nothing on pages without a text). */}
                <PageHelpButton />
                {/* Notification center bell (left of the profile ring; settings live in the profile). */}
                {isClient && <NotificationBell allTo="/account/notifications" prefsTo="/account/profile" actions={openActions(nav.next.data)} />}
                {isClient && (
                  <Link
                    to="/account/profile"
                    className="group flex min-h-11 items-center gap-3 rounded-2xl transition-colors hover:bg-sunken sm:ml-3 sm:py-1 sm:pr-1 sm:pl-3"
                    aria-label={`${t('accountPage.header.profile')}: ${completeness.percent}% ${t('accountPage.header.complete')}`}
                    data-tour="portal-profile"
                  >
                    <span className="hidden text-right sm:block">
                      <span className="block text-xs font-semibold text-muted">{t('accountPage.header.profile')}</span>
                      <span className="block text-sm font-semibold whitespace-nowrap text-ink">
                        {completeness.percent < 100 ? t('accountPage.header.completeProfile') : `${completeness.percent}% ${t('accountPage.header.complete')}`}
                      </span>
                    </span>
                    {user && <ClientAvatar client={user} size="lg" className="max-sm:hidden!" />}
                    <ProgressRing percent={completeness.percent} size={44} stroke={4} className="sm:hidden">
                      {/* With a profile photo: the photo inside the ring (the number stays in the link's name). */}
                      {user?.avatarUpdatedAt ? <ClientAvatar client={user} size="sm" /> : <span className="text-xs font-semibold text-ink tabular-nums">{completeness.percent}%</span>}
                    </ProgressRing>
                    <ProgressRing percent={completeness.percent} size={52} stroke={5} className="max-sm:hidden" />
                  </Link>
                )}
              </div>
            </div>
            {user?.email && (
              <p className="mt-1 hidden flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted sm:flex">
                <span className="min-w-0 truncate">{user.email}</span>
                {user.birthDate && (
                  <span className="inline-flex items-center gap-1.5">
                    <Cake className="size-3.5" aria-hidden />
                    <span className="sr-only">{t('accountPage.header.birthDate')}: </span>
                    {user.birthDate.split('-').reverse().join('.')}
                  </span>
                )}
                {user.passportNumber && (
                  <span className="inline-flex items-center gap-1.5 font-mono tracking-wide">
                    <BookUser className="size-3.5" aria-hidden />
                    <span className="sr-only">{t('accountPage.header.passport')}: </span>
                    {user.passportNumber}
                  </span>
                )}
                <TourRestartButton tourId={CLIENT_TOUR} className="min-h-8 rounded-lg text-muted hover:text-ink" />
              </p>
            )}

            {/* What happens now and whether something is required from the client (lib/account/statusLine). */}
            {isClient && <StatusLine className="mt-2 sm:mt-4" home={here === 'home'} />}

            {isClient && <FamilySwitcher className="mt-3 sm:mt-4" />}

            {/* Stage menu: tablet / desktop (phones: bottom bar). */}
            <nav
              className="-mx-2 mt-6 hidden snap-x gap-1 overflow-x-auto border-t border-line pt-1 [scrollbar-width:none] sm:mt-7 md:flex [&::-webkit-scrollbar]:hidden"
              aria-label={t('pstage.nav.label')}
              data-tour="portal-stage-nav"
            >
              <NavPill
                to="/account"
                label={t('pstage.nav.home')}
                icon={House}
                active={here === 'home'}
                badge={nav.badges.actions}
                badgeLabel={countLabel(nav.badges.actions)}
                tour="portal-tab-home"
                layoutId="portal-section"
              />
              {menu.map((k) => (
                <NavPill
                  key={k}
                  to={toolPath(k, linkCtx) ?? `${pathname}${search}`}
                  label={toolLabel(t, k)}
                  icon={TOOL_ICON[k]}
                  active={k === here}
                  badge={nav.toolBadges(k)}
                  badgeLabel={countLabel(nav.toolBadges(k))}
                  tour={`portal-tool-${k}`}
                  layoutId="portal-section"
                />
              ))}
              <NavPill
                to="/account/all"
                label={outside ? `${t('pstage.nav.all')} · ${toolLabel(t, outside)}` : t('pstage.nav.all')}
                icon={ALL_TOOLS_ICON}
                active={here === 'all' || !!outside}
                within={!!outside}
                badge={allBadge}
                badgeLabel={t('pstage.nav.allBadge', { count: allBadge })}
                tour="portal-all"
                layoutId="portal-section"
              />
            </nav>
          </div>
        </header>

        <VerifyBanner className="mt-6" />
        {isClient && <OfflineBadge className="mt-4" />}

        <div className="mt-4 sm:mt-6 lg:mt-8">
          {/* Tab change: mount at once and fade in (CSS, compositor only) instead of waiting for an exit animation. */}
          <div key={pathname} className="page-in">
            {outlet}
          </div>
        </div>
      </div>
      {isClient && <AiLauncher />}
      {isClient && (
        <Suspense fallback={null}>
          <CabinetLiveChat />
        </Suspense>
      )}
      {isClient && <ApprovedCelebration />}
      <BottomNavPortal />
      <TourHost helpTour={CLIENT_TOUR} />
    </div>
  );
}
