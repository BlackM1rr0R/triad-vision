import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import clsx from 'clsx';
import { ChevronDown, ChevronRight, LayoutGrid, LogOut, type LucideIcon } from 'lucide-react';
import { Menu } from '@/components/ui/Menu';
import { Modal } from '@/components/ui/Modal';
import { BottomNav } from '@/components/nav/BottomNav';
import { registerCopy } from '@/i18n';
import { pagesPortalPanels } from '@/i18n/pagesPortalPanels';
import { splitTabs } from './tasks';

registerCopy(pagesPortalPanels);

export interface PortalTab {
  to: string;
  label: string;
  icon: LucideIcon;
  match: (path: string) => boolean;
}

/**
 * Shell of the partner and employer cabinets in the look of the client cabinet (pages/account/AccountLayout): phones
 * get one compact header row and the bottom bar (four sections by importance + "More" with everything else); from md
 * up the sections are tabs in the header, the ones that do not fit behind "More". The caller passes only the tabs the
 * login may open.
 */
export const PortalShell = ({
  overline,
  title,
  subtitle,
  logo,
  status,
  actions,
  tabs,
  order,
  layoutId,
  links = [],
  logout,
  children,
}: {
  overline: string;
  title: ReactNode;
  subtitle?: ReactNode;
  logo?: ReactNode;
  /** Badge of the account (employer: "checked", "in review"). */
  status?: ReactNode;
  /** Right side of the header (notification bell). */
  actions?: ReactNode;
  tabs: PortalTab[];
  /** Paths by importance: which sections stay visible. */
  order: readonly string[];
  layoutId: string;
  /** Links to other areas (agent cabinet): header on wide screens, "More" on phones. */
  links?: { to: string; label: string; icon: LucideIcon }[];
  /** Sign-out: header from md up (and on phones when there is no bottom bar), otherwise in the phones' "More" sheet. */
  logout?: { label: string; run: () => void };
  children: ReactNode;
}) => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const phone = splitTabs(tabs, order, 4);
  // Something besides sections (another area, sign-out) also lives in "More": then at most four sections stay in the bar.
  const extras = links.length > 0 || !!logout;
  const bar = extras && phone.main.length > 4 ? { main: phone.main.slice(0, 4), rest: phone.main.slice(4) } : phone;
  const more = bar.rest.length > 0 || extras;

  const tabClass = (active: boolean) =>
    clsx(
      'relative flex min-h-12 shrink-0 items-center gap-2 rounded-t-xl px-3.5 py-3 text-sm font-semibold whitespace-nowrap transition-colors lg:px-4',
      active ? 'text-primary' : 'text-muted hover:bg-sunken hover:text-ink',
    );
  const underline = (max: number) => (
    <motion.span layoutId={`${layoutId}-${max}`} className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-highlight" transition={{ type: 'spring', stiffness: 420, damping: 34 }} aria-hidden />
  );
  const tabRow = (max: number, visible: string) => {
    const { main, rest } = splitTabs(tabs, order, max);
    const hiddenActive = rest.find((tab) => tab.match(pathname));
    return (
      <nav className={clsx('-mx-2 mt-6 hidden border-t border-line pt-1', visible)} aria-label={overline}>
        <div className="flex min-w-0 gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {main.map((tab) => {
            const active = tab.match(pathname);
            return (
              <Link key={tab.to} to={tab.to} className={tabClass(active)} aria-current={active ? 'page' : undefined}>
                {active && underline(max)}
                <tab.icon className="relative size-4 shrink-0" aria-hidden />
                <span className="relative">{tab.label}</span>
              </Link>
            );
          })}
        </div>
        {rest.length > 0 && (
          <Menu
            label={t('panels.all')}
            widthClassName="min-w-56"
            trigger={
              <button type="button" className={tabClass(!!hiddenActive)}>
                {hiddenActive && underline(max)}
                <LayoutGrid className="relative size-4 shrink-0" aria-hidden />
                <span className="relative">{hiddenActive ? `${t('panels.more')} · ${hiddenActive.label}` : t('panels.more')}</span>
                <ChevronDown className="relative size-4 shrink-0" aria-hidden />
              </button>
            }
            items={rest.map((tab) => ({ key: tab.to, label: tab.label, icon: tab.icon, to: tab.to }))}
          />
        )}
      </nav>
    );
  };
  const row = 'flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left font-semibold text-ink transition-colors hover:bg-sunken focus-visible:bg-sunken';
  const rowIcon = (Icon: LucideIcon, active = false) => (
    <span className={clsx('grid size-10 shrink-0 place-items-center rounded-xl', active ? 'bg-primary text-primary-contrast' : 'chip-soft')}>
      <Icon className="size-5" aria-hidden />
    </span>
  );
  const sheetLink = (l: { to: string; label: string; icon: LucideIcon }, active = false) => (
    <li key={l.to}>
      <Link to={l.to} className={row} aria-current={active ? 'page' : undefined} onClick={() => setMoreOpen(false)}>
        {rowIcon(l.icon, active)}
        <span className="min-w-0 flex-1">{l.label}</span>
        <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
      </Link>
    </li>
  );

  return (
    <div className="min-h-screen bg-canvas pt-20 pb-10 sm:pt-28 sm:pb-16 lg:pt-40">
      <div className="container-x">
        {/* z-40: the header is its own stacking context (view-transition-name); its popovers must stay above the page. */}
        <header className="vt-portal-header relative z-40 rounded-3xl border border-line bg-card px-3.5 py-2.5 shadow-[var(--tv-shadow-card)] sm:px-8 sm:pt-7 sm:pb-6 md:pb-0">
          <div className="flex items-center gap-3 sm:items-start sm:gap-4">
            {logo}
            <div className="min-w-0 flex-1">
              <p className="type-overline hidden items-center gap-2 text-muted sm:inline-flex">
                <span className="size-1.5 rounded-full bg-highlight" aria-hidden />
                {overline}
              </p>
              <h1 className="type-page-title break-words text-ink max-sm:line-clamp-2 max-sm:text-lg max-sm:leading-tight sm:mt-2">{title}</h1>
              {subtitle && <p className="mt-0.5 truncate text-xs text-muted sm:mt-1 sm:text-sm">{subtitle}</p>}
              {status && <div>{status}</div>}
            </div>
            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              {links.map(({ to, label, icon: Icon }) => (
                <Link key={to} to={to} className="hidden min-h-11 items-center gap-1.5 rounded-xl border border-line-strong px-3.5 text-sm font-semibold text-ink transition-colors hover:bg-sunken md:inline-flex">
                  {label} <Icon className="size-4" aria-hidden />
                </Link>
              ))}
              {actions}
              {logout && (
                <button
                  type="button"
                  onClick={logout.run}
                  className={clsx('min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-muted transition-colors hover:bg-sunken hover:text-ink md:inline-flex', tabs.length > 0 ? 'hidden' : 'inline-flex')}
                >
                  <LogOut className="size-4" aria-hidden /> <span className="max-lg:sr-only">{logout.label}</span>
                </button>
              )}
            </div>
          </div>

          {/* As many tabs as fit in one line: four on tablets, six on wide screens. */}
          {tabs.length > 0 && tabRow(4, 'md:flex xl:hidden')}
          {tabs.length > 0 && tabRow(6, 'xl:flex')}
        </header>

        <div className="mt-4 space-y-4 sm:mt-6 sm:space-y-6 lg:mt-8">{children}</div>
      </div>

      {tabs.length > 0 && (
        <BottomNav
          items={[
            ...bar.main.map((tab) => ({ key: tab.to, label: tab.label, icon: tab.icon, to: tab.to, active: tab.match(pathname) })),
            ...(more ? [{ key: 'more', label: t('panels.more'), icon: LayoutGrid, onClick: () => setMoreOpen(true), expanded: moreOpen, active: bar.rest.some((tab) => tab.match(pathname)) }] : []),
          ]}
        />
      )}
      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title={t('panels.all')} size="sm" padded={false}>
        <ul className="space-y-0.5 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {bar.rest.map((tab) => sheetLink(tab, tab.match(pathname)))}
          {links.map((l) => sheetLink(l))}
          {logout && (
            <li>
              <button type="button" className={row} onClick={logout.run}>
                {rowIcon(LogOut)}
                <span className="min-w-0 flex-1">{logout.label}</span>
              </button>
            </li>
          )}
        </ul>
      </Modal>
    </div>
  );
};
