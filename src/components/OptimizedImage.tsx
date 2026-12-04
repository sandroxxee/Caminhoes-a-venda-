import React, { useEffect, useMemo, useRef, useState, memo } from 'react';
import {
  DEFAULT_TRUCK_FALLBACK_IMAGE,
  ImageVariant,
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
  fallbackSrc?: string;
  /** Classes applied to the outer container wrapper */
  wrapperClassName?: string;
  /** Classes applied to the rendered <img> element */
  className?: string;
  /** Margin around the viewport to start preloading lazy images */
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
 * - Robust `object-fit: contain` by default for listing cards, galleries, and thumbnails
 *   (preventing cropping or excessive zoom regardless of original aspect ratio)
 * - Optional blurred ambient studio backdrop for portrait/square photos in landscape frames
 * - Automatic WebP <picture> + responsive srcSet + fallback chain (optimized -> original -> default)
 * - Shared singleton IntersectionObserver pool + native lazy loading with zero-CLS placeholder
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
    fallbackSrc = DEFAULT_TRUCK_FALLBACK_IMAGE,
    wrapperClassName = 'w-full h-full',
    className = 'w-full h-full',
    rootMargin = '240px 0px',
  }) => {
    const effectiveFit: ImageFitMode = fit ?? (variant === 'hero' ? 'cover' : 'contain');
    const showAmbientBackdrop =
      effectiveFit === 'contain' && (ambientBackdrop ?? variant !== 'thumb');
    const hasExplicitPositionClass = /\b(?:[a-z0-9-]+:)?(?:absolute|fixed)\b/.test(wrapperClassName);

    const containerRef = useRef<HTMLDivElement | null>(null);
    const imgRef = useRef<HTMLImageElement | null>(null);
    const cacheKey = `${variant}:${src || fallbackSrc}`;
    const initiallyCached = isImageUrlCached(cacheKey);

    const [shouldLoad, setShouldLoad] = useState<boolean>(priority || initiallyCached);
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
      if (priority || cached) {
        setShouldLoad(true);
      }
    }, [cacheKey, priority]);

    // Register with shared IntersectionObserver pool when lazy loading
    useEffect(() => {
      if (priority || shouldLoad) return;

      const node = containerRef.current;
      if (!node) {
        setShouldLoad(true);
        return;
      }

      return observeOnce(node, rootMargin, () => {
        setShouldLoad(true);
      });
    }, [priority, shouldLoad, rootMargin]);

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
        className={`${hasExplicitPositionClass ? '' : 'relative'} overflow-hidden bg-slate-100 dark:bg-[#060f24] ${wrapperClassName}`}
      >
        {/* Static zero-animation placeholder until decoded */}
        {!loaded && (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-slate-200/80 via-slate-100 to-slate-200/70 dark:from-[#060f24] dark:via-[#0b1836] dark:to-[#060f24] pointer-events-none"
          />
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
              loading={priority ? 'eager' : 'lazy'}
              decoding="async"
              fetchPriority={priority ? 'high' : 'auto'}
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
