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
  /** Responsive WebP srcSet aligned with build-time breakpoint profiles */
  webpSrcSet: string | null;
  /** Ultra-lightweight WebP URL for blurred ambient backdrops (avoids double-downloading JPEGs) */
  ambientWebpSrc?: string | null;
  /** Optional CDN/Supabase resized image URL (auto-falls back to fallbackSrc on error) */
  optimizedSrc?: string | null;
  /** Optional CDN/Supabase responsive srcSet */
  optimizedSrcSet?: string | null;
  /** Recommended HTML sizes attribute */
  sizes: string;
  /** Fallback <img> src (JPEG/PNG/DataURL/External) */
  fallbackSrc: string;
}

export const DEFAULT_TRUCK_FALLBACK_IMAGE = '/src/assets/images/truck_actros_white_1794670547112.jpg';

const HERO_ASSET_PREFIXES = [
  'hero_',
  'caminhao_destaque_',
  'showroom_',
  'patrocinio_',
  'novidade_',
  'leaderboard_',
  'sponsor_',
] as const;

const VARIANT_SIZES: Record<ImageVariant, string> = {
  thumb: '(max-width: 639px) 96px, 128px',
  card: '(max-width: 639px) calc(100vw - 24px), (max-width: 1023px) calc(50vw - 32px), (max-width: 1279px) 25vw, 340px',
  detail: '(max-width: 1023px) 100vw, 820px',
  hero: '100vw',
};

const SUPABASE_OBJECT_PUBLIC_REGEX =
  /^(https:\/\/[a-z0-9-]+\.supabase\.co)\/storage\/v1\/object\/public\/(.+)$/i;

/**
 * Checks whether a local static path belongs to the wide hero/banner breakpoint profile
 * (640w / 1024w / 1440w), matching `DEFAULT_HERO_PREFIXES` in `scripts/viteWebpPreprocessPlugin.ts`.
 */
export function isHeroAssetPath(url: string): boolean {
  if (!url) return false;
  const cleanPath = url.split('?')[0].split('#')[0];
  const fileName = (cleanPath.split('/').pop() || '').toLowerCase();
  return HERO_ASSET_PREFIXES.some((prefix) => fileName.startsWith(prefix));
}

/**
 * Checks whether a URL is a Supabase Storage public raster image eligible for
 * Supabase Image Transformations (/storage/v1/render/image/public/...).
 */
export function isSupabaseStoragePublicImage(url: string): boolean {
  if (!url) return false;
  const cleanUrl = url.split('?')[0].split('#')[0];
  if (!SUPABASE_OBJECT_PUBLIC_REGEX.test(cleanUrl)) return false;
  return /\.(?:jpe?g|png|webp|avif)$/i.test(cleanUrl);
}

/**
 * Builds a Supabase Storage Image Transform URL that delivers proportionally resized WebP.
 * IMPORTANT: Always uses `resize=contain` by default when only `width` is specified,
 * because Supabase's `resize=cover` without an explicit `height` keeps the original height
 * and crops horizontally into a vertical strip (causing severe zoom when rendered with object-cover).
 */
export function buildSupabaseTransformUrl(
  rawUrl: string,
  options: { width: number; height?: number; quality: number; resize?: 'cover' | 'contain' | 'fill' }
): string {
  const cleanUrl = rawUrl.split('?')[0].split('#')[0];
  const match = cleanUrl.match(SUPABASE_OBJECT_PUBLIC_REGEX);
  if (!match) return rawUrl;
  const [, origin, objectPath] = match;
  const params = new URLSearchParams({
    width: String(Math.max(64, Math.round(options.width))),
    quality: String(Math.max(40, Math.min(95, Math.round(options.quality)))),
    resize: options.resize || 'contain',
  });
  if (typeof options.height === 'number' && options.height > 0) {
    params.set('height', String(Math.max(64, Math.round(options.height))));
  }
  return `${origin}/storage/v1/render/image/public/${objectPath}?${params.toString()}`;
}

/**
 * Checks whether a URL points to a local static vehicle asset that has
 * pre-generated breakpoint `.webp` counterparts.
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
 * Resolves optimal WebP + responsive breakpoint srcSet + fallback JPEG sources
 * for both local assets and Supabase Storage public images without causing 404s.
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

  if (isSupabaseStoragePublicImage(safeSrc)) {
    if (variant === 'thumb') {
      const thumbUrl = buildSupabaseTransformUrl(safeSrc, { width: 240, quality: 72, resize: 'contain' });
      return {
        canUseWebpSource: false,
        webpSrc: null,
        webpSrcSet: null,
        ambientWebpSrc: thumbUrl,
        optimizedSrc: thumbUrl,
        optimizedSrcSet: `${thumbUrl} 240w`,
        sizes,
        fallbackSrc: safeSrc,
      };
    }

    if (variant === 'card') {
      const w320 = buildSupabaseTransformUrl(safeSrc, { width: 320, quality: 72, resize: 'contain' });
      const w480 = buildSupabaseTransformUrl(safeSrc, { width: 480, quality: 76, resize: 'contain' });
      const w768 = buildSupabaseTransformUrl(safeSrc, { width: 768, quality: 80, resize: 'contain' });
      return {
        canUseWebpSource: false,
        webpSrc: null,
        webpSrcSet: null,
        ambientWebpSrc: w320,
        optimizedSrc: w480,
        optimizedSrcSet: `${w320} 320w, ${w480} 480w, ${w768} 768w`,
        sizes,
        fallbackSrc: safeSrc,
      };
    }

    if (variant === 'detail') {
      const w640 = buildSupabaseTransformUrl(safeSrc, { width: 640, quality: 78, resize: 'contain' });
      const w960 = buildSupabaseTransformUrl(safeSrc, { width: 960, quality: 82, resize: 'contain' });
      const w1440 = buildSupabaseTransformUrl(safeSrc, { width: 1440, quality: 84, resize: 'contain' });
      return {
        canUseWebpSource: false,
        webpSrc: null,
        webpSrcSet: null,
        ambientWebpSrc: w640,
        optimizedSrc: w960,
        optimizedSrcSet: `${w640} 640w, ${w960} 960w, ${w1440} 1440w`,
        sizes,
        fallbackSrc: safeSrc,
      };
    }

    const w640 = buildSupabaseTransformUrl(safeSrc, { width: 640, quality: 76, resize: 'contain' });
    const w1024 = buildSupabaseTransformUrl(safeSrc, { width: 1024, quality: 80, resize: 'contain' });
    const w1440 = buildSupabaseTransformUrl(safeSrc, { width: 1440, quality: 84, resize: 'contain' });
    return {
      canUseWebpSource: false,
      webpSrc: null,
      webpSrcSet: null,
      ambientWebpSrc: w640,
      optimizedSrc: w1440,
      optimizedSrcSet: `${w640} 640w, ${w1024} 1024w, ${w1440} 1440w`,
      sizes,
      fallbackSrc: safeSrc,
    };
  }

  if (!hasLocalWebpCounterpart(safeSrc)) {
    return {
      canUseWebpSource: false,
      webpSrc: null,
      webpSrcSet: null,
      ambientWebpSrc: null,
      optimizedSrc: null,
      optimizedSrcSet: null,
      sizes,
      fallbackSrc: safeSrc,
    };
  }

  const [pathPart, queryPart] = safeSrc.split('?');
  const suffix = queryPart ? `?${queryPart}` : '';
  const base = pathPart.replace(/\.(jpe?g|png)$/i, '');
  const fullWebp = `${base}.webp${suffix}`;
  const isHeroAsset = isHeroAssetPath(pathPart);

  // Hero / wide cover assets (generated at 640w, 1024w, 1440w)
  if (isHeroAsset) {
    const w640 = `${base}-640w.webp${suffix}`;
    const w1024 = `${base}-1024w.webp${suffix}`;
    return {
      canUseWebpSource: true,
      webpSrc: fullWebp,
      webpSrcSet: `${w640} 640w, ${w1024} 1024w, ${fullWebp} 1440w`,
      ambientWebpSrc: w640,
      optimizedSrc: null,
      optimizedSrcSet: null,
      sizes,
      fallbackSrc: safeSrc,
    };
  }

  // Listing / card / thumbnail assets (generated at 320w, 480w, 768w, 1024w)
  const w320 = `${base}-320w.webp${suffix}`;
  const w480 = `${base}-480w.webp${suffix}`;
  const w768 = `${base}-768w.webp${suffix}`;

  if (variant === 'thumb') {
    return {
      canUseWebpSource: true,
      webpSrc: w320,
      webpSrcSet: `${w320} 320w, ${w480} 480w`,
      ambientWebpSrc: w320,
      optimizedSrc: null,
      optimizedSrcSet: null,
      sizes,
      fallbackSrc: safeSrc,
    };
  }

  if (variant === 'detail' || variant === 'hero') {
    return {
      canUseWebpSource: true,
      webpSrc: fullWebp,
      webpSrcSet: `${w480} 480w, ${w768} 768w, ${fullWebp} 1024w`,
      ambientWebpSrc: w320,
      optimizedSrc: null,
      optimizedSrcSet: null,
      sizes,
      fallbackSrc: safeSrc,
    };
  }

  // Default: listing card
  return {
    canUseWebpSource: true,
    webpSrc: w480,
    webpSrcSet: `${w320} 320w, ${w480} 480w, ${w768} 768w, ${fullWebp} 1024w`,
    ambientWebpSrc: w320,
    optimizedSrc: null,
    optimizedSrcSet: null,
    sizes,
    fallbackSrc: safeSrc,
  };
}
