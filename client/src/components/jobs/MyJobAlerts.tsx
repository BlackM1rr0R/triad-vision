import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BellRing, Plus, Trash2 } from 'lucide-react';
import clsx from 'clsx';
import { buttonClass } from '@/components/ui/Button';
import { toast } from 'sonner';
import { api, errorCode } from '@/lib/api';
import { optimistic } from '@/lib/optimistic';
import { currentSiteLocale, registerCopy } from '@/i18n';
import { pagesDiscover } from '@/i18n/pagesDiscover';
import { ALERT_PLACES, ProfessionPicker, useAlertOptions } from './JobAlertForm';
import { confirmDialog } from '@/components/ui/ConfirmHost';

registerCopy(pagesDiscover);

interface MyAlert {
  id: string;
  professions: string[];
  germanLevel: string | null;
  kinds: string[];
  city: string | null;
  sentCount: number;
}
interface MineResponse {
  items: MyAlert[];
  suggested: { profession: string | null; germanLevel: string | null };
  emailNotifications: boolean;
}

/**
 * Job alerts of the signed-in client (profile → notifications): no double opt-in (the account e-mail is
 * verified), the profile's profession preselected; digests respect the e-mail notification switch.
 */
export const MyJobAlerts = ({ className }: { className?: string }) => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: options } = useAlertOptions();
  const { data } = useQuery({ queryKey: ['my-job-alerts'], queryFn: async () => (await api.get<MineResponse>('/job-alerts/mine')).data });
  const [adding, setAdding] = useState(false);
  const [professions, setProfessions] = useState<string[]>([]);
  const [germanLevel, setGermanLevel] = useState('');
  const [city, setCity] = useState('');

  useEffect(() => {
    if (!adding || !data) return;
    setProfessions(data.suggested.profession ? [data.suggested.profession] : []);
    setCity('');
    setGermanLevel(data.suggested.germanLevel && ['none', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(data.suggested.germanLevel) ? data.suggested.germanLevel : '');
  }, [adding, data]);

  const label = (key: string) => options?.professions.find((p) => p.key === key)?.label ?? key;

  const create = useMutation({
    mutationFn: async () => (await api.post('/job-alerts/mine', { professions, germanLevel: germanLevel || null, city: city.trim() || null, lng: currentSiteLocale() })).data,
    onSuccess: () => {
      toast.success(t('discover.alerts.mine.created'));
      setAdding(false);
      void qc.invalidateQueries({ queryKey: ['my-job-alerts'] });
    },
    onError: (err) => toast.error(errorCode(err) === 'TOO_MANY_ALERTS' ? t('discover.alerts.tooMany') : t('discover.alerts.error')),
  });
  // Optimistic: the alert disappears at once and comes back if the server refuses.
  const remove = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/job-alerts/mine/${id}`)).data,
    ...optimistic<MineResponse, string>(qc, {
      key: ['my-job-alerts'],
      update: (prev, id) => prev && { ...prev, items: prev.items.filter((a) => a.id !== id) },
      onError: () => toast.error(t('discover.alerts.error')),
    }),
    onSuccess: () => toast.success(t('discover.alerts.mine.removed')),
  });

  return (
    <section className={clsx('card card-pad', className)} aria-labelledby="my-job-alerts-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl chip-soft" aria-hidden>
            <BellRing className="size-5" />
          </span>
          <div>
            <h2 id="my-job-alerts-title" className="font-display text-lg font-semibold text-ink">
              {t('discover.alerts.mine.title')}
            </h2>
            <p className="mt-0.5 text-sm text-muted">{t('discover.alerts.mine.text')}</p>
          </div>
        </div>
        {!adding && (
          <button type="button" className={buttonClass({ variant: 'outline', size: 'sm' })} onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden /> {t('discover.alerts.mine.add')}
          </button>
        )}
      </div>

      {data && !data.emailNotifications && <p className="mt-4 rounded-xl border border-warning-border bg-warning-bg px-4 py-3 text-sm text-warning-fg">{t('discover.alerts.mine.notificationsOff')}</p>}

      {data && data.items.length === 0 && !adding && <p className="mt-4 text-sm text-muted">{t('discover.alerts.mine.empty')}</p>}

      {data && data.items.length > 0 && (
        <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
          {data.items.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">{a.professions.map(label).join(', ')}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {[a.city || t('discover.alerts.anyCity'), a.germanLevel, ...a.kinds.map((k) => t(`discover.alerts.kind.${k}`)), t('discover.alerts.mine.sent', { count: a.sentCount })].filter(Boolean).join(' · ')}
                </p>
              </div>
              <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm', className: 'text-danger-fg' })} disabled={remove.isPending} onClick={async () => (await confirmDialog({ message: t('ui.confirmDlg.removeNamed', { name: a.professions.map(label).join(', ') }), confirmLabel: t('ui.confirmDlg.remove') })) && remove.mutate(a.id)}>
                <Trash2 className="size-4" aria-hidden /> {t('discover.alerts.mine.remove')}
              </button>
            </li>
          ))}
        </ul>
      )}

      {adding && options && (
        <form
          className="mt-5 space-y-4 rounded-xl border border-line p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!professions.length) return void toast.error(t('discover.alerts.pickProfession'));
            create.mutate();
          }}
        >
          <ProfessionPicker options={options.professions} value={professions} onChange={setProfessions} legend={t('discover.alerts.professions')} hint={t('discover.alerts.professionsHint')} />
          <div className="max-w-xs">
            <label htmlFor="my-alert-de" className="label">
              {t('discover.alerts.german')}
            </label>
            <select id="my-alert-de" className="input" value={germanLevel} onChange={(e) => setGermanLevel(e.target.value)}>
              <option value="">{t('discover.alerts.germanAny')}</option>
              {options.germanLevels.map((l) => (
                <option key={l} value={l}>
                  {l === 'none' ? t('discover.compare.questions.german.options.none') : l}
                </option>
              ))}
            </select>
          </div>
          <div className="max-w-xs">
            <label htmlFor="my-alert-city" className="label">
              {t('discover.alerts.city')}
            </label>
            <input id="my-alert-city" className="input" maxLength={80} list="my-alert-places" autoComplete="address-level2" value={city} onChange={(e) => setCity(e.target.value)} aria-describedby="my-alert-city-hint" />
            <datalist id="my-alert-places">
              {ALERT_PLACES.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
            <p id="my-alert-city-hint" className="mt-1 text-xs text-muted">
              {t('discover.alerts.cityHint')}
            </p>
          </div>
          <div className="flex gap-2">
            <button type="submit" className="btn-primary btn-sm" disabled={create.isPending}>
              {t('discover.alerts.submit')}
            </button>
            <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' })} onClick={() => setAdding(false)}>
              {t('discover.compare.wizard.back')}
            </button>
          </div>
        </form>
      )}
    </section>
  );
};
