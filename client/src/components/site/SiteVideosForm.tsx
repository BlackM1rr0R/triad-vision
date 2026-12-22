import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Clapperboard, Save } from 'lucide-react';
import { api } from '@/lib/api';
import type { L10n, SiteVideoSlot } from '@/lib/types';
import { Spinner } from '@/components/ui/Spinner';
import { ImageField } from '@/components/admin/ImageField';
import { L10nInput } from '@/components/admin/L10nInput';
import { VideoUrlField } from '@/components/admin/VideoUrlField';
import { toastError } from '@/components/admin/labels';
import { Panel } from '@/components/admin/ui';
import { registerCopy } from '@/i18n';
import { pagesSitePhotos } from '@/i18n/pagesSitePhotos';
import { pagesDiscoverAdmin } from '@/i18n/pagesDiscoverAdmin'; // VideoUrlField's upload button text
import { SITE_VIDEO_SLOTS, readSiteVideos, siteVideoProblem, type VideoDraft } from './siteVideos';

registerCopy(pagesSitePhotos);
registerCopy(pagesDiscoverAdmin);

/**
 * Admin → Settings → site explainer videos (next to "Sayt şəkilləri"): per slot an uploaded MP4 / WebM (the
 * story-video upload, ≤ 100 MB) or a YouTube / Vimeo link, an optional poster and a title (server lib/siteVideos.ts
 * checks the same). An empty slot shows nothing on the site.
 */
export const SiteVideosForm = ({ value }: { value: unknown }) => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [drafts, setDrafts] = useState(() => readSiteVideos(value));
  const [busy, setBusy] = useState(false);
  useEffect(() => setDrafts(readSiteVideos(value)), [value]);

  const set = (slot: SiteVideoSlot, patch: Partial<VideoDraft>) => setDrafts((d) => ({ ...d, [slot]: { ...d[slot], ...patch } }));

  const save = async () => {
    for (const slot of SITE_VIDEO_SLOTS) {
      const problem = siteVideoProblem(drafts[slot]);
      if (problem) {
        toast.error(t(`siteVideos.${problem}`, { slot: t(`siteVideos.slot.${slot}.title`) }));
        return;
      }
    }
    setBusy(true);
    try {
      const body = Object.fromEntries(SITE_VIDEO_SLOTS.map((s) => [s, drafts[s].url.trim() ? { ...drafts[s], url: drafts[s].url.trim(), posterUrl: drafts[s].posterUrl || null } : null]));
      await api.put('/admin/settings/siteVideos', { value: body });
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
        id="site-videos"
        title={t('siteVideos.title')}
        icon={Clapperboard}
        actions={
          <button type="submit" className="btn-primary btn-sm" disabled={busy}>
            {busy ? <Spinner className="size-3.5" /> : <Save className="size-3.5" />} {t('admin.common.save')}
          </button>
        }
      >
        <p className="mb-4 text-sm text-muted">{t('siteVideos.intro')}</p>
        <ul className="grid gap-4 xl:grid-cols-2">
          {SITE_VIDEO_SLOTS.map((slot) => {
            const d = drafts[slot];
            return (
              <li key={slot} className="min-w-0 space-y-4 rounded-xl border border-line p-4" data-testid={`site-video-${slot}`}>
                <div>
                  <h3 className="font-sans text-sm font-semibold text-ink">{t(`siteVideos.slot.${slot}.title`)}</h3>
                  <p className="mt-0.5 text-xs text-muted">{t(`siteVideos.slot.${slot}.where`)}</p>
                </div>
                <VideoUrlField label={t('siteVideos.video')} hint={t('siteVideos.videoHint')} value={d.url} onChange={(url) => set(slot, { url })} />
                {d.url.trim() && (
                  <>
                    <L10nInput label={t('siteVideos.videoTitle')} value={d.title} onChange={(title: L10n) => set(slot, { title })} required />
                    <ImageField label={t('siteVideos.poster')} value={d.posterUrl} onChange={(posterUrl) => set(slot, { posterUrl })} />
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
    </form>
  );
};
