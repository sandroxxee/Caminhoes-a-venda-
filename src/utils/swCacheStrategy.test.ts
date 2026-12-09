import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ASSETS_CACHE,
  IMAGES_CACHE,
  MAX_CACHED_IMAGES,
  SHELL_CACHE,
  collectCatalogWarmImageUrls,
  handleImageCacheFirst,
  handleStaticAssetRequest,
  isCacheableResponse,
  isCachedResponseStale,
  isConstrainedConnection,
  isImageApiRoute,
  isImageRequest,
  isImmutableImageRequest,
  isImmutableStaticAsset,
  isStaticAssetRequest,
  trimCacheEntries,
  warmImageUrls,
  type CacheLike,
  type CacheStorageLike,
} from './swCacheStrategy.ts';
import type { TruckItem } from '../types.ts';

function createMemoryCacheStorage(): {
  storage: CacheStorageLike;
  getStore: (name: string) => Map<string, Response>;
} {
  const stores = new Map<string, Map<string, Response>>();

  const ensureStore = (name: string): Map<string, Response> => {
    let map = stores.get(name);
    if (!map) {
      map = new Map<string, Response>();
      stores.set(name, map);
    }
    return map;
  };

  const toKey = (request: Request | string): string =>
    typeof request === 'string' ? request : request.url;

  const storage: CacheStorageLike = {
    async open(cacheName: string): Promise<CacheLike> {
      const store = ensureStore(cacheName);
      return {
        async match(request: Request | string): Promise<Response | undefined> {
          const hit = store.get(toKey(request));
          return hit ? hit.clone() : undefined;
        },
        async put(request: Request | string, response: Response): Promise<void> {
          store.set(toKey(request), response);
        },
        async keys(): Promise<readonly Request[]> {
          return Array.from(store.keys()).map((url) => new Request(url));
        },
        async delete(request: Request | string): Promise<boolean> {
          return store.delete(toKey(request));
        },
      };
    },
    async keys(): Promise<string[]> {
      return Array.from(stores.keys());
    },
    async delete(cacheName: string): Promise<boolean> {
      return stores.delete(cacheName);
    },
  };

  return {
    storage,
    getStore: ensureStore,
  };
}

function createOpaqueMockResponse(): Response {
  const mock = {
    type: 'opaque',
    status: 0,
    ok: false,
    headers: new Headers(),
    clone() {
      return createOpaqueMockResponse();
    },
  };
  return mock as unknown as Response;
}

test('classifies vehicle photos, Supabase render transforms, immutable assets, and Google Fonts', () => {
  const localWebp = new URL('https://caminhoes.test/assets/images/volvo-fh-480w.webp');
  assert.equal(isImageRequest(localWebp, { destination: 'image' }), true);

  const supabaseTransform = new URL(
    'https://abc.supabase.co/storage/v1/render/image/public/trucks/actros?width=480&quality=75&resize=contain'
  );
  assert.equal(isImageRequest(supabaseTransform, { destination: '' }), true);

  const hashedBundle = new URL('https://caminhoes.test/assets/index-D9f2a1.js');
  assert.equal(isStaticAssetRequest(hashedBundle, { destination: 'script' }, true), true);
  assert.equal(isImmutableStaticAsset(hashedBundle, { destination: 'script' }), true);

  const devModule = new URL('https://caminhoes.test/src/App.tsx');
  assert.equal(isStaticAssetRequest(devModule, { destination: 'script' }, true), true);
  assert.equal(isImmutableStaticAsset(devModule, { destination: 'script' }), false);

  const googleFontsCss = new URL('https://fonts.googleapis.com/css2?family=Inter');
  assert.equal(isStaticAssetRequest(googleFontsCss, { destination: 'style' }, false), true);
  assert.equal(isImmutableStaticAsset(googleFontsCss, { destination: 'style' }), false);

  const googleFontsWoff = new URL('https://fonts.gstatic.com/s/inter/v18/font.woff2');
  assert.equal(isStaticAssetRequest(googleFontsWoff, { destination: 'font' }, false), true);
  assert.equal(isImmutableStaticAsset(googleFontsWoff, { destination: 'font' }), true);
});

test('isCacheableResponse allows valid images and opaque responses, rejecting HTML fallbacks, 4xx/5xx, and no-store', () => {
  assert.equal(
    isCacheableResponse(
      new Response('binary-webp', {
        status: 200,
        headers: { 'Content-Type': 'image/webp' },
      }),
      'image'
    ),
    true
  );

  assert.equal(isCacheableResponse(createOpaqueMockResponse(), 'image'), true);

  // SPA HTML fallback disguised with status 200 must never enter image or asset cache
  assert.equal(
    isCacheableResponse(
      new Response('<!doctype html><html></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }),
      'image'
    ),
    false
  );
  assert.equal(
    isCacheableResponse(
      new Response('<!doctype html><html></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      }),
      'asset'
    ),
    false
  );

  assert.equal(isCacheableResponse(new Response('Not found', { status: 404 }), 'image'), false);
  assert.equal(
    isCacheableResponse(
      new Response('img', {
        status: 200,
        headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store' },
      }),
      'image'
    ),
    false
  );
});

test('handleImageCacheFirst serves IMAGES_CACHE and SHELL_CACHE hits instantaneously without hitting network', async () => {
  const { storage, getStore } = createMemoryCacheStorage();
  const url = 'https://caminhoes.test/assets/images/scania-r450.webp';
  getStore(IMAGES_CACHE).set(
    url,
    new Response('cached-scania', { status: 200, headers: { 'Content-Type': 'image/webp' } })
  );

  let fetchCalls = 0;
  const hit = await handleImageCacheFirst({
    request: new Request(url),
    cacheStorage: storage,
    fetchFn: async () => {
      fetchCalls += 1;
      return new Response('network-scania', { status: 200 });
    },
  });

  assert.equal(fetchCalls, 0);
  assert.equal(await hit.text(), 'cached-scania');

  // Precache hit in SHELL_CACHE also resolves without network
  const iconUrl = 'https://caminhoes.test/pwa-192x192.png';
  getStore(SHELL_CACHE).set(
    iconUrl,
    new Response('precached-icon', { status: 200, headers: { 'Content-Type': 'image/png' } })
  );
  const precacheHit = await handleImageCacheFirst({
    request: new Request(iconUrl),
    cacheStorage: storage,
    fetchFn: async () => {
      fetchCalls += 1;
      return new Response('unexpected', { status: 200 });
    },
  });
  assert.equal(fetchCalls, 0);
  assert.equal(await precacheHit.text(), 'precached-icon');
});

test('handleImageCacheFirst fetches on miss, stores in cache, and deduplicates concurrent requests', async () => {
  const { storage, getStore } = createMemoryCacheStorage();
  const pendingTasks: Promise<unknown>[] = [];
  const url = 'https://cdn.example.com/trucks/actros-2651.jpg';

  let fetchCalls = 0;
  const fetchFn: typeof fetch = async () => {
    fetchCalls += 1;
    await new Promise((r) => setTimeout(r, 15));
    return new Response('actros-bytes', {
      status: 200,
      headers: { 'Content-Type': 'image/jpeg' },
    });
  };

  const [res1, res2] = await Promise.all([
    handleImageCacheFirst({
      request: new Request(url),
      cacheStorage: storage,
      fetchFn,
      waitUntil: (p) => pendingTasks.push(p),
    }),
    handleImageCacheFirst({
      request: new Request(url),
      cacheStorage: storage,
      fetchFn,
      waitUntil: (p) => pendingTasks.push(p),
    }),
  ]);

  await Promise.all(pendingTasks);

  assert.equal(fetchCalls, 1);
  assert.equal(await res1.text(), 'actros-bytes');
  assert.equal(await res2.text(), 'actros-bytes');
  assert.equal(getStore(IMAGES_CACHE).has(url), true);
});

test('handleImageCacheFirst handles unstable/slow/offline network gracefully with 504 timeout', async () => {
  const { storage, getStore } = createMemoryCacheStorage();
  const slowUrl = 'https://cdn.example.com/trucks/slow-photo.webp';

  const timedOut = await handleImageCacheFirst({
    request: new Request(slowUrl),
    cacheStorage: storage,
    timeoutMs: 25,
    fetchFn: async () =>
      new Promise<Response>((resolve) => {
        setTimeout(() => resolve(new Response('late', { status: 200 })), 150);
      }),
  });

  assert.equal(timedOut.status, 504);
  assert.equal(getStore(IMAGES_CACHE).has(slowUrl), false);

  const errorUrl = 'https://cdn.example.com/trucks/offline-photo.jpg';
  const offlineRes = await handleImageCacheFirst({
    request: new Request(errorUrl),
    cacheStorage: storage,
    fetchFn: async () => {
      throw new Error('Network disconnected');
    },
  });

  assert.equal(offlineRes.status, 504);
  assert.equal(getStore(IMAGES_CACHE).has(errorUrl), false);
});

test('trimCacheEntries evicts oldest entries when cache exceeds maxEntries', async () => {
  const { storage, getStore } = createMemoryCacheStorage();
  const cache = await storage.open(IMAGES_CACHE);

  for (let i = 1; i <= 5; i++) {
    await cache.put(
      `https://caminhoes.test/img-${i}.webp`,
      new Response(`img-${i}`, { status: 200, headers: { 'Content-Type': 'image/webp' } })
    );
  }

  await trimCacheEntries(storage, IMAGES_CACHE, 3);
  const remaining = Array.from(getStore(IMAGES_CACHE).keys());
  assert.deepEqual(remaining, [
    'https://caminhoes.test/img-3.webp',
    'https://caminhoes.test/img-4.webp',
    'https://caminhoes.test/img-5.webp',
  ]);
});

test('handleStaticAssetRequest uses Cache-First for immutable bundles and SWR for dev/stylesheet assets', async () => {
  const { storage, getStore } = createMemoryCacheStorage();
  const pendingTasks: Promise<unknown>[] = [];

  const bundleUrl = 'https://caminhoes.test/assets/vendor-abc123.js';
  getStore(ASSETS_CACHE).set(
    bundleUrl,
    new Response('console.log("v1")', {
      status: 200,
      headers: { 'Content-Type': 'application/javascript' },
    })
  );

  let bundleFetchCount = 0;
  const bundleRes = await handleStaticAssetRequest({
    request: new Request(bundleUrl),
    cacheStorage: storage,
    fetchFn: async () => {
      bundleFetchCount += 1;
      return new Response('console.log("v2")', { status: 200 });
    },
    waitUntil: (p) => pendingTasks.push(p),
  });
  await Promise.all(pendingTasks);
  assert.equal(bundleFetchCount, 0);
  assert.equal(await bundleRes.text(), 'console.log("v1")');

  // Unhashed Google Fonts stylesheet revalidates in background (SWR)
  const cssUrl = 'https://fonts.googleapis.com/css2?family=Inter';
  getStore(ASSETS_CACHE).set(
    cssUrl,
    new Response('/* old css */', { status: 200, headers: { 'Content-Type': 'text/css' } })
  );

  let cssFetchCount = 0;
  const swrRes = await handleStaticAssetRequest({
    request: new Request(cssUrl),
    cacheStorage: storage,
    fetchFn: async () => {
      cssFetchCount += 1;
      return new Response('/* fresh css */', {
        status: 200,
        headers: { 'Content-Type': 'text/css' },
      });
    },
    waitUntil: (p) => pendingTasks.push(p),
  });

  assert.equal(await swrRes.text(), '/* old css */');
  await Promise.all(pendingTasks);
  assert.equal(cssFetchCount, 1);
  assert.equal(await getStore(ASSETS_CACHE).get(cssUrl)?.text(), '/* fresh css */');
});

test('warmImageUrls skips already cached photos, respects constrained connections, and trims cache', async () => {
  assert.equal(isConstrainedConnection({ connection: { saveData: true } }), true);
  assert.equal(isConstrainedConnection({ connection: { effectiveType: '2g' } }), true);
  assert.equal(isConstrainedConnection({ connection: { effectiveType: '4g' } }), false);

  const { storage, getStore } = createMemoryCacheStorage();
  getStore(IMAGES_CACHE).set(
    'https://caminhoes.test/a.webp',
    new Response('a', { status: 200, headers: { 'Content-Type': 'image/webp' } })
  );

  let fetched: string[] = [];
  const warmed = await warmImageUrls({
    urls: [
      'https://caminhoes.test/a.webp',
      'https://caminhoes.test/b.webp',
      'https://caminhoes.test/c.webp',
      'https://caminhoes.test/bad.html',
    ],
    cacheStorage: storage,
    maxEntries: 2,
    fetchFn: async (input) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      fetched.push(url);
      if (url.endsWith('.html')) {
        return new Response('<html>404</html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        });
      }
      return new Response('img-ok', {
        status: 200,
        headers: { 'Content-Type': 'image/webp' },
      });
    },
  });

  assert.equal(warmed, 2);
  assert.deepEqual(fetched, [
    'https://caminhoes.test/b.webp',
    'https://caminhoes.test/c.webp',
    'https://caminhoes.test/bad.html',
  ]);
  // Trimmed to maxEntries=2: b.webp & c.webp remain
  assert.equal(getStore(IMAGES_CACHE).size, 2);
  assert.equal(getStore(IMAGES_CACHE).has('https://caminhoes.test/bad.html'), false);
});

test('recognizes Supabase storage URLs, image API routes, stale headers, and 500-entry budget', () => {
  assert.equal(MAX_CACHED_IMAGES, 500);

  const siteAssetUrl = new URL('https://caminhoes.test/api/site-assets/covers/123-abc.webp');
  assert.equal(isImageApiRoute(siteAssetUrl), true);
  assert.equal(isImageRequest(siteAssetUrl, { destination: '' }), true);
  assert.equal(isImmutableImageRequest(siteAssetUrl), true);

  const proxyUrl = new URL('https://caminhoes.test/api/media/image-proxy?url=https%3A%2F%2Fx.supabase.co%2Fstorage%2Fv1%2Fobject%2Fpublic%2Fa.jpg');
  assert.equal(isImageApiRoute(proxyUrl), true);
  assert.equal(isImageRequest(proxyUrl, { destination: '' }), true);

  const sbObject = new URL('https://abc.supabase.co/storage/v1/object/public/truck-images/scania');
  assert.equal(isImageRequest(sbObject, { destination: '' }), true);
  assert.equal(isImmutableImageRequest(sbObject), true);

  const freshRes = new Response('ok', {
    status: 200,
    headers: { Date: new Date(1_700_000_000_000).toUTCString() },
  });
  assert.equal(isCachedResponseStale(freshRes, 1_700_000_000_000 + 1000 * 60 * 60), false);

  const oldRes = new Response('ok', {
    status: 200,
    headers: { Date: new Date(1_700_000_000_000).toUTCString() },
  });
  assert.equal(isCachedResponseStale(oldRes, 1_700_000_000_000 + 40 * 24 * 60 * 60 * 1000), true);
});

test('handleImageCacheFirst recovers from QuotaExceededError by evicting oldest entries and retrying put', async () => {
  const store = new Map<string, Response>();
  for (let i = 1; i <= 10; i++) {
    store.set(`https://caminhoes.test/old-${i}.webp`, new Response(`old-${i}`, { status: 200 }));
  }

  let putAttempts = 0;
  const quotaStorage: CacheStorageLike = {
    async open() {
      return {
        async match(req) {
          const key = typeof req === 'string' ? req : req.url;
          return store.get(key);
        },
        async put(req, res) {
          putAttempts += 1;
          if (putAttempts === 1) {
            throw new DOMException('Quota exceeded', 'QuotaExceededError');
          }
          const key = typeof req === 'string' ? req : req.url;
          store.set(key, res);
        },
        async keys() {
          return Array.from(store.keys()).map((u) => new Request(u));
        },
        async delete(req) {
          const key = typeof req === 'string' ? req : req.url;
          return store.delete(key);
        },
      };
    },
    async keys() {
      return [IMAGES_CACHE];
    },
    async delete() {
      return true;
    },
  };

  const pending: Promise<unknown>[] = [];
  const res = await handleImageCacheFirst({
    request: new Request('https://caminhoes.test/new-truck.webp'),
    cacheStorage: quotaStorage,
    maxEntries: 10,
    waitUntil: (p) => pending.push(p),
    fetchFn: async () =>
      new Response('new-bytes', {
        status: 200,
        headers: { 'Content-Type': 'image/webp' },
      }),
  });
  await Promise.all(pending);

  assert.equal(res.status, 200);
  assert.equal(putAttempts, 2);
  assert.equal(store.has('https://caminhoes.test/new-truck.webp'), true);
  assert.ok(store.size < 10);
});

test('collectCatalogWarmImageUrls resolves exact optimized WebP and Supabase render URLs', () => {
  const sampleTrucks = [
    {
      id: 't1',
      imagens: [
        { id: '1', image_url: '/src/assets/images/truck_scania_blue_1794670549072.jpg', principal: true, ordem: 0 },
        { id: '2', image_url: '/src/assets/images/truck_actros_white_1794670547112.jpg', principal: false, ordem: 1 },
      ],
    },
    {
      id: 't2',
      imagens: [
        {
          id: '3',
          image_url: 'https://xyz.supabase.co/storage/v1/object/public/truck-images/fh540.jpg',
          principal: true,
          ordem: 0,
        },
      ],
    },
  ] as unknown as TruckItem[];

  const cardUrls = collectCatalogWarmImageUrls(sampleTrucks, { variant: 'card', photosPerTruck: 1 });
  assert.deepEqual(cardUrls, [
    '/src/assets/images/truck_scania_blue_1794670549072-480w.webp',
    'https://xyz.supabase.co/storage/v1/render/image/public/truck-images/fh540.jpg?width=480&quality=76&resize=contain',
  ]);
});
