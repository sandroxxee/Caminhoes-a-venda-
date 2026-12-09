import type { TruckItem } from '../types';
import { resolveImageSources, type ImageVariant } from './imageOptimization';

export const SHELL_CACHE = 'cv-shell-v2';
export const PAGES_CACHE = 'cv-pages-v2';
export const ASSETS_CACHE = 'cv-assets-v2';
export const IMAGES_CACHE = 'cv-images-v3';
export const ACTIVE_CACHES = new Set([SHELL_CACHE, PAGES_CACHE, ASSETS_CACHE, IMAGES_CACHE]);

export const MAX_CACHED_IMAGES = 500;
export const MAX_CACHED_ASSETS = 160;
export const MAX_IMAGE_CACHE_AGE_MS = 30 * 24 * 60 * 60 * 1000;
export const DEFAULT_IMAGE_FETCH_TIMEOUT_MS = 8000;
export const DEFAULT_ASSET_FETCH_TIMEOUT_MS = 10000;

export interface CacheLike {
  match(request: Request | string): Promise<Response | undefined>;
  put(request: Request | string, response: Response): Promise<void>;
  keys(): Promise<readonly Request[]>;
  delete(request: Request | string): Promise<boolean>;
}

export interface CacheStorageLike {
  open(cacheName: string): Promise<CacheLike>;
  keys(): Promise<string[]>;
  delete(cacheName: string): Promise<boolean>;
}

export type CacheableKind = 'image' | 'asset';

export interface CacheStrategyContext {
  request: Request;
  cacheStorage: CacheStorageLike;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  maxEntries?: number;
  waitUntil?: (promise: Promise<unknown>) => void;
}

const IMAGE_EXT_REGEX = /\.(?:png|jpe?g|webp|gif|svg|avif|ico)$/i;
const SUPABASE_RENDER_IMAGE_REGEX = /^\/storage\/v1\/render\/image\/public\//i;
const SUPABASE_OBJECT_PUBLIC_REGEX = /^\/storage\/v1\/object\/public\//i;
const SITE_ASSETS_IMAGE_REGEX = /^\/api\/site-assets\/(?:covers|icons)\//i;
const IMAGE_PROXY_ROUTE = '/api/media/image-proxy';
const FONT_EXT_REGEX = /\.(?:woff2?|ttf|otf|eot)$/i;
const STATIC_ASSET_EXT_REGEX = /\.(?:js|mjs|css|woff2?|ttf|otf|eot|wasm)$/i;
const HTML_CONTENT_TYPE_REGEX = /(?:text\/html|application\/xhtml\+xml)/i;

const inFlightImageFetches = new Map<string, Promise<Response | null>>();
const inFlightAssetFetches = new Map<string, Promise<Response | null>>();

export function isImageApiRoute(url: URL): boolean {
  return SITE_ASSETS_IMAGE_REGEX.test(url.pathname) || url.pathname === IMAGE_PROXY_ROUTE;
}

export function isImmutableImageRequest(url: URL): boolean {
  const path = url.pathname;
  if (path.startsWith('/assets/') || path.startsWith('/src/assets/images/')) return true;
  if (SITE_ASSETS_IMAGE_REGEX.test(path)) return true;
  if (SUPABASE_OBJECT_PUBLIC_REGEX.test(path) || SUPABASE_RENDER_IMAGE_REGEX.test(path)) {
    return true;
  }
  return false;
}

export function isImageRequest(url: URL, request: Pick<Request, 'destination'>): boolean {
  if (request.destination === 'image') return true;
  if (IMAGE_EXT_REGEX.test(url.pathname)) return true;
  if (SUPABASE_RENDER_IMAGE_REGEX.test(url.pathname)) return true;
  if (SUPABASE_OBJECT_PUBLIC_REGEX.test(url.pathname)) return true;
  if (isImageApiRoute(url)) return true;
  return false;
}

export function isImmutableStaticAsset(
  url: URL,
  request: Pick<Request, 'destination'>
): boolean {
  if (url.hostname === 'fonts.gstatic.com') return true;
  if (request.destination === 'font' || FONT_EXT_REGEX.test(url.pathname)) return true;
  if (url.pathname.startsWith('/assets/')) return true;
  return false;
}

export function isStaticAssetRequest(
  url: URL,
  request: Pick<Request, 'destination'>,
  sameOrigin: boolean
): boolean {
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    return true;
  }
  if (!sameOrigin) return false;

  if (
    request.destination === 'script' ||
    request.destination === 'style' ||
    request.destination === 'font' ||
    request.destination === 'worker'
  ) {
    return true;
  }

  return (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/node_modules/') ||
    STATIC_ASSET_EXT_REGEX.test(url.pathname)
  );
}

export function isCacheableResponse(
  response: Response | null | undefined,
  kind: CacheableKind
): response is Response {
  if (!response) return false;
  if (response.type === 'opaqueredirect') return false;
  if (response.type === 'opaque') return true;
  if (!response.ok) return false;

  const cacheControl = response.headers?.get?.('cache-control')?.toLowerCase() ?? '';
  if (cacheControl.includes('no-store')) return false;

  const contentType = response.headers?.get?.('content-type')?.toLowerCase().trim() ?? '';
  if (contentType && HTML_CONTENT_TYPE_REGEX.test(contentType)) {
    return false;
  }

  if (kind === 'image' && contentType) {
    const isImageMime =
      contentType.startsWith('image/') ||
      contentType.startsWith('application/octet-stream') ||
      contentType.startsWith('binary/octet-stream');
    if (!isImageMime) {
      return false;
    }
  }

  return true;
}

export function isCachedResponseStale(
  response: Response,
  nowMs: number = Date.now(),
  maxAgeMs: number = MAX_IMAGE_CACHE_AGE_MS
): boolean {
  if (response.type === 'opaque') return false;
  const dateHeader = response.headers?.get?.('date');
  if (!dateHeader) return false;
  const parsedMs = Date.parse(dateHeader);
  if (!Number.isFinite(parsedMs)) return false;
  return nowMs - parsedMs > maxAgeMs;
}

export async function trimCacheEntries(
  cacheStorage: CacheStorageLike,
  cacheName: string,
  maxEntries: number
): Promise<void> {
  if (maxEntries <= 0) return;
  try {
    const cache = await cacheStorage.open(cacheName);
    const keys = await cache.keys();
    if (keys.length <= maxEntries) return;
    const excess = keys.length - maxEntries;
    for (let i = 0; i < excess; i++) {
      await cache.delete(keys[i]);
    }
  } catch {
    // Ignore cache trim errors
  }
}

async function putInCacheWithQuotaRecovery(
  cache: CacheLike,
  cacheStorage: CacheStorageLike,
  cacheName: string,
  request: Request,
  response: Response,
  maxEntries: number
): Promise<void> {
  try {
    await cache.put(request, response.clone());
    await trimCacheEntries(cacheStorage, cacheName, maxEntries);
  } catch {
    // Quota recovery: evict oldest 30% of entries and retry once
    try {
      const reducedTarget = Math.max(20, Math.floor(maxEntries * 0.7));
      const keys = await cache.keys();
      const evictCount = Math.max(5, keys.length - reducedTarget);
      for (let i = 0; i < Math.min(evictCount, keys.length); i++) {
        await cache.delete(keys[i]);
      }
      await cache.put(request, response);
    } catch {
      // Ignore unrecoverable storage quota errors
    }
  }
}

export async function fetchWithTimeout(
  request: Request,
  fetchFn: typeof fetch = fetch,
  timeoutMs: number = DEFAULT_IMAGE_FETCH_TIMEOUT_MS
): Promise<Response | null> {
  if (request.signal?.aborted) {
    return null;
  }

  const controller =
    timeoutMs > 0 && typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timerId: ReturnType<typeof setTimeout> | undefined;

  let targetRequest = request;
  if (controller) {
    try {
      targetRequest = new Request(request, { signal: controller.signal });
    } catch {
      targetRequest = request;
    }
  }

  const fetchPromise = Promise.resolve()
    .then(() => fetchFn(targetRequest))
    .catch(() => null);

  if (timeoutMs <= 0) {
    return fetchPromise;
  }

  const timeoutPromise = new Promise<null>((resolve) => {
    timerId = setTimeout(() => {
      controller?.abort();
      resolve(null);
    }, timeoutMs);
  });

  try {
    return await Promise.race([fetchPromise, timeoutPromise]);
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

function scheduleBackground(
  waitUntil: ((promise: Promise<unknown>) => void) | undefined,
  promise: Promise<unknown>
): void {
  if (waitUntil) {
    waitUntil(promise);
  } else {
    void promise;
  }
}

function createOfflineResponse(statusText = 'Offline'): Response {
  return new Response('', { status: 504, statusText });
}

function runDeduplicatedFetch(
  registry: Map<string, Promise<Response | null>>,
  cacheKey: string,
  task: () => Promise<Response | null>
): Promise<Response | null> {
  const existing = registry.get(cacheKey);
  if (existing) {
    return existing.then((res) => (res ? res.clone() : null));
  }

  const pending = task().finally(() => {
    registry.delete(cacheKey);
  });
  registry.set(cacheKey, pending);
  return pending.then((res) => (res ? res.clone() : null));
}

/**
 * Aggressive Cache-First strategy for truck catalog photos, icons, and remote storage images:
 * 1. Check IMAGES_CACHE, then precached SHELL_CACHE — return immediately on hit (`0ms`).
 * 2. If a non-immutable cached photo exceeds 30 days, return it immediately and refresh silently in background.
 * 3. On miss, fetch with timeout & deduplicate concurrent requests for the same URL.
 * 4. Persist valid image/opaque responses with quota-recovery eviction up to 500 entries.
 * 5. Return 504 on offline/timeout so <OptimizedImage> can fall back cleanly.
 */
export async function handleImageCacheFirst({
  request,
  cacheStorage,
  fetchFn = fetch,
  timeoutMs = DEFAULT_IMAGE_FETCH_TIMEOUT_MS,
  maxEntries = MAX_CACHED_IMAGES,
  waitUntil,
}: CacheStrategyContext): Promise<Response> {
  const imagesCache = await cacheStorage.open(IMAGES_CACHE);
  const cachedImage = await imagesCache.match(request);
  if (cachedImage) {
    const url = new URL(request.url);
    if (!isImmutableImageRequest(url) && isCachedResponseStale(cachedImage)) {
      scheduleBackground(
        waitUntil,
        runDeduplicatedFetch(inFlightImageFetches, `bg:${request.url}`, async () => {
          const fresh = await fetchWithTimeout(request, fetchFn, timeoutMs);
          if (isCacheableResponse(fresh, 'image')) {
            await putInCacheWithQuotaRecovery(
              imagesCache,
              cacheStorage,
              IMAGES_CACHE,
              request,
              fresh,
              maxEntries
            );
          }
          return fresh;
        })
      );
    }
    return cachedImage;
  }

  const shellCache = await cacheStorage.open(SHELL_CACHE);
  const precachedImage = await shellCache.match(request);
  if (precachedImage) {
    return precachedImage;
  }

  const networkResponse = await runDeduplicatedFetch(inFlightImageFetches, request.url, async () => {
    const response = await fetchWithTimeout(request, fetchFn, timeoutMs);
    if (isCacheableResponse(response, 'image')) {
      const cacheCopy = response.clone();
      scheduleBackground(
        waitUntil,
        putInCacheWithQuotaRecovery(
          imagesCache,
          cacheStorage,
          IMAGES_CACHE,
          request,
          cacheCopy,
          maxEntries
        )
      );
    }
    return response;
  });

  if (networkResponse) {
    return networkResponse;
  }

  return createOfflineResponse('Image offline');
}

/**
 * Static asset strategy:
 * - Immutable assets (/assets/*, fonts, fonts.gstatic.com): Cache-First for instant loads.
 * - Unhashed/dev modules & font stylesheets (/src/*, /@*, /node_modules/*, fonts.googleapis.com):
 *   Stale-While-Revalidate with HTML/error protection.
 */
export async function handleStaticAssetRequest({
  request,
  cacheStorage,
  fetchFn = fetch,
  timeoutMs = DEFAULT_ASSET_FETCH_TIMEOUT_MS,
  maxEntries = MAX_CACHED_ASSETS,
  waitUntil,
}: CacheStrategyContext): Promise<Response> {
  const url = new URL(request.url);
  const immutable = isImmutableStaticAsset(url, request);
  const assetsCache = await cacheStorage.open(ASSETS_CACHE);

  const cachedAsset = await assetsCache.match(request);
  const shellCache = await cacheStorage.open(SHELL_CACHE);
  const precachedAsset = cachedAsset ? undefined : await shellCache.match(request);
  const cached = cachedAsset ?? precachedAsset;

  const revalidate = () =>
    runDeduplicatedFetch(inFlightAssetFetches, request.url, async () => {
      const response = await fetchWithTimeout(request, fetchFn, timeoutMs);
      if (isCacheableResponse(response, 'asset')) {
        const cacheCopy = response.clone();
        await putInCacheWithQuotaRecovery(
          assetsCache,
          cacheStorage,
          ASSETS_CACHE,
          request,
          cacheCopy,
          maxEntries
        );
      }
      return response;
    });

  if (cached) {
    if (!immutable) {
      scheduleBackground(waitUntil, revalidate());
    }
    return cached;
  }

  const fresh = await revalidate();
  if (fresh) {
    return fresh;
  }

  return createOfflineResponse('Asset offline');
}

export function isConstrainedConnection(nav?: {
  connection?: { saveData?: boolean; effectiveType?: string };
}): boolean {
  const conn = nav?.connection;
  if (!conn) return false;
  if (conn.saveData) return true;
  return conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g';
}

/**
 * Collects the exact optimized photo URLs rendered by `<OptimizedImage>` for a list of catalog
 * trucks (e.g., `-480w.webp` for local JPEGs or `/storage/v1/render/image/public/...` for Supabase),
 * ensuring SW background warmups populate the exact cache keys used during scrolling.
 */
export function collectCatalogWarmImageUrls(
  listings: readonly TruckItem[],
  options?: {
    variant?: ImageVariant;
    maxListings?: number;
    photosPerTruck?: number;
  }
): string[] {
  const variant = options?.variant ?? 'card';
  const maxListings = options?.maxListings ?? 24;
  const photosPerTruck = Math.max(1, options?.photosPerTruck ?? 1);
  const urls: string[] = [];
  const seen = new Set<string>();

  const pushResolved = (rawUrl: string | null | undefined) => {
    const clean = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    if (!clean || clean.startsWith('data:') || clean.startsWith('blob:')) return;

    const resolved = resolveImageSources(clean, { variant });
    const targetUrl =
      (resolved.canUseWebpSource && resolved.webpSrc) ||
      resolved.optimizedSrc ||
      resolved.fallbackSrc ||
      clean;

    if (
      targetUrl &&
      !targetUrl.startsWith('data:') &&
      !targetUrl.startsWith('blob:') &&
      !seen.has(targetUrl)
    ) {
      seen.add(targetUrl);
      urls.push(targetUrl);
    }
  };

  for (const truck of listings.slice(0, maxListings)) {
    if (!Array.isArray(truck.imagens) || truck.imagens.length === 0) continue;
    const ordered = [...truck.imagens].sort((a, b) => {
      if (Boolean(a.principal) !== Boolean(b.principal)) return a.principal ? -1 : 1;
      return (a.ordem ?? 0) - (b.ordem ?? 0);
    });
    for (const img of ordered.slice(0, photosPerTruck)) {
      pushResolved(img.image_url);
    }
  }

  return urls;
}

/**
 * Gently warms uncached image URLs into IMAGES_CACHE in small batches without
 * blocking UI or overwriting existing cached images.
 */
export async function warmImageUrls({
  urls,
  cacheStorage,
  fetchFn = fetch,
  timeoutMs = DEFAULT_IMAGE_FETCH_TIMEOUT_MS,
  maxEntries = MAX_CACHED_IMAGES,
  maxBatch = 32,
  concurrency = 4,
}: {
  urls: readonly string[];
  cacheStorage: CacheStorageLike;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  maxEntries?: number;
  maxBatch?: number;
  concurrency?: number;
}): Promise<number> {
  const uniqueUrls = Array.from(
    new Set(
      urls
        .map((u) => (typeof u === 'string' ? u.trim() : ''))
        .filter((u) => u.startsWith('/') || u.startsWith('https://') || u.startsWith('http://'))
    )
  ).slice(0, maxBatch);

  if (uniqueUrls.length === 0) return 0;

  const imagesCache = await cacheStorage.open(IMAGES_CACHE);
  const shellCache = await cacheStorage.open(SHELL_CACHE);

  const missingRequests: Request[] = [];
  for (const url of uniqueUrls) {
    const req = new Request(url, { method: 'GET' });
    const inImages = await imagesCache.match(req);
    if (inImages) continue;
    const inShell = await shellCache.match(req);
    if (inShell) continue;
    missingRequests.push(req);
  }

  let warmed = 0;
  for (let i = 0; i < missingRequests.length; i += concurrency) {
    const slice = missingRequests.slice(i, i + concurrency);
    await Promise.all(
      slice.map(async (req) => {
        const res = await fetchWithTimeout(req, fetchFn, timeoutMs);
        if (isCacheableResponse(res, 'image')) {
          await putInCacheWithQuotaRecovery(
            imagesCache,
            cacheStorage,
            IMAGES_CACHE,
            req,
            res,
            maxEntries
          );
          warmed += 1;
        }
      })
    );
  }

  return warmed;
}
