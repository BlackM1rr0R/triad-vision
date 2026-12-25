import type { ComponentType, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, CalendarCheck, CheckCircle2, ChevronRight, FilePen, FileSignature, FileText, FileUp, PenLine, Plus, Send, UserCheck, UserPlus, Wallet, type LucideIcon } from 'lucide-react';
import { buttonClass } from '@/components/ui/Button';
import { Documents, Employer, Handshake, PassportUpload, Success, type IllustrationProps } from '@/components/illustrations';
import { registerCopy } from '@/i18n';
import { pagesPortalPanels } from '@/i18n/pagesPortalPanels';
import type { PanelTask } from './tasks';

registerCopy(pagesPortalPanels);

const LOOK: Record<PanelTask['key'], { icon: LucideIcon; Art: ComponentType<IllustrationProps> }> = {
  'company.candidates': { icon: UserCheck, Art: Handshake },
  'company.sign': { icon: PenLine, Art: Documents },
  'company.forms': { icon: FileText, Art: Documents },
  'company.quotes': { icon: FileSignature, Art: Documents },
  'company.drafts': { icon: FilePen, Art: Employer },
  'company.first': { icon: Plus, Art: Employer },
  'partner.candidates': { icon: UserCheck, Art: Handshake },
  'partner.visit': { icon: CalendarCheck, Art: Handshake },
  'partner.sign': { icon: PenLine, Art: Documents },
  'partner.upload': { icon: FileUp, Art: PassportUpload },
  'partner.submit': { icon: Send, Art: PassportUpload },
  'partner.first': { icon: UserPlus, Art: Handshake },
  'agent.iban': { icon: Wallet, Art: Documents },
  'agent.first': { icon: UserPlus, Art: Handshake },
};

/**
 * The one "do this now" card at the top of the partner / employer / agent cabinet, in the look of the client cabinet's
 * next-step card (pages/account/portal/NextStepCard): the most important task with its button, the others as short
 * rows below. Without a task: a calm card that says so (`children`: optional links under it).
 */
export const NextTaskCard = ({ tasks, area, children }: { tasks: PanelTask[]; area: 'partner' | 'company' | 'agent'; children?: ReactNode }) => {
  const { t } = useTranslation();
  const [first, ...others] = tasks;

  if (!first) {
    return (
      <section className="rounded-3xl border border-line bg-card shadow-[var(--tv-shadow-card)]" aria-labelledby="panel-next-title" data-testid="panel-next">
        <div className="flex items-center gap-8 p-5 sm:p-8">
          <div className="min-w-0 flex-1">
            <p className="type-overline inline-flex items-center gap-2 text-muted">
              <span className="size-2 rounded-full bg-success" aria-hidden />
              {t('panels.state')}
            </p>
            <h2 id="panel-next-title" className="mt-2 flex items-start gap-2.5 text-xl font-semibold break-words text-ink sm:text-2xl">
              <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-success" aria-hidden />
              <span className="min-w-0">{t('panels.calm.title')}</span>
            </h2>
            <p className="mt-2 max-w-[60ch] text-muted">{t(`panels.calm.${area}`)}</p>
            {children && <div className="mt-5 flex flex-wrap gap-3">{children}</div>}
          </div>
          <Success className="hidden w-36 shrink-0 sm:block" />
        </div>
      </section>
    );
  }

  const { icon: Icon, Art } = LOOK[first.key];
  return (
    <section className="rounded-3xl border border-warning-border bg-highlight-bg" aria-labelledby="panel-next-title" data-testid="panel-next">
      <div className="p-5 sm:p-8">
        <div className="flex items-center gap-8">
          <div className="min-w-0 flex-1">
            <p className="type-overline inline-flex items-center gap-2 text-ink">
              <span className="size-2 rounded-full bg-highlight" aria-hidden />
              {t('panels.now')}
            </p>
            <h2 id="panel-next-title" className="mt-3 flex items-start gap-3 text-xl font-semibold break-words text-ink sm:text-[1.75rem] sm:leading-tight">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card text-ink sm:hidden">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0">{t(`panels.${first.key}.${first.name ? 'titleOne' : 'title'}`, { count: first.count, name: first.name })}</span>
            </h2>
            <p className="mt-2 max-w-[60ch] text-ink/80">{t(`panels.${first.key}.text`)}</p>
            <Link to={first.to} className={buttonClass({ size: 'lg', className: 'mt-5 w-full sm:w-auto' })}>
              {t(`panels.${first.key}.action`)} <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <Art className="hidden w-44 shrink-0 sm:block lg:w-52" />
        </div>
        {others.length > 0 && (
          <div className="mt-6 rounded-2xl border border-line bg-card p-2 sm:p-3">
            <h3 className="type-overline px-2 pt-1 text-muted sm:px-3">{t('panels.also')}</h3>
            <ul className="mt-1">
              {others.map((o) => {
                const RowIcon = LOOK[o.key].icon;
                return (
                  <li key={o.key}>
                    <Link to={o.to} className="group flex min-h-12 items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-sunken sm:px-3">
                      <span className="chip-soft grid size-9 shrink-0 place-items-center rounded-lg">
                        <RowIcon className="size-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1 text-sm font-semibold break-words text-ink">{t(`panels.${o.key}.${o.name ? 'titleOne' : 'title'}`, { count: o.count, name: o.name })}</span>
                      <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
};
