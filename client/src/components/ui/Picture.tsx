import type { ImgHTMLAttributes } from 'react';
import { sized, srcSet } from '@/lib/img';

/**
 * Responsive photo from the image cache (lib/img.ts): AVIF first, WebP fallback, both as srcset at the given widths.
 * Not proxiable URLs (vacancy photos with own variants, SVG logos) render as a plain <img>. Always pass `sizes` and
 * keep a sized box (aspect ratio / width + height) around it, so nothing shifts while it loads.
 */
export const Picture = ({
  src,
  widths,
  sizes,
  fallbackWidth,
  ...img
}: Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet'> & { src: string; widths: number[]; sizes: string; fallbackWidth?: number }) => {
  const avif = srcSet(src, widths, 'avif');
  return (
    <picture className="contents">
      {avif && <source type="image/avif" srcSet={avif} sizes={sizes} />}
      <img src={sized(src, fallbackWidth ?? widths[Math.min(1, widths.length - 1)])} srcSet={srcSet(src, widths)} sizes={sizes} decoding="async" {...img} />
    </picture>
  );
};
