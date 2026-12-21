import clsx from 'clsx';
import { useSiteContent } from '@/lib/content';
import { useL10n } from '@/lib/l10n';
import type { SitePhotoSlot } from '@/lib/types';
import { Picture } from '@/components/ui/Picture';

/** The agency's own photo of a slot with its localized alt text; null while staff have not added one (server lib/sitePhotos.ts). */
export const useSitePhoto = (slot: SitePhotoSlot): { url: string; alt: string } | null => {
  const { data } = useSiteContent();
  const { tr } = useL10n();
  const p = data?.settings.sitePhotos?.[slot];
  return p ? { url: p.url, alt: tr(p.alt) } : null;
};

/** Framed photo of a slot; renders nothing while the slot is empty. `className` sets the aspect ratio. */
export const SitePhoto = ({ slot, sizes, className, priority }: { slot: SitePhotoSlot; sizes: string; className: string; priority?: boolean }) => {
  const p = useSitePhoto(slot);
  if (!p) return null;
  return (
    <Picture
      src={p.url}
      alt={p.alt}
      widths={[480, 800, 1200, 1600]}
      fallbackWidth={800}
      sizes={sizes}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      className={clsx('w-full rounded-3xl border border-line object-cover shadow-[var(--tv-shadow-card)]', className)}
    />
  );
};
