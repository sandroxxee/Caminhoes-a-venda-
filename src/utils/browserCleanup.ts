import { clearCreativeRenderCaches } from './creativeRenderCache';
import {
  clearRoutePrefetchCaches,
  ROUTE_CLICK_HISTORY_STORAGE_KEY,
} from './routePrefetch';
import { resetImageWarmupHistoryForTests } from './imageCacheWarmup';
import {
  clearOfflineCatalog,
  OFFLINE_CATALOG_DB_NAME,
} from './offlineCatalogDb';
import {
  clearEnhanceCache,
  ENHANCE_CACHE_DB_NAME,
  pruneExcessEnhanceCache,
} from '../components/AiStudio/enhanceCacheDb';
import { IMAGES_CACHE, PAGES_CACHE } from './swCacheStrategy';
import type { StorageLike } from './memoryOptimization';

export type CleanupMode = 'cache' | 'full';

export const USER_PREFERENCE_STORAGE_KEYS = new Set<string>([
  'cv_theme_mode',
  'cv_cookie_consent',
]);

export const USER_SAVED_DATA_KEYS = new Set<string>([
  'cv_favorites',
  'cv_saved_searches',
  'cv_price_watches_v1',
  'cv_trucks_v2',
  'cv_users_v1',
  'cv_messages',
  'cv_site_settings',
  'cv_sales_contracts_v1',
  'cv_intermediation_authorizations_v1',
]);

export const RECLAIMABLE_CACHE_STORAGE_KEYS = [
  'cv_sb_catalog_cache_v1',
  'cv_supabase_catalog_prefs_v1',
  'cv_audit_logs',
  ROUTE_CLICK_HISTORY_STORAGE_KEY,
  'cv_video_jobs_v1',
  'cv_price_alerts_v1',
  'cv_campaigns_v1',
  'cv_valuation_letters_v1',
  'cv_vip_user_ids_v1',
  'cv_global_banner_v1',
  'cv_adsense_config_v1',
  'cv_admin_hide_technical_v1',
] as const;

export const STUDIO_TEMP_STORAGE_KEYS = ['cv_video_jobs_v1'] as const;

export const STUDIO_TEMP_KEY_PREFIXES = [
  'cv_draft_',
  'cv_temp_',
  'cv_studio_temp_',
] as const;

export const RECLAIMABLE_CACHE_KEY_PREFIXES = [
  'cv_commercial_inspection_',
  'cv_draft_',
  'cv_temp_',
  'cv_studio_temp_',
] as const;

export const APP_INDEXED_DB_NAMES = [
  OFFLINE_CATALOG_DB_NAME,
  ENHANCE_CACHE_DB_NAME,
] as const;

export const STUDIO_EXIT_MAX_IMAGE_CACHE_ENTRIES = 120;
export const STUDIO_EXIT_MAX_PAGE_CACHE_ENTRIES = 20;

export interface StorageInventoryLike extends StorageLike {
  length: number;
  key(index: number): string | null;
  clear?: () => void;
}

export interface StorageFootprintSummary {
  totalKeys: number;
  totalBytes: number;
  cacheKeysCount: number;
  cacheBytes: number;
  userKeysCount: number;
  userBytes: number;
}

export interface BrowserOriginEstimate {
  usageBytes: number | null;
  quotaBytes: number | null;
  jsHeapUsedBytes: number | null;
}

export interface BrowserCleanupReport {
  mode: CleanupMode;
  removedLocalStorageKeys: string[];
  clearedSessionStorageKeys: number;
  clearedCacheStorageBuckets: string[];
  unregisteredServiceWorkers: number;
  deletedIndexedDbNames: string[];
  clearedInMemoryEntries: number;
  removedPrefetchDomNodes: number;
  beforeEstimate: BrowserOriginEstimate;
  afterEstimate: BrowserOriginEstimate;
  beforeLocalBytes: number;
  afterLocalBytes: number;
}

export function formatBytesPtBr(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return 'Indisponível';
  }
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2).replace('.', ',')} GB`;
}

export function isStudioTempStorageKey(key: string): boolean {
  if (USER_PREFERENCE_STORAGE_KEYS.has(key) || USER_SAVED_DATA_KEYS.has(key)) {
    return false;
  }
  if ((STUDIO_TEMP_STORAGE_KEYS as readonly string[]).includes(key)) {
    return true;
  }
  return STUDIO_TEMP_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
}

export function isReclaimableCacheKey(key: string): boolean {
  if ((RECLAIMABLE_CACHE_STORAGE_KEYS as readonly string[]).includes(key)) {
    return true;
  }
  return RECLAIMABLE_CACHE_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
}

export function shouldRemoveStorageKeyOnCleanup(key: string, mode: CleanupMode): boolean {
  if (USER_PREFERENCE_STORAGE_KEYS.has(key)) return false;
  if (mode === 'full') {
    return key.startsWith('cv_') || isReclaimableCacheKey(key);
  }
  return isReclaimableCacheKey(key);
}

export function measureStorageFootprint(
  storage: StorageInventoryLike | null | undefined
): StorageFootprintSummary {
  if (!storage || typeof storage.length !== 'number' || typeof storage.key !== 'function') {
    return {
      totalKeys: 0,
      totalBytes: 0,
      cacheKeysCount: 0,
      cacheBytes: 0,
      userKeysCount: 0,
      userBytes: 0,
    };
  }

  let totalKeys = 0;
  let totalBytes = 0;
  let cacheKeysCount = 0;
  let cacheBytes = 0;
  let userKeysCount = 0;
  let userBytes = 0;

  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key) continue;
    const val = storage.getItem(key) ?? '';
    const entryBytes = (key.length + val.length) * 2;
    totalKeys += 1;
    totalBytes += entryBytes;

    if (isReclaimableCacheKey(key)) {
      cacheKeysCount += 1;
      cacheBytes += entryBytes;
    } else if (!USER_PREFERENCE_STORAGE_KEYS.has(key)) {
      userKeysCount += 1;
      userBytes += entryBytes;
    }
  }

  return {
    totalKeys,
    totalBytes,
    cacheKeysCount,
    cacheBytes,
    userKeysCount,
    userBytes,
  };
}

export function collectStorageKeysToRemove(
  storage: StorageInventoryLike | null | undefined,
  mode: CleanupMode
): string[] {
  if (!storage || typeof storage.length !== 'number' || typeof storage.key !== 'function') {
    return [];
  }
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key && shouldRemoveStorageKeyOnCleanup(key, mode)) {
      keys.push(key);
    }
  }
  return keys;
}

export async function readBrowserOriginEstimate(): Promise<BrowserOriginEstimate> {
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  let jsHeapUsedBytes: number | null = null;

  if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
    try {
      const est = await navigator.storage.estimate();
      usageBytes = typeof est.usage === 'number' && Number.isFinite(est.usage) ? est.usage : null;
      quotaBytes = typeof est.quota === 'number' && Number.isFinite(est.quota) ? est.quota : null;
    } catch {
      // Ignore browser quota API failures
    }
  }

  if (typeof performance !== 'undefined') {
    const mem = (performance as Performance & { memory?: { usedJSHeapSize?: number } }).memory;
    if (mem && typeof mem.usedJSHeapSize === 'number' && Number.isFinite(mem.usedJSHeapSize)) {
      jsHeapUsedBytes = mem.usedJSHeapSize;
    }
  }

  return { usageBytes, quotaBytes, jsHeapUsedBytes };
}

function deleteIndexedDbByName(factory: IDBFactory, name: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const req = factory.deleteDatabase(name);
      const timer = setTimeout(() => resolve(true), 1200);
      req.onsuccess = () => {
        clearTimeout(timer);
        resolve(true);
      };
      req.onerror = () => {
        clearTimeout(timer);
        resolve(false);
      };
      req.onblocked = () => {
        clearTimeout(timer);
        resolve(false);
      };
    } catch {
      resolve(false);
    }
  });
}

export function releaseTransientDomAndCanvasMemory(doc?: Document | null): number {
  const targetDoc = doc !== undefined ? doc : typeof document !== 'undefined' ? document : null;
  if (!targetDoc) return 0;

  let removedCount = 0;
  try {
    const prefetchLinks = targetDoc.head?.querySelectorAll?.('link[rel="prefetch"]');
    if (prefetchLinks) {
      prefetchLinks.forEach((node) => {
        node.parentNode?.removeChild(node);
        removedCount += 1;
      });
    }
  } catch {
    // ignore DOM query errors
  }

  return removedCount;
}

export async function clearBrowserCachesAndMemory(options?: {
  mode?: CleanupMode;
  storage?: StorageInventoryLike | null;
  sessionStorage?: StorageInventoryLike | null;
  cacheStorage?: CacheStorage | null;
  serviceWorker?: ServiceWorkerContainer | null;
  idbFactory?: IDBFactory | null;
  doc?: Document | null;
}): Promise<BrowserCleanupReport> {
  const mode: CleanupMode = options?.mode ?? 'cache';
  const localStore =
    options?.storage !== undefined
      ? options.storage
      : typeof window !== 'undefined'
        ? (window.localStorage as unknown as StorageInventoryLike)
        : null;
  const sessionStore =
    options?.sessionStorage !== undefined
      ? options.sessionStorage
      : typeof window !== 'undefined'
        ? (window.sessionStorage as unknown as StorageInventoryLike)
        : null;
  const cacheApi =
    options?.cacheStorage !== undefined
      ? options.cacheStorage
      : typeof caches !== 'undefined'
        ? caches
        : null;
  const swContainer =
    options?.serviceWorker !== undefined
      ? options.serviceWorker
      : typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? navigator.serviceWorker
        : null;
  const idbFactory =
    options?.idbFactory !== undefined
      ? options.idbFactory
      : typeof indexedDB !== 'undefined'
        ? indexedDB
        : null;

  const beforeEstimate = await readBrowserOriginEstimate();
  const beforeLocalBytes = measureStorageFootprint(localStore).totalBytes;

  // 1. Release in-memory Blob/LRU caches, warmup URLs, and DOM prefetch nodes
  const inMemoryCount = clearCreativeRenderCaches();
  resetImageWarmupHistoryForTests();
  const removedPrefetchDomNodes =
    clearRoutePrefetchCaches(options?.doc) + releaseTransientDomAndCanvasMemory(options?.doc);

  // 2. Clear CacheStorage buckets
  const clearedCacheStorageBuckets: string[] = [];
  if (cacheApi && typeof cacheApi.keys === 'function') {
    try {
      const names = await cacheApi.keys();
      for (const name of names) {
        const deleted = await cacheApi.delete(name).catch(() => false);
        if (deleted) clearedCacheStorageBuckets.push(name);
      }
    } catch {
      // ignore CacheStorage errors
    }
  }

  // 3. Unregister all Service Workers on this origin so stale cache handlers stop intercepting
  let unregisteredServiceWorkers = 0;
  if (swContainer && typeof swContainer.getRegistrations === 'function') {
    try {
      const regs = await swContainer.getRegistrations();
      for (const reg of regs) {
        const removed = await reg.unregister().catch(() => false);
        if (removed) unregisteredServiceWorkers += 1;
      }
    } catch {
      // ignore ServiceWorker errors
    }
  }

  // 4. Clear & delete IndexedDB databases to reclaim SSD storage
  const deletedIndexedDbNames: string[] = [];
  await clearOfflineCatalog({ idbFactory }).catch(() => false);
  await clearEnhanceCache().catch(() => undefined);

  if (idbFactory) {
    const dbNames = new Set<string>(APP_INDEXED_DB_NAMES);
    const idbWithDatabases = idbFactory as IDBFactory & {
      databases?: () => Promise<Array<{ name?: string }>>;
    };
    if (typeof idbWithDatabases.databases === 'function') {
      try {
        const existing = await idbWithDatabases.databases();
        for (const info of existing) {
          if (info?.name) dbNames.add(info.name);
        }
      } catch {
        // Ignore browsers without indexedDB.databases()
      }
    }

    for (const dbName of dbNames) {
      const deleted = await deleteIndexedDbByName(idbFactory, dbName);
      if (deleted) {
        deletedIndexedDbNames.push(dbName);
      }
    }
  }

  // 5. Remove reclaimable localStorage keys and sessionStorage transient state
  const keysToRemove = collectStorageKeysToRemove(localStore, mode);
  const removedLocalStorageKeys: string[] = [];
  if (localStore) {
    for (const key of keysToRemove) {
      try {
        localStore.removeItem(key);
        removedLocalStorageKeys.push(key);
      } catch {
        // ignore storage errors
      }
    }
  }

  let clearedSessionStorageKeys = 0;
  if (sessionStore) {
    try {
      clearedSessionStorageKeys = typeof sessionStore.length === 'number' ? sessionStore.length : 0;
      if (typeof sessionStore.clear === 'function') {
        sessionStore.clear();
      } else if (typeof sessionStore.key === 'function') {
        const sKeys: string[] = [];
        for (let i = 0; i < sessionStore.length; i++) {
          const k = sessionStore.key(i);
          if (k) sKeys.push(k);
        }
        sKeys.forEach((k) => sessionStore.removeItem(k));
      }
    } catch {
      clearedSessionStorageKeys = 0;
    }
  }

  const afterEstimate = await readBrowserOriginEstimate();
  const afterLocalBytes = measureStorageFootprint(localStore).totalBytes;

  return {
    mode,
    removedLocalStorageKeys,
    clearedSessionStorageKeys,
    clearedCacheStorageBuckets,
    unregisteredServiceWorkers,
    deletedIndexedDbNames,
    clearedInMemoryEntries: inMemoryCount,
    removedPrefetchDomNodes,
    beforeEstimate,
    afterEstimate,
    beforeLocalBytes,
    afterLocalBytes,
  };
}

export interface StudioExitCleanupReport {
  clearedInMemoryEntries: number;
  removedTempStorageKeys: string[];
  removedTempSessionKeys: string[];
  removedEnhancePreprocessRecords: number;
  removedEnhanceRenderRecords: number;
  reclaimedEnhanceBytes: number;
  trimmedCacheStorageEntries: number;
  removedPrefetchDomNodes: number;
}

export interface StudioExitCleanupOptions {
  storage?: StorageInventoryLike | null;
  sessionStorage?: StorageInventoryLike | null;
  cacheStorage?: CacheStorage | null;
  idbFactory?: IDBFactory | null;
  doc?: Document | null;
  maxPreprocessRecords?: number;
  maxRenderRecords?: number;
  maxPreprocessBytes?: number;
  maxEnhanceAgeMs?: number;
  maxImageCacheEntries?: number;
  maxPageCacheEntries?: number;
  purgeCacheBuckets?: readonly string[];
  nowMs?: number;
}

async function trimCacheBucketExcess(
  cacheApi: CacheStorage | null | undefined,
  bucketName: string,
  maxEntries: number
): Promise<number> {
  if (
    !cacheApi ||
    typeof cacheApi.open !== 'function' ||
    typeof cacheApi.keys !== 'function' ||
    maxEntries < 0
  ) {
    return 0;
  }

  let deletedCount = 0;
  try {
    const existingBuckets = await cacheApi.keys();
    if (!existingBuckets.includes(bucketName)) return 0;
    const cache = await cacheApi.open(bucketName);
    const keys = await cache.keys();
    if (keys.length <= maxEntries) return 0;
    const excess = keys.length - maxEntries;
    for (let i = 0; i < excess; i++) {
      const deleted = await cache.delete(keys[i]).catch(() => false);
      if (deleted) deletedCount += 1;
    }
  } catch {
    // Non-fatal CacheStorage trim failure
  }
  return deletedCount;
}

/**
 * Automatic non-destructive housekeeping executed when exiting the Art Studio:
 * - Clears in-memory AI/Feirão Blob & text LRU caches
 * - Releases transient `<link rel="prefetch">` DOM nodes
 * - Removes temporary studio draft/temp keys from localStorage & sessionStorage
 *   while preserving user account data, favorites, listings, and theme preferences
 * - Purges temporary render blobs and trims excess IndexedDB enhance cache records
 * - Trims excess CacheStorage image/page entries oldest-first
 */
export async function cleanupArtStudioOnExit(
  options: StudioExitCleanupOptions = {}
): Promise<StudioExitCleanupReport> {
  const localStore =
    options.storage !== undefined
      ? options.storage
      : typeof window !== 'undefined'
        ? (window.localStorage as unknown as StorageInventoryLike)
        : null;
  const sessionStore =
    options.sessionStorage !== undefined
      ? options.sessionStorage
      : typeof window !== 'undefined'
        ? (window.sessionStorage as unknown as StorageInventoryLike)
        : null;
  const cacheApi =
    options.cacheStorage !== undefined
      ? options.cacheStorage
      : typeof caches !== 'undefined'
        ? caches
        : null;

  // 1. Release in-memory studio caches and transient prefetch nodes
  const clearedInMemoryEntries = clearCreativeRenderCaches();
  const removedPrefetchDomNodes = releaseTransientDomAndCanvasMemory(options.doc);

  // 2. Remove temporary studio keys from localStorage (never touching user data/prefs)
  const removedTempStorageKeys: string[] = [];
  if (localStore && typeof localStore.length === 'number' && typeof localStore.key === 'function') {
    const keysToDelete: string[] = [];
    for (let i = 0; i < localStore.length; i++) {
      const key = localStore.key(i);
      if (key && isStudioTempStorageKey(key)) {
        keysToDelete.push(key);
      }
    }
    for (const key of keysToDelete) {
      try {
        localStore.removeItem(key);
        removedTempStorageKeys.push(key);
      } catch {
        // ignore storage errors
      }
    }
  }

  // 3. Remove temporary studio keys from sessionStorage
  const removedTempSessionKeys: string[] = [];
  if (
    sessionStore &&
    typeof sessionStore.length === 'number' &&
    typeof sessionStore.key === 'function'
  ) {
    const sessionKeysToDelete: string[] = [];
    for (let i = 0; i < sessionStore.length; i++) {
      const key = sessionStore.key(i);
      if (key && (isStudioTempStorageKey(key) || key.startsWith('cv_studio_'))) {
        sessionKeysToDelete.push(key);
      }
    }
    for (const key of sessionKeysToDelete) {
      try {
        sessionStore.removeItem(key);
        removedTempSessionKeys.push(key);
      } catch {
        // ignore storage errors
      }
    }
  }

  // 4. Prune excess/temporary records in IndexedDB AI Enhance cache
  const enhancePrune = await pruneExcessEnhanceCache({
    maxPreprocess: options.maxPreprocessRecords,
    maxRenders: options.maxRenderRecords,
    maxPreprocessBytes: options.maxPreprocessBytes,
    maxAgeMs: options.maxEnhanceAgeMs,
    nowMs: options.nowMs,
    idbFactory: options.idbFactory,
  }).catch(() => ({ removedPreprocess: 0, removedRenders: 0, reclaimedBytes: 0 }));

  // 5. Purge explicit CacheStorage buckets when requested (e.g. dev mode startup) or trim excess oldest-first
  let trimmedCacheStorageEntries = 0;
  if (
    options.purgeCacheBuckets &&
    options.purgeCacheBuckets.length > 0 &&
    cacheApi &&
    typeof cacheApi.keys === 'function' &&
    typeof cacheApi.delete === 'function'
  ) {
    try {
      const existing = await cacheApi.keys();
      const targets = new Set(options.purgeCacheBuckets);
      for (const bucketName of existing) {
        if (targets.has(bucketName)) {
          const deleted = await cacheApi.delete(bucketName).catch(() => false);
          if (deleted) trimmedCacheStorageEntries += 1;
        }
      }
    } catch {
      // Ignore CacheStorage bucket deletion errors
    }
  } else {
    const trimmedImages = await trimCacheBucketExcess(
      cacheApi,
      IMAGES_CACHE,
      options.maxImageCacheEntries ?? STUDIO_EXIT_MAX_IMAGE_CACHE_ENTRIES
    );
    const trimmedPages = await trimCacheBucketExcess(
      cacheApi,
      PAGES_CACHE,
      options.maxPageCacheEntries ?? STUDIO_EXIT_MAX_PAGE_CACHE_ENTRIES
    );
    trimmedCacheStorageEntries = trimmedImages + trimmedPages;
  }

  return {
    clearedInMemoryEntries,
    removedTempStorageKeys,
    removedTempSessionKeys,
    removedEnhancePreprocessRecords: enhancePrune.removedPreprocess,
    removedEnhanceRenderRecords: enhancePrune.removedRenders,
    reclaimedEnhanceBytes: enhancePrune.reclaimedBytes,
    trimmedCacheStorageEntries,
    removedPrefetchDomNodes,
  };
}
