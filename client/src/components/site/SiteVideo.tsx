import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { Play } from 'lucide-react';
import { useSiteContent } from '@/lib/content';
import { useL10n } from '@/lib/l10n';
import { sized } from '@/lib/img';
import { registerCopy } from '@/i18n';
import { pagesSitePhotos } from '@/i18n/pagesSitePhotos';
import type { SiteVideoSlot } from '@/lib/types';
import { storyEmbed } from './videoEmbed';

registerCopy(pagesSitePhotos);

/**
 * Explainer video of a slot (Admin → Settings → site videos, server lib/siteVideos.ts). Renders nothing while the
 * slot is empty. Nothing is loaded before a click: an uploaded file uses preload="none", YouTube / Vimeo appear behind a
 * poster button (no third-party request until then); never autoplays on its own. Fixed 16:9 box (no layout shift).
 */
export const SiteVideo = ({ slot, className }: { slot: SiteVideoSlot; className?: string }) => {
  const { t } = useTranslation();
  const { tr } = useL10n();
  const { data } = useSiteContent();
  const [playing, setPlaying] = useState(false);
  const v = data?.settings.siteVideos?.[slot];
  const embed = storyEmbed(v?.url);
  if (!v || !embed) return null;
  const title = tr(v.title);
  const poster = v.posterUrl ? sized(v.posterUrl, 1200) : embed.kind === 'iframe' ? embed.thumb : null;

  let player;
  if (embed.kind === 'file') {
    player = (
      <video src={embed.src} poster={poster ?? undefined} controls playsInline preload="none" className="aspect-video w-full bg-black" aria-label={title}>
        <track kind="captions" />
      </video>
    );
  } else if (playing) {
    player = (
      <iframe
        src={embed.src}
        title={title}
        className="aspect-video w-full bg-black"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    );
  } else {
    player = (
      <button type="button" onClick={() => setPlaying(true)} className="group relative block aspect-video w-full overflow-hidden bg-navy-900 text-left" aria-label={t('siteVideos.play', { title })}>
        {poster ? <img src={poster} alt="" width={1200} height={675} loading="lazy" decoding="async" className="size-full object-cover" /> : null}
        <span className="absolute inset-0 bg-navy-950/15" aria-hidden />
        <span className="absolute inset-0 grid place-items-center" aria-hidden>
          <span className="grid size-16 place-items-center rounded-full bg-card text-ink shadow-[var(--tv-shadow-raised)] transition group-hover:scale-105">
            <Play className="ml-1 size-7 fill-current" />
          </span>
        </span>
        <span className="absolute right-3 bottom-3 rounded bg-black/55 px-2 py-0.5 text-[11px] text-white">{t('siteVideos.playNote', { provider: embed.provider })}</span>
      </button>
    );
  }
  return (
    <figure className={clsx('mx-auto w-full max-w-3xl overflow-hidden rounded-3xl border border-line bg-card shadow-[var(--tv-shadow-card)]', className)}>
      {player}
      {title && <figcaption className="px-5 py-3 text-sm font-semibold text-ink">{title}</figcaption>}
    </figure>
  );
};

export default SiteVideo;
