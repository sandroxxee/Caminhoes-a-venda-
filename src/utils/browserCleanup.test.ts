import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanupArtStudioOnExit,
  clearBrowserCachesAndMemory,
  collectStorageKeysToRemove,
  formatBytesPtBr,
  isReclaimableCacheKey,
  isStudioTempStorageKey,
  measureStorageFootprint,
  shouldRemoveStorageKeyOnCleanup,
  type StorageInventoryLike,
} from './browserCleanup';
import { aiCreativePackCache, feiraoGridBlobCache } from './creativeRenderCache';

function createInventoryStorage(initial: Record<string, string> = {}): StorageInventoryLike & {
  dump: () => Record<string, string>;
} {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
    clear() {
      map.clear();
    },
    dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

test('formatBytesPtBr formats byte sizes cleanly in pt-BR', () => {
  assert.equal(formatBytesPtBr(null), 'Indisponível');
  assert.equal(formatBytesPtBr(512), '512 B');
  assert.equal(formatBytesPtBr(2048), '2,0 KB');
  assert.equal(formatBytesPtBr(3 * 1024 * 1024), '3,00 MB');
});

test('cache classification preserves user theme, cookies, and favorites in safe mode', () => {
  assert.equal(isReclaimableCacheKey('cv_sb_catalog_cache_v1'), true);
  assert.equal(isReclaimableCacheKey('cv_commercial_inspection_user1_truck1'), true);
  assert.equal(isReclaimableCacheKey('cv_favorites'), false);
  assert.equal(isReclaimableCacheKey('cv_theme_mode'), false);

  assert.equal(shouldRemoveStorageKeyOnCleanup('cv_sb_catalog_cache_v1', 'cache'), true);
  assert.equal(shouldRemoveStorageKeyOnCleanup('cv_favorites', 'cache'), false);
  assert.equal(shouldRemoveStorageKeyOnCleanup('cv_favorites', 'full'), true);
  assert.equal(shouldRemoveStorageKeyOnCleanup('cv_theme_mode', 'full'), false);
  assert.equal(shouldRemoveStorageKeyOnCleanup('cv_cookie_consent', 'full'), false);
});

test('measureStorageFootprint and collectStorageKeysToRemove distinguish cache vs user keys', () => {
  const storage = createInventoryStorage({
    cv_theme_mode: 'dark',
    cv_favorites: '["truck-1"]',
    cv_sb_catalog_cache_v1: '[{"id":"sb-1"}]',
    cv_audit_logs: '[{"id":"a1"}]',
  });

  const footprint = measureStorageFootprint(storage);
  assert.equal(footprint.totalKeys, 4);
  assert.equal(footprint.cacheKeysCount, 2);
  assert.equal(footprint.userKeysCount, 1);
  assert.ok(footprint.totalBytes > footprint.cacheBytes);

  assert.deepEqual(
    collectStorageKeysToRemove(storage, 'cache').sort(),
    ['cv_audit_logs', 'cv_sb_catalog_cache_v1']
  );
  assert.deepEqual(
    collectStorageKeysToRemove(storage, 'full').sort(),
    ['cv_audit_logs', 'cv_favorites', 'cv_sb_catalog_cache_v1']
  );
});

test('clearBrowserCachesAndMemory purges caches, session, CacheStorage, SWs, IndexedDB, and RAM LRU caches', async () => {
  const localStore = createInventoryStorage({
    cv_theme_mode: 'dark',
    cv_cookie_consent: 'true',
    cv_favorites: '["truck-1"]',
    cv_sb_catalog_cache_v1: '[{"id":"sb-1"}]',
    cv_audit_logs: '[{"id":"a1"}]',
    cv_route_click_history_v1: '{"version":1,"totalClicks":5}',
  });
  const sessionStore = createInventoryStorage({
    cv_utm_attribution_v1: '{"source":"meta"}',
  });

  aiCreativePackCache.set('k1', { headline: 'Oferta' });
  feiraoGridBlobCache.set('g1', { blob: new Blob(['png']), width: 100, height: 100 });

  const deletedBuckets: string[] = [];
  const fakeCacheStorage = {
    async keys() {
      return ['cv-images-v3', 'cv-shell-v2'];
    },
    async delete(name: string) {
      deletedBuckets.push(name);
      return true;
    },
  } as unknown as CacheStorage;

  let unregisteredCount = 0;
  const fakeSw = {
    async getRegistrations() {
      return [
        {
          async unregister() {
            unregisteredCount += 1;
            return true;
          },
        },
      ];
    },
  } as unknown as ServiceWorkerContainer;

  const deletedDbs: string[] = [];
  const fakeIdb = {
    databases: async () => [{ name: 'caminhoes_offline_catalog_v1' }, { name: 'custom_temp_db' }],
    deleteDatabase: (name: string) => {
      deletedDbs.push(name);
      const req: any = { onsuccess: null, onerror: null, onblocked: null };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
    open: () => {
      const req: any = { onerror: null };
      queueMicrotask(() => req.onerror?.());
      return req;
    },
  } as unknown as IDBFactory;

  const report = await clearBrowserCachesAndMemory({
    mode: 'cache',
    storage: localStore,
    sessionStorage: sessionStore,
    cacheStorage: fakeCacheStorage,
    serviceWorker: fakeSw,
    idbFactory: fakeIdb,
    doc: null,
  });

  assert.equal(aiCreativePackCache.size, 0);
  assert.equal(feiraoGridBlobCache.size, 0);
  assert.equal(report.clearedInMemoryEntries, 2);
  assert.deepEqual(deletedBuckets, ['cv-images-v3', 'cv-shell-v2']);
  assert.equal(unregisteredCount, 1);
  assert.equal(report.unregisteredServiceWorkers, 1);
  assert.ok(deletedDbs.includes('caminhoes_offline_catalog_v1'));
  assert.ok(deletedDbs.includes('caminhoes_ai_enhance_cache_v1'));
  assert.ok(deletedDbs.includes('custom_temp_db'));
  assert.equal(sessionStore.length, 0);
  assert.equal(report.clearedSessionStorageKeys, 1);

  // Safe mode preserved theme, cookies, and favorites while purging cache keys
  assert.deepEqual(localStore.dump(), {
    cv_theme_mode: 'dark',
    cv_cookie_consent: 'true',
    cv_favorites: '["truck-1"]',
  });
  assert.ok(report.afterLocalBytes < report.beforeLocalBytes);
});

test('cleanupArtStudioOnExit clears temp studio files, RAM LRU caches, and excess CacheStorage entries while preserving user data', async () => {
  assert.equal(isStudioTempStorageKey('cv_draft_arte_1'), true);
  assert.equal(isStudioTempStorageKey('cv_temp_crop'), true);
  assert.equal(isStudioTempStorageKey('cv_studio_temp_canvas'), true);
  assert.equal(isStudioTempStorageKey('cv_video_jobs_v1'), true);
  assert.equal(isStudioTempStorageKey('cv_trucks_v2'), false);
  assert.equal(isStudioTempStorageKey('cv_favorites'), false);
  assert.equal(isStudioTempStorageKey('cv_theme_mode'), false);

  const localStore = createInventoryStorage({
    cv_theme_mode: 'light',
    cv_favorites: '["t1"]',
    cv_trucks_v2: '[{"id":"t1"}]',
    cv_draft_studio_art: '{"temp":1}',
    cv_temp_upload_preview: 'data:...',
    cv_video_jobs_v1: '[]',
  });
  const sessionStore = createInventoryStorage({
    cv_utm_attribution_v1: '{"source":"google"}',
    cv_studio_preview_state: '{"tab":"enhance"}',
    cv_draft_caption: 'rascunho',
  });

  aiCreativePackCache.set('k-studio', { headline: 'Scania' });
  feiraoGridBlobCache.set('g-studio', { blob: new Blob(['png']), width: 100, height: 100 });

  const imageCacheKeys = ['img-1', 'img-2', 'img-3', 'img-4'];
  const pageCacheKeys = ['page-1', 'page-2', 'page-3'];
  const fakeCacheStorage = {
    async keys() {
      return ['cv-images-v3', 'cv-pages-v2'];
    },
    async open(name: string) {
      const target = name === 'cv-images-v3' ? imageCacheKeys : pageCacheKeys;
      return {
        async keys() {
          return [...target];
        },
        async delete(key: string) {
          const idx = target.indexOf(key);
          if (idx >= 0) {
            target.splice(idx, 1);
            return true;
          }
          return false;
        },
      };
    },
  } as unknown as CacheStorage;

  const report = await cleanupArtStudioOnExit({
    storage: localStore,
    sessionStorage: sessionStore,
    cacheStorage: fakeCacheStorage,
    idbFactory: null,
    doc: null,
    maxImageCacheEntries: 2,
    maxPageCacheEntries: 1,
  });

  assert.equal(report.clearedInMemoryEntries, 2);
  assert.equal(aiCreativePackCache.size, 0);
  assert.equal(feiraoGridBlobCache.size, 0);
  assert.deepEqual(
    report.removedTempStorageKeys.sort(),
    ['cv_draft_studio_art', 'cv_temp_upload_preview', 'cv_video_jobs_v1']
  );
  assert.deepEqual(
    report.removedTempSessionKeys.sort(),
    ['cv_draft_caption', 'cv_studio_preview_state']
  );
  assert.deepEqual(localStore.dump(), {
    cv_theme_mode: 'light',
    cv_favorites: '["t1"]',
    cv_trucks_v2: '[{"id":"t1"}]',
  });
  assert.deepEqual(sessionStore.dump(), {
    cv_utm_attribution_v1: '{"source":"google"}',
  });
  assert.equal(report.trimmedCacheStorageEntries, 4);
  assert.deepEqual(imageCacheKeys, ['img-3', 'img-4']);
  assert.deepEqual(pageCacheKeys, ['page-3']);
});
