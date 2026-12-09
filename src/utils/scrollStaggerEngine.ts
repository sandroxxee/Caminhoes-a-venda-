/**
 * High-performance shared IntersectionObserver engine for scroll-driven stagger animations.
 *
 * Batches items entering the viewport within the same frame / scroll motion window
 * and assigns progressive delays (0ms, 45ms, 90ms, 135ms, ...) so rows ripple smoothly.
 * Automatically bypasses when prefers-reduced-motion is active or in SSR/test environments.
 */

export interface ScrollStaggerConfig {
  rootMargin?: string;
  stepDelayMs?: number;
  maxDelayMs?: number;
  batchThresholdMs?: number;
}

const DEFAULT_ROOT_MARGIN = '120px 0px 40px 0px';
const DEFAULT_STEP_DELAY_MS = 45;
const DEFAULT_MAX_DELAY_MS = 180;
const DEFAULT_BATCH_THRESHOLD_MS = 75;

let sharedScrollObserver: IntersectionObserver | null = null;
const observerCallbacks = new WeakMap<Element, (delayMs: number) => void>();

let lastBatchTimestamp = 0;
let currentBatchIndex = 0;

function isReducedMotionActive(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Computes the stagger delay for an item entering the viewport.
 * If multiple items intersect within `batchThresholdMs`, they receive sequential delays.
 */
export function calculateBatchStaggerDelay(
  nowMs: number,
  config: ScrollStaggerConfig = {}
): number {
  const step = config.stepDelayMs ?? DEFAULT_STEP_DELAY_MS;
  const max = config.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;
  const threshold = config.batchThresholdMs ?? DEFAULT_BATCH_THRESHOLD_MS;

  if (nowMs - lastBatchTimestamp > threshold) {
    currentBatchIndex = 0;
  } else {
    currentBatchIndex += 1;
  }
  lastBatchTimestamp = nowMs;

  return Math.min(currentBatchIndex * step, max);
}

/**
 * Reset internal batch tracking (useful for unit tests or route changes).
 */
export function resetBatchStaggerState(): void {
  lastBatchTimestamp = 0;
  currentBatchIndex = 0;
}

function getSharedScrollObserver(rootMargin: string = DEFAULT_ROOT_MARGIN): IntersectionObserver | null {
  if (typeof IntersectionObserver === 'undefined') {
    return null;
  }

  if (!sharedScrollObserver) {
    sharedScrollObserver = new IntersectionObserver(
      (entries) => {
        const now = Date.now();
        for (let i = 0; i < entries.length; i++) {
          const entry = entries[i];
          if (entry.isIntersecting) {
            const el = entry.target;
            const cb = observerCallbacks.get(el);
            if (cb) {
              observerCallbacks.delete(el);
              sharedScrollObserver?.unobserve(el);
              const delay = calculateBatchStaggerDelay(now);
              cb(delay);
            }
          }
        }
      },
      { rootMargin }
    );
  }

  return sharedScrollObserver;
}

/**
 * Registers a card element with the shared scroll stagger engine.
 * Calls `onVisible(staggerDelayMs)` once when intersecting.
 * If IntersectionObserver is unavailable or reduced-motion is active, invokes immediately with 0 delay.
 */
export function observeScrollStagger(
  element: Element | null,
  onVisible: (delayMs: number) => void,
  config: ScrollStaggerConfig = {}
): () => void {
  if (!element) return () => {};

  // Instant fallback for SSR, test environments, or reduced motion
  if (typeof IntersectionObserver === 'undefined' || isReducedMotionActive()) {
    onVisible(0);
    return () => {};
  }

  const observer = getSharedScrollObserver(config.rootMargin);
  if (!observer) {
    onVisible(0);
    return () => {};
  }

  observerCallbacks.set(element, onVisible);
  observer.observe(element);

  return () => {
    observerCallbacks.delete(element);
    observer.unobserve(element);
  };
}
