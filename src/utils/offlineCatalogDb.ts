import type { TruckItem } from '../types';

export const OFFLINE_CATALOG_DB_NAME = 'caminhoes_offline_catalog_v1';
export const OFFLINE_CATALOG_DB_VERSION = 1;
export const OFFLINE_LISTINGS_STORE = 'listings';
export const OFFLINE_META_STORE = 'meta';
export const OFFLINE_META_SNAPSHOT_KEY = 'catalog_snapshot';
export const MAX_OFFLINE_LISTINGS = 40;
const MAX_OFFLINE_IMAGES_PER_LISTING = 2;
const MAX_OFFLINE_INLINE_DATA_URL_LENGTH = 8_000;

export interface OfflineCatalogMeta {
  key: string;
  savedAt: string;
  source: 'supabase' | 'local';
  listingsTable: string | null;
  imagesTable: string | null;
  host?: string;
  totalCount: number;
  itemCount: number;
}

export interface OfflineCatalogSnapshot {
  listings: TruckItem[];
  meta: OfflineCatalogMeta | null;
}

interface StoredOfflineTruckRecord extends TruckItem {
  __offlineOrder: number;
  __cachedAt: string;
}

export interface SaveOfflineCatalogOptions {
  source?: 'supabase' | 'local';
  listingsTable?: string | null;
  imagesTable?: string | null;
  host?: string;
  totalCount?: number;
  maxItems?: number;
  savedAt?: string;
  idbFactory?: IDBFactory | null;
}

export interface LoadOfflineCatalogOptions {
  idbFactory?: IDBFactory | null;
}

function resolveIdbFactory(override?: IDBFactory | null): IDBFactory | null {
  if (override !== undefined) return override;
  if (typeof indexedDB !== 'undefined') return indexedDB;
  if (typeof globalThis !== 'undefined' && 'indexedDB' in globalThis) {
    return (globalThis as unknown as { indexedDB?: IDBFactory }).indexedDB ?? null;
  }
  return null;
}

export function isIndexedDbAvailable(override?: IDBFactory | null): boolean {
  const factory = resolveIdbFactory(override);
  return Boolean(factory && typeof factory.open === 'function');
}

function openOfflineCatalogDb(factoryOverride?: IDBFactory | null): Promise<IDBDatabase> {
  const factory = resolveIdbFactory(factoryOverride);
  if (!factory || typeof factory.open !== 'function') {
    return Promise.reject(new Error('IndexedDB indisponível neste ambiente.'));
  }

  return new Promise<IDBDatabase>((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(OFFLINE_CATALOG_DB_NAME, OFFLINE_CATALOG_DB_VERSION);
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(OFFLINE_LISTINGS_STORE)) {
        const store = db.createObjectStore(OFFLINE_LISTINGS_STORE, { keyPath: 'id' });
        if (typeof store.createIndex === 'function') {
          store.createIndex('categoria', 'categoria', { unique: false });
          store.createIndex('estado', 'estado', { unique: false });
          store.createIndex('__offlineOrder', '__offlineOrder', { unique: false });
        }
      }
      if (!db.objectStoreNames.contains(OFFLINE_META_STORE)) {
        db.createObjectStore(OFFLINE_META_STORE, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Falha ao abrir IndexedDB do catálogo.'));
  });
}

function stripInternalFields(record: StoredOfflineTruckRecord): TruckItem {
  const { __offlineOrder: _order, __cachedAt: _cachedAt, ...truck } = record;
  return truck as TruckItem;
}

function sanitizeTruckForOffline(
  truck: TruckItem,
  order: number,
  cachedAt: string
): StoredOfflineTruckRecord {
  const images = Array.isArray(truck.imagens)
    ? truck.imagens
        .slice(0, MAX_OFFLINE_IMAGES_PER_LISTING)
        .filter((img) => {
          const url = typeof img?.image_url === 'string' ? img.image_url : '';
          return !(url.startsWith('data:') && url.length > MAX_OFFLINE_INLINE_DATA_URL_LENGTH);
        })
        .map((img) => ({ ...img }))
    : [];

  return {
    ...truck,
    descricao:
      typeof truck.descricao === 'string' && truck.descricao.length > 1500
        ? `${truck.descricao.slice(0, 1500)}…`
        : truck.descricao,
    imagens: images,
    __offlineOrder: order,
    __cachedAt: cachedAt,
  };
}

/**
 * Persists the latest loaded catalog listings atomically into IndexedDB so the user
 * can browse, search, filter, and inspect vehicles when offline.
 */
export async function saveOfflineCatalogListings(
  listings: readonly TruckItem[],
  options: SaveOfflineCatalogOptions = {}
): Promise<OfflineCatalogMeta | null> {
  if (!Array.isArray(listings) || listings.length === 0) {
    return null;
  }

  if (!isIndexedDbAvailable(options.idbFactory)) {
    return null;
  }

  const maxItems = Math.max(1, Math.min(MAX_OFFLINE_LISTINGS, options.maxItems ?? MAX_OFFLINE_LISTINGS));
  const bounded = listings.slice(0, maxItems).filter((item) => item && typeof item.id === 'string' && item.id.trim().length > 0);
  if (bounded.length === 0) {
    return null;
  }

  const savedAt = options.savedAt || new Date().toISOString();
  const meta: OfflineCatalogMeta = {
    key: OFFLINE_META_SNAPSHOT_KEY,
    savedAt,
    source: options.source === 'supabase' ? 'supabase' : 'local',
    listingsTable: options.listingsTable ?? null,
    imagesTable: options.imagesTable ?? null,
    host: options.host,
    totalCount:
      typeof options.totalCount === 'number' && options.totalCount >= bounded.length
        ? options.totalCount
        : bounded.length,
    itemCount: bounded.length,
  };

  let db: IDBDatabase | null = null;
  try {
    db = await openOfflineCatalogDb(options.idbFactory);

    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction([OFFLINE_LISTINGS_STORE, OFFLINE_META_STORE], 'readwrite');
      const listingsStore = tx.objectStore(OFFLINE_LISTINGS_STORE);
      const metaStore = tx.objectStore(OFFLINE_META_STORE);

      listingsStore.clear();
      for (let i = 0; i < bounded.length; i++) {
        listingsStore.put(sanitizeTruckForOffline(bounded[i], i, savedAt));
      }
      metaStore.put(meta);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Erro na transação de gravação do IndexedDB.'));
      tx.onabort = () => reject(tx.error ?? new Error('Transação abortada no IndexedDB.'));
    });

    return meta;
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

/**
 * Reads the latest saved truck catalog listings and metadata from IndexedDB,
 * preserving the original loaded ordering.
 */
export async function loadOfflineCatalogListings(
  options: LoadOfflineCatalogOptions = {}
): Promise<OfflineCatalogSnapshot> {
  if (!isIndexedDbAvailable(options.idbFactory)) {
    return { listings: [], meta: null };
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openOfflineCatalogDb(options.idbFactory);

    return await new Promise<OfflineCatalogSnapshot>((resolve, reject) => {
      const tx = db!.transaction([OFFLINE_LISTINGS_STORE, OFFLINE_META_STORE], 'readonly');
      const listingsStore = tx.objectStore(OFFLINE_LISTINGS_STORE);
      const metaStore = tx.objectStore(OFFLINE_META_STORE);

      const listingsReq = listingsStore.getAll();
      const metaReq = metaStore.get(OFFLINE_META_SNAPSHOT_KEY);

      let rawListings: StoredOfflineTruckRecord[] = [];
      let meta: OfflineCatalogMeta | null = null;

      listingsReq.onsuccess = () => {
        rawListings = Array.isArray(listingsReq.result)
          ? (listingsReq.result as StoredOfflineTruckRecord[])
          : [];
      };
      metaReq.onsuccess = () => {
        meta = (metaReq.result as OfflineCatalogMeta | undefined) ?? null;
      };

      tx.oncomplete = () => {
        const sorted = [...rawListings].sort(
          (a, b) => (a.__offlineOrder ?? Number.MAX_SAFE_INTEGER) - (b.__offlineOrder ?? Number.MAX_SAFE_INTEGER)
        );
        resolve({
          listings: sorted.map(stripInternalFields),
          meta,
        });
      };
      tx.onerror = () => reject(tx.error ?? new Error('Erro ao ler catálogo offline do IndexedDB.'));
      tx.onabort = () => reject(tx.error ?? new Error('Leitura abortada no IndexedDB.'));
    });
  } catch {
    return { listings: [], meta: null };
  } finally {
    db?.close();
  }
}

/**
 * Fetches a single listing by ID directly from IndexedDB.
 */
export async function getOfflineCatalogListingById(
  id: string,
  options: LoadOfflineCatalogOptions = {}
): Promise<TruckItem | null> {
  if (!id || !isIndexedDbAvailable(options.idbFactory)) {
    return null;
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openOfflineCatalogDb(options.idbFactory);
    return await new Promise<TruckItem | null>((resolve, reject) => {
      const tx = db!.transaction(OFFLINE_LISTINGS_STORE, 'readonly');
      const req = tx.objectStore(OFFLINE_LISTINGS_STORE).get(id);
      req.onsuccess = () => {
        const record = req.result as StoredOfflineTruckRecord | undefined;
        resolve(record ? stripInternalFields(record) : null);
      };
      req.onerror = () => reject(req.error ?? new Error('Erro ao buscar veículo no IndexedDB.'));
    });
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

/**
 * Clears all offline catalog listings and metadata from IndexedDB.
 */
export async function clearOfflineCatalog(
  options: LoadOfflineCatalogOptions = {}
): Promise<boolean> {
  if (!isIndexedDbAvailable(options.idbFactory)) {
    return false;
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openOfflineCatalogDb(options.idbFactory);
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction([OFFLINE_LISTINGS_STORE, OFFLINE_META_STORE], 'readwrite');
      tx.objectStore(OFFLINE_LISTINGS_STORE).clear();
      tx.objectStore(OFFLINE_META_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Erro ao limpar catálogo offline.'));
    });
    return true;
  } catch {
    return false;
  } finally {
    db?.close();
  }
}

/**
 * Formats an ISO timestamp for user-facing offline banner/badge display (pt-BR).
 */
export function formatOfflineTimestamp(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month} às ${hours}:${minutes}`;
}
