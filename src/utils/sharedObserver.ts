/**
 * Shared IntersectionObserver pool + bounded decoded-image URL cache.
 * Prevents creating dozens of separate IntersectionObserver instances on listing pages
 * and lets previously loaded images appear instantly on route return without shimmer flash.
 */

type IntersectCallback = () => void;

interface ObserverBucket {
  observer: IntersectionObserver;
  callbacks: WeakMap<Element, IntersectCallback>;
}

const observerPool = new Map<string, ObserverBucket>();
const MAX_CACHED_IMAGE_URLS = 200;
const loadedImageUrls = new Set<string>();

export function isImageUrlCached(url: string | null | undefined): boolean {
  if (!url) return false;
  return loadedImageUrls.has(url);
}

export function markImageUrlLoaded(url: string | null | undefined): void {
  if (!url) return;
  if (loadedImageUrls.size >= MAX_CACHED_IMAGE_URLS) {
    const oldest = loadedImageUrls.values().next().value;
    if (oldest) loadedImageUrls.delete(oldest);
  }
  loadedImageUrls.add(url);
}

function getBucket(rootMargin: string): ObserverBucket | null {
  if (typeof IntersectionObserver === 'undefined') return null;

  let bucket = observerPool.get(rootMargin);
  if (!bucket) {
    const callbacks = new WeakMap<Element, IntersectCallback>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (let i = 0; i < entries.length; i++) {
          const entry = entries[i];
          if (entry.isIntersecting) {
            const cb = callbacks.get(entry.target);
            callbacks.delete(entry.target);
            observer.unobserve(entry.target);
            if (cb) cb();
          }
        }
      },
      { rootMargin }
    );
    bucket = { observer, callbacks };
    observerPool.set(rootMargin, bucket);
  }
  return bucket;
}

/**
 * Registers an element with a shared IntersectionObserver for the given rootMargin.
 * Returns a cleanup function that unobserves the element.
 */
export function observeOnce(
  element: Element,
  rootMargin: string,
  onVisible: IntersectCallback
): () => void {
  const bucket = getBucket(rootMargin);
  if (!bucket) {
    onVisible();
    return () => {};
  }

  bucket.callbacks.set(element, onVisible);
  bucket.observer.observe(element);

  return () => {
    bucket.callbacks.delete(element);
    bucket.observer.unobserve(element);
  };
}
