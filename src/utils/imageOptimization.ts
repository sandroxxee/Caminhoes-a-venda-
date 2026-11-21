/**
 * Pure utilities for WebP source derivation, responsive srcSet generation,
 * and fallback handling for OptimizedImage.
 */

export type ImageVariant = 'card' | 'thumb' | 'hero' | 'detail';

export interface ResolvedImageSources {
  /** Whether a <source type="image/webp"> element should be rendered */
  canUseWebpSource: boolean;
  /** Primary WebP URL (when canUseWebpSource is true) */
  webpSrc: string | null;
  /** Responsive WebP srcSet (e.g. 480w + 960w) when available */
  webpSrcSet: string | null;
  /** Recommended HTML sizes attribute */
  sizes: string;
  /** Fallback <img> src (JPEG/PNG/DataURL/External) */
  fallbackSrc: string;
}

export const DEFAULT_TRUCK_FALLBACK_IMAGE = '/src/assets/images/truck_actros_white_1794670547112.jpg';

const VARIANT_SIZES: Record<ImageVariant, string> = {
  thumb: '(max-width: 640px) 96px, 128px',
  card: '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 340px',
  detail: '(max-width: 1024px) 100vw, 820px',
  hero: '100vw',
};

/**
 * Checks whether a URL points to a local static vehicle asset that has
 * pre-generated `.webp` and `-480w.webp` counterparts.
 */
export function hasLocalWebpCounterpart(url: string): boolean {
  if (!url) return false;
  const cleanPath = url.split('?')[0].split('#')[0];
  if (
    cleanPath.startsWith('data:') ||
    cleanPath.startsWith('blob:') ||
    cleanPath.startsWith('http://') ||
    cleanPath.startsWith('https://')
  ) {
    return false;
  }
  const isLocalImageDir =
    cleanPath.startsWith('/src/assets/images/') || cleanPath.startsWith('/assets/images/');
  return isLocalImageDir && /\.(jpe?g|png)$/i.test(cleanPath);
}

/**
 * Builds the `sizes` attribute for responsive image selection.
 */
export function normalizeSizesAttr(customSizes?: string, variant: ImageVariant = 'card'): string {
  if (customSizes && customSizes.trim().length > 0) {
    return customSizes.trim();
  }
  return VARIANT_SIZES[variant];
}

/**
 * Resolves optimal WebP + responsive srcSet + fallback JPEG sources
 * for any image URL without causing 404s on external or data URLs.
 */
export function resolveImageSources(
  src?: string | null,
  options?: {
    variant?: ImageVariant;
    sizes?: string;
    fallbackSrc?: string;
  }
): ResolvedImageSources {
  const variant = options?.variant ?? 'card';
  const defaultFallback = options?.fallbackSrc || DEFAULT_TRUCK_FALLBACK_IMAGE;
  const safeSrc = (src || '').trim() || defaultFallback;
  const sizes = normalizeSizesAttr(options?.sizes, variant);

  if (!hasLocalWebpCounterpart(safeSrc)) {
    return {
      canUseWebpSource: false,
      webpSrc: null,
      webpSrcSet: null,
      sizes,
      fallbackSrc: safeSrc,
    };
  }

  const [pathPart, queryPart] = safeSrc.split('?');
  const suffix = queryPart ? `?${queryPart}` : '';
  const base = pathPart.replace(/\.(jpe?g|png)$/i, '');
  const fullWebp = `${base}.webp${suffix}`;
  const smallWebp = `${base}-480w.webp${suffix}`;
  const isHero = /\/hero_/i.test(pathPart);

  // Use lightweight 480w thumbnail directly for small thumbnails, or responsive srcSet for cards/detail/hero
  if (variant === 'thumb') {
    return {
      canUseWebpSource: true,
      webpSrc: smallWebp,
      webpSrcSet: `${smallWebp} 480w`,
      sizes,
      fallbackSrc: safeSrc,
    };
  }

  const smallWidth = isHero ? '768w' : '480w';
  const fullWidth = isHero ? '1280w' : '960w';

  return {
    canUseWebpSource: true,
    webpSrc: fullWebp,
    webpSrcSet: `${smallWebp} ${smallWidth}, ${fullWebp} ${fullWidth}`,
    sizes,
    fallbackSrc: safeSrc,
  };
}
