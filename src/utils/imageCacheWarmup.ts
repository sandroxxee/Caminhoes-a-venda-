import type { TruckItem } from '../types';
import {
  collectCatalogWarmImageUrls,
  isConstrainedConnection,
} from './swCacheStrategy';
import type { ImageVariant } from './imageOptimization';

const MAX_REMEMBERED_WARM_URLS = 80;
const dispatchedWarmUrls = new Set<string>();

function rememberUrl(url: string): boolean {
  if (dispatchedWarmUrls.has(url)) return false;
  if (dispatchedWarmUrls.size >= MAX_REMEMBERED_WARM_URLS) {
    const oldest = dispatchedWarmUrls.values().next().value;
    if (oldest) dispatchedWarmUrls.delete(oldest);
  }
  dispatchedWarmUrls.add(url);
  return true;
}

export function resetImageWarmupHistoryForTests(): void {
  dispatchedWarmUrls.clear();
}

export interface WarmupTargetWindow {
  navigator?: {
    connection?: { saveData?: boolean; effectiveType?: string };
    serviceWorker?: {
      controller?: { postMessage(message: unknown): void } | null;
    };
  };
  requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
  cancelIdleCallback?: (handle: number) => void;
  setTimeout?: typeof globalThis.setTimeout;
  clearTimeout?: typeof globalThis.clearTimeout;
}

/**
 * Dispatches uncached catalog photo URLs to the active Service Worker (`WARM_IMAGES`)
 * so upcoming cards & galleries hit `cv-images-v3` in 0ms without blocking the main thread.
 */
export function dispatchWarmCatalogImages(
  listings: readonly TruckItem[],
  options?: {
    variant?: ImageVariant;
    maxListings?: number;
    photosPerTruck?: number;
    targetWindow?: WarmupTargetWindow;
  }
): string[] {
  const win: WarmupTargetWindow | undefined =
    options?.targetWindow ?? (typeof window !== 'undefined' ? (window as unknown as WarmupTargetWindow) : undefined);

  if (!win || listings.length === 0) return [];
  if (isConstrainedConnection(win.navigator)) return [];

  const candidateUrls = collectCatalogWarmImageUrls(listings, {
    variant: options?.variant ?? 'card',
    maxListings: options?.maxListings ?? 24,
    photosPerTruck: options?.photosPerTruck ?? 1,
  });

  const freshUrls = candidateUrls.filter((url) => rememberUrl(url));
  if (freshUrls.length === 0) return [];

  const controller = win.navigator?.serviceWorker?.controller;
  if (controller && typeof controller.postMessage === 'function') {
    controller.postMessage({
      type: 'WARM_IMAGES',
      urls: freshUrls,
    });
  }

  return freshUrls;
}

/**
 * Schedules catalog photo warmup during browser idle time so initial render & TBT are untouched.
 * Returns a cleanup callback suitable for `useEffect`.
 */
export function scheduleCatalogImageWarmup(
  listings: readonly TruckItem[],
  options?: {
    variant?: ImageVariant;
    maxListings?: number;
    photosPerTruck?: number;
    idleTimeoutMs?: number;
    targetWindow?: WarmupTargetWindow;
  }
): () => void {
  const win: WarmupTargetWindow | undefined =
    options?.targetWindow ?? (typeof window !== 'undefined' ? (window as unknown as WarmupTargetWindow) : undefined);

  const isDevEnv = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
  if (isDevEnv && !options?.targetWindow) {
    return () => {};
  }

  if (!win || listings.length === 0 || isConstrainedConnection(win.navigator)) {
    return () => {};
  }

  let cancelled = false;
  const run = () => {
    if (!cancelled) {
      dispatchWarmCatalogImages(listings, options);
    }
  };

  if (typeof win.requestIdleCallback === 'function') {
    const idleId = win.requestIdleCallback(run, { timeout: options?.idleTimeoutMs ?? 1200 });
    return () => {
      cancelled = true;
      win.cancelIdleCallback?.(idleId);
    };
  }

  const timerFn = win.setTimeout ?? globalThis.setTimeout;
  const clearFn = win.clearTimeout ?? globalThis.clearTimeout;
  const timerId = timerFn(run, 250);
  return () => {
    cancelled = true;
    clearFn(timerId as unknown as ReturnType<typeof setTimeout>);
  };
}

/**
 * Gently warms the top photos of a hovered truck card for instant detail-page gallery rendering.
 * Uses SW `WARM_IMAGES` when active, or lightweight browser Image preload (capped at 3 photos)
 * so aggressive HTTP Cache-Control headers warm browser memory/disk cache directly.
 */
export function warmTruckDetailPhotosOnHover(truck: TruckItem): void {
  if (typeof window === 'undefined') return;
  const isDevEnv = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
  if (isDevEnv) return;

  const win = window as unknown as WarmupTargetWindow;
  if (isConstrainedConnection(win.navigator)) return;

  const freshUrls = dispatchWarmCatalogImages([truck], {
    variant: 'detail',
    maxListings: 1,
    photosPerTruck: 1,
    targetWindow: win,
  });

  if (freshUrls.length === 0) return;

  // Gently warm only the primary hero photo when SW is not active
  if (!win.navigator?.serviceWorker?.controller && typeof Image !== 'undefined') {
    const img = new Image();
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.src = freshUrls[0];
  }
}
