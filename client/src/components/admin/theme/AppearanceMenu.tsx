import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { Check, Palette } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { DensityToggle } from '@/components/ui/DensityToggle';
import { useAuth } from '@/lib/auth';
import { registerCopy } from '@/i18n';
import { adminSimpleCopy } from '@/i18n/adminSimple';
import { useStaffNav, type StaffLanding } from '@/components/command/navPrefs';
import { isVisible, navItemById } from '@/components/command/navRegistry';
import { ACCENTS, TEXT_SIZES } from './look';

registerCopy(adminSimpleCopy); // alook.*

const Group = ({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) => (
  <section>
    <h3 className="text-sm font-semibold text-ink">{title}</h3>
    {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    <div className="mt-2">{children}</div>
  </section>
);

const Choice = ({ on, onClick, children, label }: { on: boolean; onClick: () => void; children: ReactNode; label?: string }) => (
  <button
    type="button"
    aria-pressed={on}
    aria-label={label}
    onClick={onClick}
    className={clsx(
      'inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors',
      on ? 'border-line-strong bg-sunken text-ink shadow-[inset_0_0_0_1px_var(--color-line-strong)]' : 'border-line bg-card text-ink hover:border-line-strong',
    )}
  >
    {children}
  </button>
);

/**
 * "Görünüş": the own look of the admin panel, kept per user on the server (navPrefs `ui`): text size, accent colour,
 * plus the table density (lib/theme, per browser) and the start page of /admin (navPrefs `landing`).
 */
export const AppearanceMenu = ({ variant = 'icon', className }: { variant?: 'icon' | 'row'; className?: string }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { ui, setUi, landing, setLanding, modules } = useStaffNav();
  const [open, setOpen] = useState(false);
  const pages: { id: StaffLanding; nav: string }[] = [
    { id: 'today', nav: 'today' },
    { id: 'myday', nav: 'myDay' },
    { id: 'dashboard', nav: 'dashboard' },
  ];
  const starts = pages.filter((p) => {
    const item = navItemById(p.nav);
    return !!item && isVisible(item, user?.role, modules);
  });
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={variant === 'icon' ? t('alook.title') : undefined}
        title={variant === 'icon' ? t('alook.title') : undefined}
        className={clsx(
          variant === 'icon'
            ? 'grid size-10 shrink-0 place-items-center rounded-[var(--tv-radius-control)] text-muted transition hover:bg-sunken hover:text-ink'
            : 'flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-muted transition hover:bg-line/60 hover:text-ink',
          className,
        )}
      >
        <Palette className={variant === 'icon' ? 'size-[18px]' : 'size-4 shrink-0'} aria-hidden /> {variant === 'row' && t('alook.title')}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={t('alook.title')} description={t('alook.hint')} size="sm" zIndex={95}>
        <div className="space-y-5">
          <Group title={t('alook.text')}>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t('alook.text')}>
              {TEXT_SIZES.map((s, i) => (
                <Choice key={s} on={(ui.textSize ?? 'normal') === s} onClick={() => setUi({ textSize: s })}>
                  <span aria-hidden style={{ fontSize: 13 + i * 3 }}>
                    A
                  </span>{' '}
                  {t(`alook.sizes.${s}`)}
                </Choice>
              ))}
            </div>
          </Group>
          <Group title={t('alook.accent')}>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t('alook.accent')}>
              {ACCENTS.map((a) => {
                const on = (ui.accent ?? 'default') === a.id;
                return (
                  <Choice key={a.id} on={on} onClick={() => setUi({ accent: a.id })}>
                    <span className="grid size-5 place-items-center rounded-full text-white ring-1 ring-line-strong" style={{ background: a.swatch }} aria-hidden>
                      {on && <Check className="size-3" />}
                    </span>
                    {t(`alook.accents.${a.id}`)}
                  </Choice>
                );
              })}
            </div>
          </Group>
          <Group title={t('alook.density')}>
            <DensityToggle variant="segmented" />
          </Group>
          <Group title={t('alook.start')} hint={t('alook.startHint')}>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t('alook.start')}>
              <Choice on={!landing} onClick={() => setLanding(null)}>
                {t('alook.startAuto')}
              </Choice>
              {starts.map((p) => (
                <Choice key={p.id} on={landing === p.id} onClick={() => setLanding(p.id)}>
                  {t(navItemById(p.nav)!.labelKey)}
                </Choice>
              ))}
            </div>
          </Group>
        </div>
      </Modal>
    </>
  );
};
