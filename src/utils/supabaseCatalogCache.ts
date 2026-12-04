import type { TruckItem } from '../types';

export interface SwrCacheOptions {
  freshTtlMs: number;
  staleTtlMs: number;
  maxEntries?: number;
}

export interface SwrFetchOptions {
  forceRefresh?: boolean;
}

export interface SwrLookupResult<T> {
  value: T;
  cacheState: 'hit' | 'stale' | 'miss';
  updatedAt: number;
}

interface CacheEntry<T> {
  value: T;
  updatedAt: number;
}

/**
 * In-memory Stale-While-Revalidate (SWR) cache with in-flight request coalescing
 * and bounded LRU capacity to keep server memory strictly capped.
 * - Fresh hit (< freshTtlMs): returns immediately with zero upstream queries.
 * - Stale hit (< staleTtlMs): returns cached value immediately and refreshes in background.
 * - Miss or forceRefresh: executes fetcher once even under concurrent requests.
 */
export class SwrCache<T> {
  private readonly entries = new Map<string, CacheEntry<T>>();
  private readonly inFlight = new Map<string, Promise<T>>();
  private readonly freshTtlMs: number;
  private readonly staleTtlMs: number;
  private readonly maxEntries: number;

  constructor(options: SwrCacheOptions) {
    this.freshTtlMs = Math.max(0, options.freshTtlMs);
    this.staleTtlMs = Math.max(this.freshTtlMs, options.staleTtlMs);
    this.maxEntries = Math.max(1, Math.round(options.maxEntries ?? 64));
  }

  get size(): number {
    return this.entries.size;
  }

  getEntry(key: string, now = Date.now()): { value: T; fresh: boolean; updatedAt: number } | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    const age = now - entry.updatedAt;
    if (age > this.staleTtlMs) {
      this.entries.delete(key);
      return null;
    }
    // Refresh LRU order on read
    this.entries.delete(key);
    this.entries.set(key, entry);
    return {
      value: entry.value,
      fresh: age <= this.freshTtlMs,
      updatedAt: entry.updatedAt,
    };
  }

  set(key: string, value: T, now = Date.now()): void {
    if (this.entries.has(key)) {
      this.entries.delete(key);
    }
    while (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      this.entries.delete(oldestKey);
    }
    this.entries.set(key, { value, updatedAt: now });
  }

  pruneExpired(now = Date.now()): number {
    let removed = 0;
    for (const [key, entry] of this.entries.entries()) {
      if (now - entry.updatedAt > this.staleTtlMs) {
        this.entries.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  invalidate(key: string): void {
    this.entries.delete(key);
  }

  invalidateAll(): void {
    this.entries.clear();
  }

  async getOrFetch(
    key: string,
    fetcher: () => Promise<T>,
    options: SwrFetchOptions = {},
    now = Date.now()
  ): Promise<SwrLookupResult<T>> {
    const forceRefresh = Boolean(options.forceRefresh);
    const existing = !forceRefresh ? this.getEntry(key, now) : null;

    if (existing?.fresh) {
      return {
        value: existing.value,
        cacheState: 'hit',
        updatedAt: existing.updatedAt,
      };
    }

    const triggerFetch = (): Promise<T> => {
      const running = this.inFlight.get(key);
      if (running) return running;

      const promise = fetcher()
        .then((freshValue) => {
          this.set(key, freshValue, Date.now());
          return freshValue;
        })
        .finally(() => {
          this.inFlight.delete(key);
        });

      this.inFlight.set(key, promise);
      return promise;
    };

    if (existing) {
      // Return stale data immediately and revalidate in the background
      void triggerFetch().catch(() => {
        // Keep stale entry available if background refresh transiently fails
      });
      return {
        value: existing.value,
        cacheState: 'stale',
        updatedAt: existing.updatedAt,
      };
    }

    const value = await triggerFetch();
    return {
      value,
      cacheState: 'miss',
      updatedAt: this.entries.get(key)?.updatedAt ?? Date.now(),
    };
  }
}

/**
 * Computes a fast deterministic fingerprint of a truck catalog so UI state can skip
 * redundant re-renders and localStorage writes when fresh Supabase data is unchanged.
 */
export function computeCatalogSignature(trucks: readonly TruckItem[]): string {
  if (!trucks.length) return '0';
  const parts: string[] = [String(trucks.length)];
  for (let i = 0; i < trucks.length; i++) {
    const t = trucks[i];
    const primaryImg = t.imagens?.[0]?.image_url || '';
    parts.push(
      `${t.id}|${t.updated_at || ''}|${t.preco}|${t.status_publicacao}|${t.status_negociacao || ''}|${t.vendido ? 1 : 0}|${t.reservado ? 1 : 0}|${t.imagens?.length || 0}|${primaryImg}`
    );
  }
  return parts.join(';');
}

/**
 * Produces a lightweight snapshot of Supabase listings for instant reload hydration
 * without bloating localStorage or blocking JSON.parse on startup.
 */
export function buildLightweightCatalogSnapshot(
  trucks: readonly TruckItem[],
  maxItems = 60
): TruckItem[] {
  const limit = Math.max(0, Math.min(trucks.length, maxItems));
  const snapshot: TruckItem[] = [];
  for (let i = 0; i < limit; i++) {
    const t = trucks[i];
    snapshot.push({
      ...t,
      descricao:
        t.descricao && t.descricao.length > 400
          ? `${t.descricao.slice(0, 400)}…`
          : t.descricao,
      imagens: Array.isArray(t.imagens) ? t.imagens.slice(0, 3) : [],
    });
  }
  return snapshot;
}
