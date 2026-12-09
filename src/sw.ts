import {
  loadOfflineCatalogListings,
  saveOfflineCatalogListings,
} from './utils/offlineCatalogDb';
import {
  ACTIVE_CACHES,
  IMAGES_CACHE,
  MAX_CACHED_IMAGES,
  PAGES_CACHE,
  SHELL_CACHE,
  collectCatalogWarmImageUrls,
  handleImageCacheFirst,
  handleStaticAssetRequest,
  isConstrainedConnection,
  isImageApiRoute,
  isImageRequest,
  isStaticAssetRequest,
  trimCacheEntries,
  warmImageUrls,
} from './utils/swCacheStrategy';
import type { TruckItem } from './types';

interface PrecacheEntryLike {
  url: string;
  revision?: string | null;
}

interface ExtendableEventLike extends Event {
  waitUntil(promise: Promise<unknown>): void;
}

interface FetchEventLike extends ExtendableEventLike {
  readonly request: Request;
  respondWith(response: Response | Promise<Response>): void;
}

interface ExtendableMessageEventLike extends ExtendableEventLike {
  readonly data: unknown;
}

interface ServiceWorkerClientLike {
  readonly url: string;
  focus(): Promise<ServiceWorkerClientLike>;
  navigate?(url: string): Promise<ServiceWorkerClientLike | null>;
}

interface ServiceWorkerClientsLike {
  claim(): Promise<void>;
  matchAll(options?: { type?: 'window' | 'worker' | 'sharedworker' | 'all'; includeUncontrolled?: boolean }): Promise<readonly ServiceWorkerClientLike[]>;
  openWindow?(url: string): Promise<ServiceWorkerClientLike | null>;
}

interface NotificationEventLike extends ExtendableEventLike {
  readonly notification: {
    close(): void;
    readonly data?: { url?: string; truckId?: string; messageId?: string };
  };
}

interface ServiceWorkerGlobalScopeLike {
  __WB_MANIFEST?: Array<PrecacheEntryLike | string>;
  readonly location: Location;
  readonly clients: ServiceWorkerClientsLike;
  skipWaiting(): Promise<void>;
  addEventListener(type: 'install' | 'activate', listener: (event: ExtendableEventLike) => void): void;
  addEventListener(type: 'fetch', listener: (event: FetchEventLike) => void): void;
  addEventListener(type: 'message', listener: (event: ExtendableMessageEventLike) => void): void;
  addEventListener(type: 'notificationclick', listener: (event: NotificationEventLike) => void): void;
}

declare global {
  interface Window {
    __WB_MANIFEST?: Array<PrecacheEntryLike | string>;
  }
}

const sw = self as unknown as ServiceWorkerGlobalScopeLike;

// Injected by vite-plugin-pwa during build (empty array in dev mode)
const PRECACHE_MANIFEST: Array<PrecacheEntryLike | string> = self.__WB_MANIFEST ?? [];

function normalizePrecacheUrls(entries: Array<PrecacheEntryLike | string>): string[] {
  const urls = new Set<string>(['/', '/index.html']);
  for (const entry of entries) {
    const rawUrl = typeof entry === 'string' ? entry : entry?.url;
    if (!rawUrl) continue;
    const normalized = rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`;
    urls.add(normalized);
  }
  return Array.from(urls);
}

function getNavigatorConnection():
  | { connection?: { saveData?: boolean; effectiveType?: string } }
  | undefined {
  if (typeof navigator === 'undefined') return undefined;
  return navigator as unknown as {
    connection?: { saveData?: boolean; effectiveType?: string };
  };
}

sw.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      const urls = normalizePrecacheUrls(PRECACHE_MANIFEST);
      await Promise.allSettled(
        urls.map(async (url) => {
          try {
            const response = await fetch(new Request(url, { cache: 'reload' }));
            if (response.ok) {
              await cache.put(url, response);
            }
          } catch {
            // Skip individual precache failures during dev/offline install
          }
        })
      );
      await sw.skipWaiting();
    })()
  );
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames.map((name) => {
          if (!ACTIVE_CACHES.has(name)) {
            return caches.delete(name);
          }
          return Promise.resolve(false);
        })
      );
      await sw.clients.claim();
    })()
  );
});

sw.addEventListener('message', (event) => {
  const data = event.data as { type?: string; listings?: TruckItem[]; urls?: unknown[] } | null;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SKIP_WAITING') {
    event.waitUntil(sw.skipWaiting());
    return;
  }

  if (data.type === 'WARM_IMAGES' && Array.isArray(data.urls)) {
    if (isConstrainedConnection(getNavigatorConnection())) return;
    const imageUrls = data.urls.filter((item): item is string => typeof item === 'string');
    if (imageUrls.length > 0) {
      event.waitUntil(
        warmImageUrls({
          urls: imageUrls,
          cacheStorage: caches,
          maxEntries: MAX_CACHED_IMAGES,
          maxBatch: 32,
          concurrency: 4,
        })
      );
    }
  }
});

async function handleListingsApiRequest(event: FetchEventLike): Promise<Response> {
  try {
    const networkResponse = await fetch(event.request);
    if (networkResponse.ok) {
      const cloned = networkResponse.clone();
      event.waitUntil(
        (async () => {
          try {
            const data = (await cloned.json()) as {
              source?: string;
              listings?: TruckItem[];
              listingsTable?: string | null;
              imagesTable?: string | null;
              host?: string;
              totalCount?: number;
            };
            if (Array.isArray(data?.listings) && data.listings.length > 0) {
              await saveOfflineCatalogListings(data.listings, {
                source: data.source === 'supabase' ? 'supabase' : 'local',
                listingsTable: data.listingsTable ?? null,
                imagesTable: data.imagesTable ?? null,
                host: data.host,
                totalCount:
                  typeof data.totalCount === 'number' ? data.totalCount : data.listings.length,
              });

              if (!isConstrainedConnection(getNavigatorConnection())) {
                const primaryPhotos = collectCatalogWarmImageUrls(data.listings, {
                  variant: 'card',
                  maxListings: 6,
                  photosPerTruck: 1,
                });
                if (primaryPhotos.length > 0) {
                  await warmImageUrls({
                    urls: primaryPhotos,
                    cacheStorage: caches,
                    maxEntries: MAX_CACHED_IMAGES,
                    maxBatch: 6,
                    concurrency: 2,
                  }).catch(() => 0);
                }
              }
            }
          } catch {
            // Non-JSON or malformed response; skip IndexedDB update
          }
        })()
      );
      return networkResponse;
    }

    if (networkResponse.status < 500) {
      return networkResponse;
    }
  } catch {
    // Offline or network unreachable — fall through to IndexedDB
  }

  const offlineSnapshot = await loadOfflineCatalogListings();
  if (offlineSnapshot.listings.length > 0) {
    const meta = offlineSnapshot.meta;
    const payload = {
      source: meta?.source === 'supabase' ? 'supabase' : 'development-local',
      supabaseConfigured: meta?.source === 'supabase',
      host: meta?.host,
      listingsTable: meta?.listingsTable ?? null,
      imagesTable: meta?.imagesTable ?? null,
      totalCount: meta?.totalCount ?? offlineSnapshot.listings.length,
      availableTables: [],
      listings: offlineSnapshot.listings,
      offlineCache: true,
      cachedAt: meta?.savedAt ?? null,
    };
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-Offline-Cache': 'indexeddb',
        'Cache-Control': 'no-store',
      },
    });
  }

  return new Response(
    JSON.stringify({
      source: 'development-local',
      supabaseConfigured: false,
      listingsTable: null,
      imagesTable: null,
      totalCount: 0,
      availableTables: [],
      listings: [],
      offlineCache: true,
      error: 'Sem conexão com a internet e nenhum catálogo salvo no IndexedDB ainda.',
    }),
    {
      status: 503,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-Offline-Cache': 'miss',
      },
    }
  );
}

async function handleNavigationRequest(request: Request): Promise<Response> {
  const pagesCache = await caches.open(PAGES_CACHE);
  const shellCache = await caches.open(SHELL_CACHE);

  try {
    const networkResponse = await fetch(request);
    if (networkResponse.ok) {
      void pagesCache
        .put(request, networkResponse.clone())
        .then(() => trimCacheEntries(caches, PAGES_CACHE, 15));
      void shellCache.put('/', networkResponse.clone());
    }
    return networkResponse;
  } catch {
    const exactMatch = (await pagesCache.match(request)) || (await shellCache.match(request));
    if (exactMatch) return exactMatch;

    const appShell =
      (await shellCache.match('/')) ||
      (await shellCache.match('/index.html')) ||
      (await pagesCache.match('/'));
    if (appShell) return appShell;

    return new Response(
      '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline — Caminhões à Venda</title></head><body style="font-family:system-ui,sans-serif;background:#040a18;color:#f8fafc;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center"><div><h1>Você está offline</h1><p>Abra o catálogo online ao menos uma vez para salvar os anúncios localmente.</p></div></body></html>',
      {
        status: 503,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }
    );
  }
}

sw.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  const sameOrigin = url.origin === sw.location.origin;

  // 1. Catalog API (/api/listings): Network-First + IndexedDB storage & offline fallback
  if (sameOrigin && url.pathname === '/api/listings') {
    event.respondWith(handleListingsApiRequest(event));
    return;
  }

  const waitUntil = (promise: Promise<unknown>) => event.waitUntil(promise);

  // Cacheable image API routes (/api/site-assets/*, /api/media/image-proxy) use aggressive Cache-First
  if (sameOrigin && isImageApiRoute(url)) {
    event.respondWith(
      handleImageCacheFirst({
        request,
        cacheStorage: caches,
        waitUntil,
      })
    );
    return;
  }

  // Never intercept other /api/* endpoints (auth, Gemini AI, broadcasts, FFmpeg, etc.)
  if (sameOrigin && url.pathname.startsWith('/api/')) {
    return;
  }

  // 2. SPA navigation (/, /caminhoes, /caminhoes/:id, etc.)
  if (request.mode === 'navigate') {
    event.respondWith(handleNavigationRequest(request));
    return;
  }

  // 3. Vehicle photos & icons (same-origin + remote storage images): Cache-First
  if (isImageRequest(url, request)) {
    event.respondWith(
      handleImageCacheFirst({
        request,
        cacheStorage: caches,
        waitUntil,
      })
    );
    return;
  }

  // 4. Static JS/CSS/font bundles & Google Fonts
  if (isStaticAssetRequest(url, request, sameOrigin)) {
    event.respondWith(
      handleStaticAssetRequest({
        request,
        cacheStorage: caches,
        waitUntil,
      })
    );
  }
});

// Handle background notification clicks for chat messages
sw.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/painel/mensagens';

  event.waitUntil(
    (async () => {
      const clientList = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clientList) {
        if ('focus' in client && client.url.includes(sw.location.origin)) {
          if (typeof client.navigate === 'function' && targetUrl) {
            void client.navigate(targetUrl);
          }
          return client.focus();
        }
      }
      if (typeof sw.clients.openWindow === 'function') {
        return sw.clients.openWindow(targetUrl);
      }
    })()
  );
});

// Touch IMAGES_CACHE symbol for any external tooling/inspections
void IMAGES_CACHE;

