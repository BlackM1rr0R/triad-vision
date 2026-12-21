import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Images, Save } from 'lucide-react';
import { api } from '@/lib/api';
import type { L10n, SitePhotoSlot } from '@/lib/types';
import { Spinner } from '@/components/ui/Spinner';
import { ImageField } from '@/components/admin/ImageField';
import { L10nInput } from '@/components/admin/L10nInput';
import { toastError } from '@/components/admin/labels';
import { Panel } from '@/components/admin/ui';
import { registerCopy } from '@/i18n';
import { pagesSitePhotos } from '@/i18n/pagesSitePhotos';
import { SITE_PHOTO_SLOTS, readSitePhotos, sitePhotoProblem, type PhotoDraft } from './sitePhotos';

registerCopy(pagesSitePhotos);

/**
 * Admin → Settings → "Sayt şəkilləri": the agency's own photos for fixed places of the public site. Each photo needs
 * an alt text, an answer to "is a recognisable person shown?" and, if so, the confirmed consent (server
 * lib/sitePhotos.ts checks the same and records who confirmed it).
 */
export const SitePhotosForm = ({ value }: { value: unknown }) => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [drafts, setDrafts] = useState(() => readSitePhotos(value));
  const [busy, setBusy] = useState(false);
  useEffect(() => setDrafts(readSitePhotos(value)), [value]);

  const set = (slot: SitePhotoSlot, patch: Partial<PhotoDraft>) => setDrafts((d) => ({ ...d, [slot]: { ...d[slot], ...patch } }));

  const save = async () => {
    for (const slot of SITE_PHOTO_SLOTS) {
      const problem = sitePhotoProblem(drafts[slot]);
      if (problem) {
        toast.error(t(`sitePhotos.${problem}`, { slot: t(`sitePhotos.slot.${slot}.title`) }));
        return;
      }
    }
    setBusy(true);
    try {
      const body = Object.fromEntries(SITE_PHOTO_SLOTS.map((s) => [s, drafts[s].url ? drafts[s] : null]));
      await api.put('/admin/settings/sitePhotos', { value: body });
      await Promise.all([qc.invalidateQueries({ queryKey: ['admin-settings'] }), qc.invalidateQueries({ queryKey: ['content'] })]);
      toast.success(t('admin.settings.saved'));
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Panel
        id="site-photos"
        title={t('sitePhotos.title')}
        icon={Images}
        actions={
          <button type="submit" className="btn-primary btn-sm" disabled={busy}>
            {busy ? <Spinner className="size-3.5" /> : <Save className="size-3.5" />} {t('admin.common.save')}
          </button>
        }
      >
        <p className="mb-4 text-sm text-muted">{t('sitePhotos.intro')}</p>
        <ul className="grid gap-4 xl:grid-cols-2">
          {SITE_PHOTO_SLOTS.map((slot) => {
            const d = drafts[slot];
            return (
              <li key={slot} className="min-w-0 rounded-xl border border-line p-4" data-testid={`site-photo-${slot}`}>
                <h3 className="font-sans text-sm font-semibold text-ink">{t(`sitePhotos.slot.${slot}.title`)}</h3>
                <p className="mt-0.5 mb-3 text-xs text-muted">{t(`sitePhotos.slot.${slot}.where`)}</p>
                {/* Another photo shows other people: person and consent are asked again. */}
                <ImageField label={t('sitePhotos.photo')} value={d.url} onChange={(url) => set(slot, { url, person: null, consent: false })} />
                {d.url && (
                  <div className="mt-4 space-y-4">
                    <L10nInput label={t('sitePhotos.alt')} value={d.alt} onChange={(alt: L10n) => set(slot, { alt })} hint={t('sitePhotos.altHint')} required />
                    <fieldset>
                      <legend className="label">
                        {t('sitePhotos.person')} <span className="text-danger-fg">*</span>
                      </legend>
                      <div className="flex gap-5">
                        {([true, false] as const).map((v) => (
                          <label key={String(v)} className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink">
                            <input type="radio" name={`site-photo-person-${slot}`} className="size-4 accent-primary" checked={d.person === v} onChange={() => set(slot, { person: v, consent: false })} />
                            {t(v ? 'sitePhotos.yes' : 'sitePhotos.no')}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    {d.person && (
                      <div className="rounded-xl border border-warning-border bg-warning-bg p-3">
                        <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-sm font-medium text-ink">
                          <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" checked={d.consent} onChange={(e) => set(slot, { consent: e.target.checked })} />
                          {t('sitePhotos.consent')}
                        </label>
                        <p className="mt-1 text-xs text-ink/80">{t('sitePhotos.consentHint')}</p>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
    </form>
  );
};
