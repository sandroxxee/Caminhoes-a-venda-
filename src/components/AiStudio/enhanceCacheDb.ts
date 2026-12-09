/**
 * Persistent IndexedDB cache for AI photo pre-processing, chromatic white-balance
 * profiles, Gemini visual diagnosis, and OffscreenCanvas-enhanced renders.
 *
 * Allows instant restoration when the user re-opens or re-edits the same truck photo,
 * with automatic LRU eviction and graceful fallback when IndexedDB is unavailable.
 */

import type { AiPhotoDiagnosis, AiPhotoGrade } from '../../creative/aiImageLabEngine';
import type { ColorBalanceProfile } from './colorBalanceAnalyzer';

export const ENHANCE_CACHE_DB_NAME = 'caminhoes_ai_enhance_cache_v1';
const DB_NAME = ENHANCE_CACHE_DB_NAME;
const DB_VERSION = 1;
const STORE_PREPROCESS = 'preprocess_records';
const STORE_RENDERS = 'render_records';

export const MAX_CACHED_PREPROCESS_RECORDS = 6;
export const MAX_CACHED_RENDER_RECORDS = 8;
export const STUDIO_EXIT_MAX_PREPROCESS_RECORDS = 2;
export const STUDIO_EXIT_MAX_RENDER_RECORDS = 0;
export const STUDIO_EXIT_MAX_PREPROCESS_BYTES = 4 * 1024 * 1024;
export const STUDIO_EXIT_MAX_CACHE_AGE_MS = 24 * 60 * 60 * 1000;

export interface CachedPreprocessRecord {
  imageKey: string;
  width: number;
  height: number;
  previewBlob: Blob;
  colorProfile: ColorBalanceProfile | null;
  lastGrade?: AiPhotoGrade;
  lastPresetId?: string;
  lastPreserveWhiteBalance?: boolean;
  lastDiagnosis?: AiPhotoDiagnosis | null;
  updatedAt: number;
}

export interface CachedRenderRecord {
  renderKey: string;
  imageKey: string;
  width: number;
  height: number;
  enhancedBlob: Blob;
  updatedAt: number;
}

/**
 * Deterministic 64-bit-ish hex hash for short strings (URLs, fallback keys).
 */
export function computeStringFingerprint(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`;
}

/**
 * Computes a deterministic content fingerprint for an image Blob using SHA-256
 * (falls back to sampled byte fingerprint if crypto.subtle is unavailable).
 */
export async function computeBlobFingerprint(blob: Blob): Promise<string> {
  try {
    const buffer = await blob.arrayBuffer();
    if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      const bytes = new Uint8Array(digest);
      let hex = '';
      for (let i = 0; i < 16; i++) {
        hex += bytes[i].toString(16).padStart(2, '0');
      }
      return `sha:${blob.size}:${hex}`;
    }

    // Deterministic sampled byte hash fallback (zero DOM)
    const view = new Uint8Array(buffer);
    const step = Math.max(1, Math.floor(view.length / 4096));
    let h = 2166136261;
    for (let i = 0; i < view.length; i += step) {
      h ^= view[i];
      h = Math.imul(h, 16777619);
    }
    return `fnv:${blob.size}:${(h >>> 0).toString(16).padStart(8, '0')}`;
  } catch {
    return `meta:${blob.size}:${blob.type}`;
  }
}

/**
 * Canonical deterministic key for a rendered enhancement output so identical
 * image + tonal grade + white-balance lock hit the cache immediately.
 */
export function buildEnhanceRenderKey(
  imageKey: string,
  grade: AiPhotoGrade,
  preserveWhiteBalance: boolean
): string {
  const n = (v: number) => Number(v || 0).toFixed(3);
  const skyHex = (grade.skyTintHex || '#0b1220').toLowerCase().trim();
  return [
    imageKey,
    `e=${n(grade.exposure)}`,
    `c=${n(grade.contrast)}`,
    `s=${n(grade.saturation)}`,
    `w=${n(grade.warmth)}`,
    `cl=${n(grade.clarity)}`,
    `v=${n(grade.vignette)}`,
    `sh=${skyHex}`,
    `ss=${n(grade.skyTintStrength)}`,
    `wb=${preserveWhiteBalance ? 1 : 0}`,
  ].join('|');
}

/**
 * Pure helper selecting the oldest keys to evict when a store exceeds `maxEntries`.
 * Exported for deterministic unit testing.
 */
export function selectKeysToEvict(
  entries: ReadonlyArray<{ key: string; updatedAt: number }>,
  maxEntries: number
): string[] {
  const safeMax = Math.max(1, Math.floor(maxEntries));
  if (entries.length <= safeMax) return [];
  const sorted = [...entries].sort((a, b) => a.updatedAt - b.updatedAt);
  const excess = entries.length - safeMax;
  return sorted.slice(0, excess).map((e) => e.key);
}

export interface CacheEvictionCandidate {
  key: string;
  updatedAt: number;
  byteSize?: number;
}

export interface ExcessEvictionOptions {
  maxEntries: number;
  maxTotalBytes?: number;
  maxAgeMs?: number;
  nowMs?: number;
}

/**
 * Selects excess or stale cache keys to evict (preserving newest entries within
 * count, total byte budget, and max age). Supports `maxEntries = 0` to purge all.
 */
export function selectExcessRecordsToEvict(
  entries: ReadonlyArray<CacheEvictionCandidate>,
  options: ExcessEvictionOptions
): string[] {
  if (entries.length === 0) return [];
  const maxEntries = Math.max(0, Math.floor(options.maxEntries));
  if (maxEntries === 0) {
    return entries.map((e) => e.key).filter(Boolean);
  }

  const nowMs = options.nowMs ?? Date.now();
  const maxAgeMs =
    typeof options.maxAgeMs === 'number' && Number.isFinite(options.maxAgeMs)
      ? Math.max(0, options.maxAgeMs)
      : null;
  const maxTotalBytes =
    typeof options.maxTotalBytes === 'number' && Number.isFinite(options.maxTotalBytes)
      ? Math.max(0, options.maxTotalBytes)
      : null;

  const sortedNewestFirst = [...entries].sort((a, b) => b.updatedAt - a.updatedAt);
  const evictKeys: string[] = [];
  let keptCount = 0;
  let keptBytes = 0;

  for (const entry of sortedNewestFirst) {
    if (!entry.key) continue;
    const ageMs = nowMs - entry.updatedAt;
    const isExpired = maxAgeMs !== null && ageMs > maxAgeMs;
    const entryBytes = Math.max(0, Number(entry.byteSize ?? 0));
    const exceedsCount = keptCount >= maxEntries;
    const exceedsBytes = maxTotalBytes !== null && keptBytes + entryBytes > maxTotalBytes;

    if (isExpired || exceedsCount || exceedsBytes) {
      evictKeys.push(entry.key);
    } else {
      keptCount += 1;
      keptBytes += entryBytes;
    }
  }

  return evictKeys;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PREPROCESS)) {
          const preStore = db.createObjectStore(STORE_PREPROCESS, {
            keyPath: 'imageKey',
          });
          preStore.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_RENDERS)) {
          const renderStore = db.createObjectStore(STORE_RENDERS, {
            keyPath: 'renderKey',
          });
          renderStore.createIndex('updatedAt', 'updatedAt', { unique: false });
          renderStore.createIndex('imageKey', 'imageKey', { unique: false });
        }
      };

      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };

      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };

      req.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function pruneStoreLru(
  db: IDBDatabase,
  storeName: string,
  keyField: 'imageKey' | 'renderKey',
  maxEntries: number
): Promise<void> {
  try {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const all = await requestToPromise<Array<Record<string, unknown>>>(store.getAll());
    if (all.length <= maxEntries) return;

    const summary = all.map((rec) => ({
      key: String(rec[keyField] ?? ''),
      updatedAt: Number(rec.updatedAt ?? 0),
    }));
    const keysToDelete = selectKeysToEvict(summary, maxEntries);
    for (const key of keysToDelete) {
      if (key) store.delete(key);
    }
  } catch {
    // Non-fatal cache housekeeping failure
  }
}

export async function getCachedPreprocessRecord(
  imageKey: string
): Promise<CachedPreprocessRecord | null> {
  const db = await openCacheDb();
  if (!db) return null;
  try {
    const tx = db.transaction(STORE_PREPROCESS, 'readonly');
    const rec = await requestToPromise<CachedPreprocessRecord | undefined>(
      tx.objectStore(STORE_PREPROCESS).get(imageKey)
    );
    return rec ?? null;
  } catch {
    return null;
  }
}

export async function saveCachedPreprocessRecord(
  record: CachedPreprocessRecord
): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_PREPROCESS, 'readwrite');
    await requestToPromise(
      tx.objectStore(STORE_PREPROCESS).put({
        ...record,
        updatedAt: Date.now(),
      })
    );
    void pruneStoreLru(db, STORE_PREPROCESS, 'imageKey', MAX_CACHED_PREPROCESS_RECORDS);
  } catch {
    // Silently ignore quota or private-mode IndexedDB errors
  }
}

export async function updateCachedPhotoSessionState(
  imageKey: string,
  patch: Pick<
    CachedPreprocessRecord,
    'lastGrade' | 'lastPresetId' | 'lastPreserveWhiteBalance' | 'lastDiagnosis'
  >
): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_PREPROCESS, 'readwrite');
    const store = tx.objectStore(STORE_PREPROCESS);
    const existing = await requestToPromise<CachedPreprocessRecord | undefined>(
      store.get(imageKey)
    );
    if (!existing) return;
    await requestToPromise(
      store.put({
        ...existing,
        ...patch,
        updatedAt: Date.now(),
      })
    );
  } catch {
    // Non-fatal
  }
}

export async function getCachedRenderRecord(
  renderKey: string
): Promise<CachedRenderRecord | null> {
  const db = await openCacheDb();
  if (!db) return null;
  try {
    const tx = db.transaction(STORE_RENDERS, 'readonly');
    const rec = await requestToPromise<CachedRenderRecord | undefined>(
      tx.objectStore(STORE_RENDERS).get(renderKey)
    );
    return rec ?? null;
  } catch {
    return null;
  }
}

export async function saveCachedRenderRecord(
  record: CachedRenderRecord
): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_RENDERS, 'readwrite');
    await requestToPromise(
      tx.objectStore(STORE_RENDERS).put({
        ...record,
        updatedAt: Date.now(),
      })
    );
    void pruneStoreLru(db, STORE_RENDERS, 'renderKey', MAX_CACHED_RENDER_RECORDS);
  } catch {
    // Silently ignore quota or private-mode IndexedDB errors
  }
}

function openCacheDbWithFactory(
  factoryOverride?: IDBFactory | null
): Promise<IDBDatabase | null> {
  if (factoryOverride === undefined) return openCacheDb();
  if (!factoryOverride || typeof factoryOverride.open !== 'function') {
    return Promise.resolve(null);
  }
  return new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = factoryOverride.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PREPROCESS)) {
          const preStore = db.createObjectStore(STORE_PREPROCESS, {
            keyPath: 'imageKey',
          });
          preStore.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_RENDERS)) {
          const renderStore = db.createObjectStore(STORE_RENDERS, {
            keyPath: 'renderKey',
          });
          renderStore.createIndex('updatedAt', 'updatedAt', { unique: false });
          renderStore.createIndex('imageKey', 'imageKey', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export interface PruneEnhanceCacheOptions {
  maxPreprocess?: number;
  maxRenders?: number;
  maxPreprocessBytes?: number;
  maxAgeMs?: number;
  nowMs?: number;
  idbFactory?: IDBFactory | null;
}

export interface PruneEnhanceCacheResult {
  removedPreprocess: number;
  removedRenders: number;
  reclaimedBytes: number;
}

/**
 * Purges temporary render outputs and prunes excess/expired preprocess blobs
 * when leaving the Art Studio so IndexedDB disk footprint stays lean.
 */
export async function pruneExcessEnhanceCache(
  options: PruneEnhanceCacheOptions = {}
): Promise<PruneEnhanceCacheResult> {
  const maxPreprocess = options.maxPreprocess ?? STUDIO_EXIT_MAX_PREPROCESS_RECORDS;
  const maxRenders = options.maxRenders ?? STUDIO_EXIT_MAX_RENDER_RECORDS;
  const maxPreprocessBytes =
    options.maxPreprocessBytes ?? STUDIO_EXIT_MAX_PREPROCESS_BYTES;
  const maxAgeMs = options.maxAgeMs ?? STUDIO_EXIT_MAX_CACHE_AGE_MS;
  const nowMs = options.nowMs ?? Date.now();

  const db = await openCacheDbWithFactory(options.idbFactory);
  if (!db) {
    return { removedPreprocess: 0, removedRenders: 0, reclaimedBytes: 0 };
  }

  let removedPreprocess = 0;
  let removedRenders = 0;
  let reclaimedBytes = 0;

  try {
    const storeNames: string[] = [];
    if (db.objectStoreNames.contains(STORE_PREPROCESS)) storeNames.push(STORE_PREPROCESS);
    if (db.objectStoreNames.contains(STORE_RENDERS)) storeNames.push(STORE_RENDERS);
    if (storeNames.length === 0) {
      return { removedPreprocess: 0, removedRenders: 0, reclaimedBytes: 0 };
    }

    await new Promise<void>((resolve) => {
      const tx = db.transaction(storeNames, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();

      if (storeNames.includes(STORE_PREPROCESS)) {
        const preStore = tx.objectStore(STORE_PREPROCESS);
        const preReq = preStore.getAll();
        preReq.onsuccess = () => {
          const all = Array.isArray(preReq.result)
            ? (preReq.result as CachedPreprocessRecord[])
            : [];
          const candidates: CacheEvictionCandidate[] = all.map((rec) => ({
            key: String(rec.imageKey ?? ''),
            updatedAt: Number(rec.updatedAt ?? 0),
            byteSize: Number(rec.previewBlob?.size ?? 0),
          }));
          const toDelete = new Set(
            selectExcessRecordsToEvict(candidates, {
              maxEntries: maxPreprocess,
              maxTotalBytes: maxPreprocessBytes,
              maxAgeMs,
              nowMs,
            })
          );
          for (const rec of all) {
            if (toDelete.has(rec.imageKey)) {
              preStore.delete(rec.imageKey);
              removedPreprocess += 1;
              reclaimedBytes += Number(rec.previewBlob?.size ?? 0);
            }
          }
        };
      }

      if (storeNames.includes(STORE_RENDERS)) {
        const renderStore = tx.objectStore(STORE_RENDERS);
        const renderReq = renderStore.getAll();
        renderReq.onsuccess = () => {
          const all = Array.isArray(renderReq.result)
            ? (renderReq.result as CachedRenderRecord[])
            : [];
          const candidates: CacheEvictionCandidate[] = all.map((rec) => ({
            key: String(rec.renderKey ?? ''),
            updatedAt: Number(rec.updatedAt ?? 0),
            byteSize: Number(rec.enhancedBlob?.size ?? 0),
          }));
          const toDelete = new Set(
            selectExcessRecordsToEvict(candidates, {
              maxEntries: maxRenders,
              maxAgeMs,
              nowMs,
            })
          );
          for (const rec of all) {
            if (toDelete.has(rec.renderKey)) {
              renderStore.delete(rec.renderKey);
              removedRenders += 1;
              reclaimedBytes += Number(rec.enhancedBlob?.size ?? 0);
            }
          }
        };
      }
    });
  } catch {
    // Non-fatal studio housekeeping failure
  } finally {
    try {
      db.close();
    } catch {
      // Ignore close errors
    }
    if (options.idbFactory === undefined) {
      dbPromise = null;
    }
  }

  return { removedPreprocess, removedRenders, reclaimedBytes };
}

export async function clearEnhanceCache(): Promise<void> {
  const db = await openCacheDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction([STORE_PREPROCESS, STORE_RENDERS], 'readwrite');
        tx.objectStore(STORE_PREPROCESS).clear();
        tx.objectStore(STORE_RENDERS).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
    } catch {
      // Non-fatal
    } finally {
      try {
        db.close();
      } catch {
        // Ignore close errors
      }
      dbPromise = null;
    }
  }

  if (typeof indexedDB !== 'undefined' && typeof indexedDB.deleteDatabase === 'function') {
    await new Promise<void>((resolve) => {
      try {
        const req = indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}
