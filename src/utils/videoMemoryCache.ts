import type { VideoResolution } from './localVideoRenderer';

export const MAX_SESSION_VIDEO_CLIPS = 5;
export const MAX_CACHED_SAMPLE_IMAGES = 10;

export interface WorkingDimensions {
  width: number;
  height: number;
}

/**
 * Lightweight bounded Least-Recently-Used (LRU) cache backed by Map insertion order.
 * Prevents repeated network fetches and FileReader re-encoding of catalog images
 * while keeping browser RAM strictly bounded.
 */
export class BoundedLruCache<K, V> {
  private readonly maxEntries: number;
  private readonly store = new Map<K, V>();

  constructor(maxEntries = MAX_CACHED_SAMPLE_IMAGES) {
    this.maxEntries = Math.max(1, Math.floor(maxEntries));
  }

  get(key: K): V | undefined {
    if (!this.store.has(key)) return undefined;
    const value = this.store.get(key) as V;
    // Refresh recency
    this.store.delete(key);
    this.store.set(key, value);
    return value;
  }

  has(key: K): boolean {
    return this.store.has(key);
  }

  set(key: K, value: V): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    }
    this.store.set(key, value);
    while (this.store.size > this.maxEntries) {
      const oldestKey = this.store.keys().next().value as K | undefined;
      if (oldestKey === undefined) break;
      this.store.delete(oldestKey);
    }
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}

/**
 * Tracks browser `blob:` object URLs created for rendered or exported videos
 * and immediately revokes evicted URLs to prevent multi-dozen-MB RAM leaks.
 */
export class BlobUrlRegistry {
  private readonly urls = new Set<string>();
  private readonly revokeFn: (url: string) => void;

  constructor(revokeFn?: (url: string) => void) {
    this.revokeFn =
      revokeFn ||
      ((url: string) => {
        if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
          try {
            URL.revokeObjectURL(url);
          } catch {
            // Ignore already-revoked or invalid URLs
          }
        }
      });
  }

  register(url: string | null | undefined): void {
    if (!url || !url.startsWith('blob:')) return;
    this.urls.add(url);
  }

  revoke(url: string | null | undefined): boolean {
    if (!url || !this.urls.has(url)) return false;
    this.urls.delete(url);
    this.revokeFn(url);
    return true;
  }

  /**
   * Keeps only the blob URLs present in `activeUrls`, revoking all other tracked URLs.
   * Returns the number of blob URLs released.
   */
  retainOnly(activeUrls: Iterable<string | null | undefined>): number {
    const keep = new Set<string>();
    for (const u of activeUrls) {
      if (u && u.startsWith('blob:')) {
        keep.add(u);
      }
    }
    let revokedCount = 0;
    for (const tracked of Array.from(this.urls)) {
      if (!keep.has(tracked)) {
        this.urls.delete(tracked);
        this.revokeFn(tracked);
        revokedCount += 1;
      }
    }
    return revokedCount;
  }

  revokeAll(): number {
    let revokedCount = 0;
    for (const tracked of Array.from(this.urls)) {
      this.urls.delete(tracked);
      this.revokeFn(tracked);
      revokedCount += 1;
    }
    return revokedCount;
  }

  get size(): number {
    return this.urls.size;
  }
}

/**
 * Chooses optimal upload compression max edge for the selected target video resolution,
 * avoiding excessive RAM from 4K–12MP photos when targeting 720p or 1080p.
 */
export function computeOptimalUploadMaxEdge(resolution: VideoResolution): number {
  if (resolution === '720p') return 1440;
  if (resolution === '1440p') return 2560;
  return 2048;
}

/**
 * Computes the optimal pre-baked offscreen working texture size for a source photo.
 * Preserves full cover-fit sharpness plus Ken Burns zoom headroom without ever upscaling,
 * allowing color-grading filters to be baked ONCE instead of re-evaluated at 30+ fps.
 */
export function computeWorkingSourceSize(
  imgWidth: number,
  imgHeight: number,
  targetCanvasWidth: number,
  targetCanvasHeight: number,
  headroomFactor = 1.24
): WorkingDimensions {
  const safeImgW = Math.max(1, Math.round(imgWidth));
  const safeImgH = Math.max(1, Math.round(imgHeight));
  const safeTargetW = Math.max(64, Math.round(targetCanvasWidth));
  const safeTargetH = Math.max(64, Math.round(targetCanvasHeight));
  const safeHeadroom = Math.max(1, Math.min(1.5, headroomFactor));

  // Minimum scale needed for cover-fit plus Ken Burns zoom headroom
  const coverScale = Math.max(safeTargetW / safeImgW, safeTargetH / safeImgH);
  const desiredScale = coverScale * safeHeadroom;

  // Never upscale beyond native image pixels
  if (desiredScale >= 1) {
    return { width: safeImgW, height: safeImgH };
  }

  return {
    width: Math.max(1, Math.round(safeImgW * desiredScale)),
    height: Math.max(1, Math.round(safeImgH * desiredScale)),
  };
}

/**
 * Frame-pacing gate for requestAnimationFrame loops.
 * Caps canvas drawing to targetFps (default 30fps matching captureStream(30)),
 * preventing wasted 60Hz/120Hz/144Hz redraws that cause browser lag during recording.
 */
export function shouldRenderVideoFrame(
  nowMs: number,
  lastDrawMs: number,
  targetFps = 30
): boolean {
  if (!Number.isFinite(lastDrawMs) || lastDrawMs < 0) return true;
  const safeFps = Math.max(1, Math.min(60, targetFps));
  const frameIntervalMs = 1000 / safeFps;
  // 2ms tolerance avoids skipping frames due to minor rAF timer drift (e.g. 32.8ms on 60Hz)
  return nowMs - lastDrawMs >= frameIntervalMs - 2;
}
