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

export interface OptimizedImageProps {
  src?: string | null;
  alt: string;
  variant?: ImageVariant;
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

/**
 * Optimized image loader with:
 * - Automatic WebP <picture> + responsive srcSet (480w thumbnails for cards/lists)
 * - Automatic JPEG/default fallback when WebP or source fails
 * - Shared singleton IntersectionObserver pool + native lazy loading with zero-CLS shimmer
 * - Instant display for already-decoded image URLs when navigating back
 * - Priority mode (eager + fetchPriority="high") for above-the-fold hero & detail images
 */
export const OptimizedImage: React.FC<OptimizedImageProps> = memo(
  ({
    src,
    alt,
    variant = 'card',
    sizes,
    priority = false,
    fallbackSrc = DEFAULT_TRUCK_FALLBACK_IMAGE,
    wrapperClassName = 'w-full h-full',
    className = 'w-full h-full object-cover',
    rootMargin = '240px 0px',
  }) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const imgRef = useRef<HTMLImageElement | null>(null);
    const cacheKey = `${variant}:${src || fallbackSrc}`;
    const initiallyCached = isImageUrlCached(cacheKey);

    const [shouldLoad, setShouldLoad] = useState<boolean>(priority || initiallyCached);
    const [loaded, setLoaded] = useState<boolean>(initiallyCached);
    const [disableWebp, setDisableWebp] = useState<boolean>(false);
    const [useDefaultFallback, setUseDefaultFallback] = useState<boolean>(false);

    // Reset error/load states if src prop changes
    useEffect(() => {
      const cached = isImageUrlCached(cacheKey);
      setDisableWebp(false);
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

    // Catch already-cached browser images that completed before onLoad fired
    useEffect(() => {
      if (shouldLoad && imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
        markImageUrlLoaded(cacheKey);
        setLoaded(true);
      }
    }, [shouldLoad, resolved.fallbackSrc, disableWebp, cacheKey]);

    const handleLoad = () => {
      markImageUrlLoaded(cacheKey);
      setLoaded(true);
    };

    const handleError = () => {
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
        className={`relative overflow-hidden bg-slate-100 dark:bg-[#060f24] ${wrapperClassName}`}
      >
        {/* Subtle low-cost placeholder shimmer until decoded */}
        {!loaded && (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200 dark:from-[#060f24] dark:via-[#0e1f44] dark:to-[#060f24] animate-pulse pointer-events-none"
          />
        )}

        {shouldLoad && (
          <picture className="block w-full h-full">
            {resolved.canUseWebpSource && !disableWebp && resolved.webpSrcSet && (
              <source
                type="image/webp"
                srcSet={resolved.webpSrcSet}
                sizes={resolved.sizes}
              />
            )}
            <img
              ref={imgRef}
              src={resolved.fallbackSrc}
              alt={alt}
              loading={priority ? 'eager' : 'lazy'}
              decoding="async"
              fetchPriority={priority ? 'high' : 'auto'}
              referrerPolicy="no-referrer"
              onLoad={handleLoad}
              onError={handleError}
              className={`${className} ${
                initiallyCached
                  ? 'opacity-100'
                  : `transition-opacity duration-200 ${loaded ? 'opacity-100' : 'opacity-0'}`
              }`}
            />
          </picture>
        )}
      </div>
    );
  }
);

OptimizedImage.displayName = 'OptimizedImage';
