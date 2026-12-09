import React, { useEffect, useMemo, useRef, useState, memo } from 'react';
import {
  DEFAULT_TRUCK_FALLBACK_IMAGE,
  ImageVariant,
  buildNativeSvgPlaceholder,
  getIntrinsicDimensionsForVariant,
  resolveImageSources,
} from '../utils/imageOptimization';
import {
  isImageUrlCached,
  markImageUrlLoaded,
  observeOnce,
} from '../utils/sharedObserver';

export type ImageFitMode = 'contain' | 'cover';

export interface OptimizedImageProps {
  src?: string | null;
  alt: string;
  variant?: ImageVariant;
  /**
   * Controls how the photo fits inside its frame:
   * - 'contain' (default for 'card', 'detail', 'thumb'): displays 100% of the image with zero cropping/zoom
   * - 'cover' (default for 'hero'): full-bleed background cover
   */
  fit?: ImageFitMode;
  /**
   * Renders a subtle blurred ambient backdrop behind `contain` images so vertical or square
   * photos integrate naturally into landscape frames without harsh pillarboxes.
   */
  ambientBackdrop?: boolean;
  sizes?: string;
  priority?: boolean;
  /**
   * Uses native browser `<img loading="lazy" decoding="async">` directly with an inline
   * SVG zero-CLS placeholder (default: true). Set false to gate mounting via IntersectionObserver.
   */
  nativeLazy?: boolean;
  /**
   * Applies `cv-auto cv-auto-media` (CSS `content-visibility: auto`) on offscreen image wrappers
   * so the browser skips offscreen layout/paint during initial render. Defaults to `!priority`.
   */
  useCvAuto?: boolean;
  width?: number;
  height?: number;
  fallbackSrc?: string;
  /** Classes applied to the outer container wrapper */
  wrapperClassName?: string;
  /** Classes applied to the rendered <img> element */
  className?: string;
  /** Margin around the viewport to start preloading observer-gated lazy images */
  rootMargin?: string;
}

function normalizeImageFitClass(className: string, fit: ImageFitMode): string {
  const cleaned = className
    .replace(/\bobject-(?:cover|contain|fill|none|scale-down)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const hasExplicitPosition = /\b(?:[a-z0-9-]+:)?object-(?:center|top|bottom|left|right)\b/.test(cleaned);
  const fitClass = fit === 'contain'
    ? hasExplicitPosition
      ? 'max-w-full max-h-full object-contain'
      : 'max-w-full max-h-full object-contain object-center'
    : hasExplicitPosition
      ? 'object-cover'
      : 'object-cover object-center';
  return cleaned ? `${cleaned} ${fitClass}` : `w-full h-full ${fitClass}`;
}

/**
 * Optimized image loader with:
 * - Native browser lazy loading (`loading="lazy"`, `decoding="async"`, intrinsic `width`/`height`)
 *   paired with an instant zero-network inline SVG placeholder + GPU shimmer (0 CLS)
 * - CSS `cv-auto` (`content-visibility: auto`) on non-priority media slots to accelerate initial render
 * - Robust `object-fit: contain` by default for listing cards, galleries, and thumbnails
 * - Automatic WebP <picture> + responsive srcSet + fallback chain (optimized -> original -> default)
 */
export const OptimizedImage: React.FC<OptimizedImageProps> = memo(
  ({
    src,
    alt,
    variant = 'card',
    fit,
    ambientBackdrop,
    sizes,
    priority = false,
    nativeLazy = true,
    useCvAuto,
    width,
    height,
    fallbackSrc = DEFAULT_TRUCK_FALLBACK_IMAGE,
    wrapperClassName = 'w-full h-full',
    className = 'w-full h-full',
    rootMargin = '240px 0px',
  }) => {
    const effectiveFit: ImageFitMode = fit ?? (variant === 'hero' ? 'cover' : 'contain');
    const showAmbientBackdrop =
      effectiveFit === 'contain' && (ambientBackdrop ?? variant !== 'thumb');
    const hasExplicitPositionClass = /\b(?:[a-z0-9-]+:)?(?:absolute|fixed)\b/.test(wrapperClassName);
    const shouldApplyCvAuto =
      useCvAuto ?? (!priority && (variant === 'card' || variant === 'thumb'));

    const intrinsic = getIntrinsicDimensionsForVariant(variant);
    const imgWidth = width ?? intrinsic.width;
    const imgHeight = height ?? intrinsic.height;
    const nativePlaceholderUri = useMemo(() => buildNativeSvgPlaceholder(variant), [variant]);

    const containerRef = useRef<HTMLDivElement | null>(null);
    const imgRef = useRef<HTMLImageElement | null>(null);
    const cacheKey = `${variant}:${src || fallbackSrc}`;
    const initiallyCached = isImageUrlCached(cacheKey);

    // When `nativeLazy` is true, mount `<picture>` + `<img loading="lazy">` right away so the
    // browser's native lazy loader and `content-visibility: auto` handle scheduling without JS delay.
    const [shouldLoad, setShouldLoad] = useState<boolean>(priority || nativeLazy || initiallyCached);
    const [loaded, setLoaded] = useState<boolean>(initiallyCached);
    const [disableWebp, setDisableWebp] = useState<boolean>(false);
    const [disableOptimized, setDisableOptimized] = useState<boolean>(false);
    const [useDefaultFallback, setUseDefaultFallback] = useState<boolean>(false);

    // Reset error/load states if src prop changes
    useEffect(() => {
      const cached = isImageUrlCached(cacheKey);
      setDisableWebp(false);
      setDisableOptimized(false);
      setUseDefaultFallback(false);
      setLoaded(cached);
      if (priority || nativeLazy || cached) {
        setShouldLoad(true);
      }
    }, [cacheKey, priority, nativeLazy]);

    // Optional IntersectionObserver fallback when nativeLazy is explicitly disabled
    useEffect(() => {
      if (priority || nativeLazy || shouldLoad) return;

      const node = containerRef.current;
      if (!node) {
        setShouldLoad(true);
        return;
      }

      return observeOnce(node, rootMargin, () => {
        setShouldLoad(true);
      });
    }, [priority, nativeLazy, shouldLoad, rootMargin]);

    const resolved = useMemo(
      () =>
        resolveImageSources(useDefaultFallback ? fallbackSrc : src, {
          variant,
          sizes,
          fallbackSrc,
        }),
      [src, variant, sizes, fallbackSrc, useDefaultFallback]
    );

    const activeImgSrc =
      resolved.optimizedSrc && !disableOptimized ? resolved.optimizedSrc : resolved.fallbackSrc;
    const activeImgSrcSet =
      resolved.optimizedSrcSet && !disableOptimized ? resolved.optimizedSrcSet : undefined;

    const computedImgClass = useMemo(
      () => normalizeImageFitClass(className, effectiveFit),
      [className, effectiveFit]
    );

    // Catch already-cached browser images that completed before onLoad fired
    useEffect(() => {
      if (shouldLoad && imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
        markImageUrlLoaded(cacheKey);
        setLoaded(true);
      }
    }, [shouldLoad, activeImgSrc, disableWebp, cacheKey]);

    const handleLoad = () => {
      markImageUrlLoaded(cacheKey);
      setLoaded(true);
    };

    const handleError = () => {
      if (resolved.optimizedSrc && !disableOptimized) {
        setDisableOptimized(true);
        return;
      }
      if (resolved.canUseWebpSource && !disableWebp) {
        setDisableWebp(true);
        return;
      }
      if (!useDefaultFallback && resolved.fallbackSrc !== fallbackSrc) {
        setUseDefaultFallback(true);
        return;
      }
      setLoaded(true);
    };

    return (
      <div
        ref={containerRef}
        data-fit={effectiveFit}
        data-lazy={priority ? 'eager' : nativeLazy ? 'native' : 'observer'}
        data-loaded={loaded ? 'true' : 'false'}
        className={`${hasExplicitPositionClass ? '' : 'relative'} ${
          shouldApplyCvAuto ? 'cv-auto cv-auto-media' : ''
        } overflow-hidden cv-auto-img-placeholder ${wrapperClassName}`}
      >
        {/* Native zero-network inline SVG placeholder + GPU shimmer until image is decoded */}
        {!loaded && (
          <div
            aria-hidden="true"
            data-testid="native-image-placeholder"
            className="absolute inset-0 z-0 cv-auto-img-placeholder skeleton-shimmer pointer-events-none select-none flex items-center justify-center"
          >
            <img
              src={nativePlaceholderUri}
              alt=""
              width={imgWidth}
              height={imgHeight}
              aria-hidden="true"
              decoding="sync"
              className="w-full h-full object-cover opacity-90"
            />
          </div>
        )}

        {/* Subtle ambient blurred fill for portrait/square photos displayed with object-contain */}
        {shouldLoad && showAmbientBackdrop && loaded && (
          <img
            src={
              resolved.ambientWebpSrc && !disableWebp
                ? resolved.ambientWebpSrc
                : activeImgSrc
            }
            alt=""
            aria-hidden="true"
            width={imgWidth}
            height={imgHeight}
            decoding="async"
            loading="lazy"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-25 dark:opacity-35 pointer-events-none select-none"
          />
        )}

        {shouldLoad && (
          <picture className="absolute inset-0 z-10 flex items-center justify-center w-full h-full">
            {resolved.canUseWebpSource && !disableWebp && resolved.webpSrcSet && (
              <source
                type="image/webp"
                srcSet={resolved.webpSrcSet}
                sizes={resolved.sizes}
              />
            )}
            <img
              ref={imgRef}
              src={activeImgSrc}
              srcSet={activeImgSrcSet}
              sizes={activeImgSrcSet ? resolved.sizes : undefined}
              alt={alt}
              width={imgWidth}
              height={imgHeight}
              loading={priority ? 'eager' : 'lazy'}
              decoding="async"
              fetchPriority={priority ? 'high' : 'low'}
              referrerPolicy="no-referrer"
              onLoad={handleLoad}
              onError={handleError}
              className={`${computedImgClass} ${
                initiallyCached
                  ? 'opacity-100'
                  : `transition-opacity duration-150 ${loaded ? 'opacity-100' : 'opacity-0'}`
              }`}
            />
          </picture>
        )}
      </div>
    );
  }
);

OptimizedImage.displayName = 'OptimizedImage';
