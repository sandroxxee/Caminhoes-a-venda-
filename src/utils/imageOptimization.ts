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
  'o_maior_portal_',
] as const;

const RESPONSIVE_PUBLIC_HERO_STEM =
  '/assets/aistudio/O_maior_portal_de_caminh_es_do_Brasil_d2846ab7';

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
  if (cleanPath === `${RESPONSIVE_PUBLIC_HERO_STEM}.png`) {
    return true;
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

  const [rawPathPart, rawQueryPart] = safeSrc.split('?');
  const isResponsivePublicHeroWebp = rawPathPart === `${RESPONSIVE_PUBLIC_HERO_STEM}.webp`;

  if (!hasLocalWebpCounterpart(safeSrc) && !isResponsivePublicHeroWebp) {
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

  const pathPart = rawPathPart;
  const queryPart = rawQueryPart;
  const suffix = queryPart ? `?${queryPart}` : '';
  const base = pathPart.replace(/\.(?:jpe?g|png|webp)$/i, '');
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

export interface IntrinsicDimensions {
  width: number;
  height: number;
}

const VARIANT_INTRINSIC_DIMENSIONS: Record<ImageVariant, IntrinsicDimensions> = {
  thumb: { width: 240, height: 180 },
  card: { width: 640, height: 480 },
  detail: { width: 960, height: 720 },
  hero: { width: 1440, height: 810 },
};

/**
 * Returns stable intrinsic width/height attributes per image variant so the browser
 * reserves exact aspect-ratio space natively before download completes (zero CLS).
 */
export function getIntrinsicDimensionsForVariant(variant: ImageVariant = 'card'): IntrinsicDimensions {
  return VARIANT_INTRINSIC_DIMENSIONS[variant] ?? VARIANT_INTRINSIC_DIMENSIONS.card;
}

const NATIVE_PLACEHOLDER_CACHE = new Map<ImageVariant, string>();

/**
 * Generates an inline zero-network SVG data URI placeholder matching the variant's
 * aspect ratio with a subtle heavy-vehicle silhouette. Safe for direct <img> rendering.
 */
export function buildNativeSvgPlaceholder(variant: ImageVariant = 'card'): string {
  const cached = NATIVE_PLACEHOLDER_CACHE.get(variant);
  if (cached) return cached;

  const { width, height } = getIntrinsicDimensionsForVariant(variant);
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const scale = variant === 'thumb' ? 0.85 : variant === 'hero' ? 1.8 : 1.35;

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`,
    '<defs>',
    '<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">',
    '<stop offset="0%" stop-color="#94a3b8" stop-opacity="0.16"/>',
    '<stop offset="50%" stop-color="#cbd5e1" stop-opacity="0.08"/>',
    '<stop offset="100%" stop-color="#94a3b8" stop-opacity="0.18"/>',
    '</linearGradient>',
    '</defs>',
    `<rect width="${width}" height="${height}" fill="url(#bg)"/>`,
    `<g transform="translate(${cx - Math.round(32 * scale)}, ${cy - Math.round(20 * scale)}) scale(${scale})" fill="none" stroke="#64748b" stroke-opacity="0.34" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">`,
    '<rect x="4" y="10" width="34" height="20" rx="3"/>',
    '<path d="M38 16h11l7 7v7H38z"/>',
    '<circle cx="16" cy="33" r="4.5"/>',
    '<circle cx="48" cy="33" r="4.5"/>',
    '</g>',
    '</svg>',
  ].join('');

  const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  NATIVE_PLACEHOLDER_CACHE.set(variant, dataUri);
  return dataUri;
}

export interface LazyLoadingStrategy {
  loading: 'eager' | 'lazy';
  decoding: 'async';
  fetchPriority: 'high' | 'low';
  applyCvAuto: boolean;
}

/**
 * Computes native lazy-loading and `cv-auto` strategy for listing cards/rows.
 * First `eagerAboveFoldCount` items render eagerly for fast LCP; all remaining items
 * defer decoding and layout/paint via native `loading="lazy"` + `cv-auto`.
 */
export function resolveLazyLoadingConfig(options?: {
  priority?: boolean;
  index?: number;
  eagerAboveFoldCount?: number;
}): LazyLoadingStrategy {
  const eagerCount = options?.eagerAboveFoldCount ?? 4;
  const isPriority =
    Boolean(options?.priority) ||
    (typeof options?.index === 'number' && options.index >= 0 && options.index < eagerCount);

  if (isPriority) {
    return {
      loading: 'eager',
      decoding: 'async',
      fetchPriority: 'high',
      applyCvAuto: false,
    };
  }

  return {
    loading: 'lazy',
    decoding: 'async',
    fetchPriority: 'low',
    applyCvAuto: true,
  };
}

