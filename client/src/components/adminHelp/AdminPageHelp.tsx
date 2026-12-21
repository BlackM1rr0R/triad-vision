import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { Accessibility, BookOpenText, Bug, ChevronDown, CircleHelp, LifeBuoy, Route } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { Spinner } from '@/components/ui/Spinner';
import { registerCopy } from '@/i18n';
import { adminSimpleCopy } from '@/i18n/adminSimple';
import { adminHelpFor, helpLocale, kbHrefFor, loadAdminHelp, type PageHelpEntry } from '@/lib/adminHelp/registry';
import { HelpGuide } from '@/components/admin/help/HelpGuide';
import { helpKeyFor } from '@/components/admin/help/helpKeys';
import { registerHelpCopy, useHelpGuides } from '@/components/admin/help/registerHelp';
import { restartTour } from '@/components/onboarding/tour';
import { ADMIN_TOUR } from '@/components/onboarding/tours';
import { useStaffNav } from '@/components/command/navPrefs';
import { openHelpAction, useHelpActions } from '@/lib/helpMenu';

registerCopy(adminSimpleCopy);
registerHelpCopy(); // adminHelpUi.*

/**
 * The one help button of the admin header ("Kömək"): a side panel with what the current page is for, three steps and
 * tips (lib/adminHelp/registry.ts; texts shared with the server KB seed), the longer guide of the section folded below
 * (components/admin/help), and links to the Knowledge Base article, all guides, the staff tour, "Problem bildir" and the
 * accessibility panel (both without a floating button in the admin panel; lib/helpMenu.ts). The texts are fetched the
 * first time they are needed.
 */
export const AdminPageHelp = () => {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  const { isModuleOn } = useStaffNav();
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<PageHelpEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const guidesReady = useHelpGuides(guideOpen);

  const load = () => {
    setFailed(false);
    void loadAdminHelp()
      .then(setEntries)
      .catch(() => setFailed(true));
  };
  useEffect(() => {
    if (open && !entries) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    setOpen(false);
    setGuideOpen(false);
  }, [pathname]);

  const entry = entries ? adminHelpFor(pathname, entries) : undefined;
  const text = entry?.text[helpLocale(i18n.language)];
  const guideKey = helpKeyFor(pathname);
  const kbOn = isModuleOn('knowledgeBase');
  const actions = useHelpActions();
  const after = (run: () => void) => () => {
    setOpen(false);
    window.setTimeout(run, 220); // after the drawer has closed and returned focus
  };
  const toolCls = 'inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-ink/80 hover:text-ink hover:underline';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        onPointerEnter={() => void loadAdminHelp().catch(() => undefined)}
        onFocus={() => void loadAdminHelp().catch(() => undefined)}
        className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold whitespace-nowrap text-ink/80 transition hover:bg-sunken hover:text-ink sm:min-h-9 sm:border sm:border-line sm:hover:border-line-strong"
        aria-label={`${t('adminHelpUi.button')}: ${t('apHelp.button')}`}
        title={t('apHelp.button')}
        aria-haspopup="dialog"
        data-tour="admin-help"
        data-help-fab
      >
        <CircleHelp className="size-[18px] sm:size-4" aria-hidden /> <span className="hidden sm:inline">{t('adminHelpUi.button')}</span>
      </button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        width="sm"
        title={
          <span className="flex items-center gap-2">
            <CircleHelp className="size-4 text-link" aria-hidden /> {text?.title ?? t('apHelp.title')}
          </span>
        }
        description={text ? t('apHelp.title') : undefined}
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1">
            {entry && kbOn && (
              <Link to={kbHrefFor(entry.route)} onClick={() => setOpen(false)} className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-link hover:underline">
                <BookOpenText className="size-4" aria-hidden /> {t('apHelp.kb')}
              </Link>
            )}
            <Link to="/admin/help" onClick={() => setOpen(false)} className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-link hover:underline">
              <LifeBuoy className="size-4" aria-hidden /> {t('adminHelpUi.allGuides')}
            </Link>
            {/* the first-login staff tour, from step 1 (components/onboarding/tours.ts ADMIN_TOUR) */}
            <button
              type="button"
              onClick={after(() => restartTour(ADMIN_TOUR))}
              className={toolCls}
            >
              <Route className="size-4" aria-hidden /> {t('pux.tour.start')}
            </button>
            {actions.has('problem') && (
              <button type="button" onClick={after(() => openHelpAction('problem'))} className={toolCls}>
                <Bug className="size-4" aria-hidden /> {t('apHelp.problem')}
              </button>
            )}
            {actions.has('a11y') && (
              <button type="button" onClick={after(() => openHelpAction('a11y'))} className={toolCls}>
                <Accessibility className="size-4" aria-hidden /> {t('apHelp.a11y')}
              </button>
            )}
          </div>
        }
      >
        {failed ? (
          <div className="space-y-3 text-sm" role="alert">
            <p>{t('apHelp.error')}</p>
            <button type="button" onClick={load} className="rounded-lg border border-line px-3 py-1.5 font-semibold hover:bg-sunken">
              {t('apHelp.retry')}
            </button>
          </div>
        ) : !entries ? (
          <div className="grid min-h-40 place-items-center text-link" role="status" aria-label={t('ui.loading')}>
            <Spinner className="size-6" />
          </div>
        ) : !text ? (
          <p className="text-sm text-muted">{t('apHelp.missing')}</p>
        ) : (
          <div className="space-y-5 text-sm leading-relaxed text-ink">
            <section>
              <h3 className="type-overline mb-1.5">{t('apHelp.purpose')}</h3>
              <p>{text.purpose}</p>
            </section>
            <section>
              <h3 className="type-overline mb-1.5">{t('apHelp.how')}</h3>
              <ol className="space-y-2">
                {text.steps.map((s, i) => (
                  <li key={i} className="flex gap-2.5">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-sunken text-xs font-semibold tabular-nums ring-1 ring-line" aria-hidden>
                      {i + 1}
                    </span>
                    <span className="pt-0.5">{s}</span>
                  </li>
                ))}
              </ol>
            </section>
            {text.tips.length > 0 && (
              <section>
                <h3 className="type-overline mb-1.5">{t('apHelp.tips')}</h3>
                <ul className="list-disc space-y-1.5 pl-5 marker:text-muted">
                  {text.tips.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
        {guideKey !== 'general' && (
          <div className="mt-6 border-t border-line pt-3">
            <button
              type="button"
              onClick={() => setGuideOpen((v) => !v)}
              aria-expanded={guideOpen}
              className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-1 text-left text-sm font-semibold text-ink hover:bg-sunken"
            >
              {t('apHelp.guide')} <ChevronDown className={clsx('size-4 text-muted transition-transform', guideOpen && 'rotate-180')} aria-hidden />
            </button>
            {guideOpen &&
              (guidesReady ? (
                <div className="pt-3">
                  <HelpGuide helpKey={guideKey} compact />
                </div>
              ) : (
                <div className="grid min-h-24 place-items-center text-link" role="status" aria-label={t('ui.loading')}>
                  <Spinner className="size-5" />
                </div>
              ))}
          </div>
        )}
      </Drawer>
    </>
  );
};
