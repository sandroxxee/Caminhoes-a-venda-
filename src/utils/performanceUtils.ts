import { TruckItem } from '../types';
import { StorageLike, safeStorageWrite } from './memoryOptimization';
import { getEffectiveCatalogSortTimestamp } from './listingQualityAndDuplicate';

export interface IdleScheduler {
  schedule: (cb: () => void) => number;
  cancel: (handle: number) => void;
}

export interface IdleStorageWriter {
  enqueue: (key: string, value: unknown) => void;
  flushAll: () => void;
  getPendingCount: () => number;
  dispose: () => void;
}

/**
 * Default browser idle scheduler using requestIdleCallback when available,
 * falling back to a short non-blocking setTimeout.
 */
function createDefaultScheduler(timeoutMs = 350): IdleScheduler {
  return {
    schedule: (cb: () => void) => {
      if (typeof window !== 'undefined' && typeof (window as any).requestIdleCallback === 'function') {
        return (window as any).requestIdleCallback(cb, { timeout: timeoutMs });
      }
      return globalThis.setTimeout(cb, 120) as unknown as number;
    },
    cancel: (handle: number) => {
      if (typeof window !== 'undefined' && typeof (window as any).cancelIdleCallback === 'function') {
        (window as any).cancelIdleCallback(handle);
        return;
      }
      globalThis.clearTimeout(handle as unknown as ReturnType<typeof setTimeout>);
    },
  };
}

/**
 * Batches and defers localStorage writes to browser idle time so rapid clicks,
 * view tracking, and typing never block the main UI thread with JSON.stringify.
 * Latest value per key wins (coalesced writes).
 */
export function createIdleStorageWriter(
  storage: StorageLike | null | undefined,
  scheduler: IdleScheduler = createDefaultScheduler()
): IdleStorageWriter {
  const pending = new Map<string, unknown>();
  let scheduledHandle: number | null = null;
  let disposed = false;

  const flushAll = () => {
    if (scheduledHandle !== null) {
      scheduler.cancel(scheduledHandle);
      scheduledHandle = null;
    }
    if (pending.size === 0 || !storage) {
      pending.clear();
      return;
    }
    const entries = Array.from(pending.entries());
    pending.clear();
    for (const [key, value] of entries) {
      safeStorageWrite(storage, key, value);
    }
  };

  const enqueue = (key: string, value: unknown) => {
    if (disposed || !storage) return;
    pending.set(key, value);
    if (scheduledHandle === null) {
      scheduledHandle = scheduler.schedule(() => {
        scheduledHandle = null;
        flushAll();
      });
    }
  };

  const dispose = () => {
    flushAll();
    disposed = true;
  };

  return {
    enqueue,
    flushAll,
    getPendingCount: () => pending.size,
    dispose,
  };
}

/**
 * Precomputes lowercase search strings and numeric timestamps once per truck list
 * change so typing in filter inputs avoids repeated string allocations and Date parsing.
 */
export interface TruckSearchEntry {
  searchText: string;
  createdAtMs: number;
}

export function buildTruckSearchIndex(trucks: readonly TruckItem[]): Map<string, TruckSearchEntry> {
  const index = new Map<string, TruckSearchEntry>();
  for (let i = 0; i < trucks.length; i++) {
    const t = trucks[i];
    const searchText = `${t.titulo} ${t.marca} ${t.modelo} ${t.cidade} ${t.estado} ${t.descricao}`.toLowerCase();
    const parsedTime = getEffectiveCatalogSortTimestamp(t);
    index.set(t.id, {
      searchText,
      createdAtMs: Number.isFinite(parsedTime) ? parsedTime : 0,
    });
  }
  return index;
}

export interface TruckFilterOptions {
  searchTerm: string;
  selectedCategory: string;
  selectedBrand: string;
  selectedState: string;
  selectedTraction?: string;
  selectedTransmission?: string;
  selectedRevendaId?: string;
  selectedRevendaOwnerId?: string;
  minPrice: string;
  maxPrice: string;
  minYear: string;
  maxYear: string;
  abaixoFipeOnly: boolean;
  verificadoOnly: boolean;
  sortBy: string;
}

function normalizeFilterToken(value?: string): string {
  return (value || '').trim().toLowerCase();
}

export function filterAndSortTrucks(
  trucks: readonly TruckItem[],
  searchIndex: ReadonlyMap<string, TruckSearchEntry>,
  opts: TruckFilterOptions
): TruckItem[] {
  const q = opts.searchTerm.trim().toLowerCase();
  const minP = opts.minPrice ? Number(opts.minPrice) : null;
  const maxP = opts.maxPrice ? Number(opts.maxPrice) : null;
  const minY = opts.minYear ? Number(opts.minYear) : null;
  const maxY = opts.maxYear ? Number(opts.maxYear) : null;
  const tractionFilter = normalizeFilterToken(opts.selectedTraction);
  const transmissionFilter = normalizeFilterToken(opts.selectedTransmission);
  const revendaFilter = (opts.selectedRevendaId || '').trim();
  const revendaOwnerFilter = (opts.selectedRevendaOwnerId || '').trim();

  const filtered: TruckItem[] = [];
  for (let i = 0; i < trucks.length; i++) {
    const t = trucks[i];
    if (t.status_publicacao !== 'aprovado' || t.vendido || t.suspenso || t.pausado_denuncias) continue;
    if (opts.selectedCategory !== 'todos' && t.perfil !== opts.selectedCategory) continue;
    if (opts.selectedBrand !== 'todos' && t.marca !== opts.selectedBrand) continue;
    if (opts.selectedState !== 'todos' && t.estado !== opts.selectedState) continue;
    if (revendaFilter && revendaFilter !== 'todos') {
      const matchesRevenda = t.revenda_id === revendaFilter;
      const matchesOwner = Boolean(revendaOwnerFilter && t.user_id === revendaOwnerFilter);
      if (!matchesRevenda && !matchesOwner) continue;
    }
    if (tractionFilter && tractionFilter !== 'todos') {
      if (normalizeFilterToken(t.tracao) !== tractionFilter) continue;
    }
    if (transmissionFilter && transmissionFilter !== 'todos') {
      const truckTrans = normalizeFilterToken(t.cambio);
      if (!truckTrans.includes(transmissionFilter)) continue;
    }
    if (opts.abaixoFipeOnly && !t.abaixo_fipe) continue;
    if (opts.verificadoOnly && !t.verificado) continue;
    if (minP !== null && !Number.isNaN(minP) && t.preco < minP) continue;
    if (maxP !== null && !Number.isNaN(maxP) && t.preco > maxP) continue;
    if (minY !== null && !Number.isNaN(minY) && t.ano_fabricacao < minY) continue;
    if (maxY !== null && !Number.isNaN(maxY) && t.ano_fabricacao > maxY) continue;

    if (q) {
      const entry = searchIndex.get(t.id);
      const haystack =
        entry?.searchText ??
        `${t.titulo} ${t.marca} ${t.modelo} ${t.cidade} ${t.estado} ${t.descricao}`.toLowerCase();
      if (!haystack.includes(q)) continue;
    }

    filtered.push(t);
  }

  if (opts.sortBy === 'menor-preco') {
    filtered.sort((a, b) => {
      const pa = a.preco > 0 ? a.preco : Number.POSITIVE_INFINITY;
      const pb = b.preco > 0 ? b.preco : Number.POSITIVE_INFINITY;
      return pa - pb;
    });
  } else if (opts.sortBy === 'maior-preco') {
    filtered.sort((a, b) => b.preco - a.preco);
  } else if (opts.sortBy === 'recente') {
    filtered.sort((a, b) => {
      const tb = searchIndex.get(b.id)?.createdAtMs ?? 0;
      const ta = searchIndex.get(a.id)?.createdAtMs ?? 0;
      return tb - ta;
    });
  } else if (opts.sortBy === 'mais-vistos') {
    filtered.sort((a, b) => b.views - a.views);
  } else {
    // Default relevancia: destaques first, then most recent republished_at/published_at/created_at
    filtered.sort((a, b) => {
      const featDiff = (b.destaque ? 1 : 0) - (a.destaque ? 1 : 0);
      if (featDiff !== 0) return featDiff;
      const tb = searchIndex.get(b.id)?.createdAtMs ?? getEffectiveCatalogSortTimestamp(b);
      const ta = searchIndex.get(a.id)?.createdAtMs ?? getEffectiveCatalogSortTimestamp(a);
      return tb - ta;
    });
  }

  return filtered;
}

export type RouteChunkKey =
  | 'listings'
  | 'detail'
  | 'publish'
  | 'video-studio'
  | 'planos'
  | 'map'
  | 'frete'
  | 'commercial-video'
  | 'partners'
  | 'login'
  | 'register'
  | 'panel'
  | 'panel-anuncios'
  | 'panel-artes'
  | 'panel-estudio-ia'
  | 'panel-mensagens'
  | 'panel-favoritos'
  | 'admin'
  | 'admin-inteligencia'
  | 'admin-pendentes'
  | 'admin-assistente'
  | 'admin-desenvolvedor'
  | 'admin-divulgacao'
  | 'admin-publicidade'
  | 'admin-carta-avaliacao'
  | 'admin-pdfs'
  | 'admin-guia-video'
  | 'admin-planos'
  | 'admin-seo'
  | 'admin-tools'
  | 'institutional';

/**
 * Maps any internal route (with or without query params) to its canonical lazy chunk key.
 */
export function resolveRoutePrefetchKey(route: string): RouteChunkKey | null {
  if (!route) return null;
  const cleanPath = route.split('?')[0];
  if (cleanPath === '/' || cleanPath === '') return null;
  if (cleanPath.startsWith('/caminhoes/')) return 'detail';
  if (
    cleanPath === '/caminhoes' ||
    cleanPath === '/carretas' ||
    cleanPath === '/implementos' ||
    cleanPath === '/maquinas' ||
    cleanPath === '/pecas'
  ) {
    return 'listings';
  }
  if (cleanPath === '/anunciar') return 'publish';
  if (cleanPath === '/animar-video') return 'video-studio';
  if (cleanPath === '/planos') return 'planos';
  if (cleanPath === '/admin/planos') return 'admin-planos';
  if (cleanPath === '/mapa') return 'map';
  if (cleanPath === '/frete' || cleanPath === '/calculadora-frete') return 'frete';
  if (cleanPath === '/video-comercial' || cleanPath === '/comercial') return 'commercial-video';
  if (cleanPath === '/parcerias/revendas' || cleanPath === '/admin/revendas') return 'partners';
  if (cleanPath === '/login') return 'login';
  if (cleanPath === '/cadastro') return 'register';
  if (cleanPath === '/painel') return 'panel';
  if (cleanPath === '/painel/anuncios') return 'panel-anuncios';
  if (cleanPath === '/painel/artes') return 'panel-artes';
  if (cleanPath === '/painel/estudio-ia') return 'panel-estudio-ia';
  if (cleanPath === '/painel/divulgacao') return 'admin-divulgacao';
  if (cleanPath === '/painel/mensagens') return 'panel-mensagens';
  if (cleanPath === '/painel/favoritos') return 'panel-favoritos';
  if (cleanPath === '/admin') return 'admin';
  if (cleanPath === '/admin/pendentes') return 'admin-pendentes';
  if (cleanPath === '/admin/assistente') return 'admin-assistente';
  if (cleanPath === '/admin/desenvolvedor') return 'admin-desenvolvedor';
  if (cleanPath === '/admin/divulgacao') return 'admin-divulgacao';
  if (cleanPath === '/admin/publicidade') return 'admin-publicidade';
  if (cleanPath === '/admin/carta-avaliacao') return 'admin-carta-avaliacao';
  if (cleanPath === '/admin/pdfs') return 'admin-pdfs';
  if (cleanPath === '/admin/guia-video') return 'admin-guia-video';
  if (cleanPath === '/admin/seo') return 'admin-seo';
  if (
    cleanPath === '/admin/anuncios' ||
    cleanPath === '/admin/usuarios' ||
    cleanPath === '/admin/metricas' ||
    cleanPath === '/admin/aparencia' ||
    cleanPath === '/admin/seguranca'
  ) {
    return 'admin-tools';
  }
  if (cleanPath.startsWith('/institucional/')) return 'institutional';
  return null;
}
