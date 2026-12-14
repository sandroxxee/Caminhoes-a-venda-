import { resolveRoutePrefetchKey, RouteChunkKey } from './performanceUtils';
import type { StorageLike } from './memoryOptimization';
import {
  extractDetailTruckIdFromRoute,
  notifyDetailPrerenderCandidate,
} from './detailPrerender';

export type PrefetchPriority = 'high' | 'medium' | 'low';

export interface PriorityPrefetchContext {
  currentPath?: string;
  isAuthenticated?: boolean;
  canPublishListings?: boolean;
  canAccessAdmin?: boolean;
  isRevenda?: boolean;
}

export interface RouteClickStats {
  clicks: number;
  lastClickedAt: number;
}

export interface RouteClickHistoryStore {
  version: 1;
  totalClicks: number;
  updatedAt: number;
  routes: Partial<Record<RouteChunkKey, RouteClickStats>>;
}

export interface WeightedRoutePrefetchEntry {
  key: RouteChunkKey;
  baseWeight: number;
  clicks: number;
  clickRate: number;
  dynamicBoost: number;
  score: number;
  tier: PrefetchPriority;
}

export interface PriorityPrefetchPlanOptions {
  history?: RouteClickHistoryStore | null;
  storage?: StorageLike | null;
  nowMs?: number;
  maxHigh?: number;
  maxMedium?: number;
}

export const ROUTE_CLICK_HISTORY_STORAGE_KEY = 'cv_route_click_history_v1';
const HIGH_TIER_SCORE_THRESHOLD = 65;
const MEDIUM_TIER_SCORE_THRESHOLD = 40;
const DEFAULT_MAX_HIGH_ROUTES = 3;
const DEFAULT_MAX_MEDIUM_ROUTES = 4;
const RECENCY_DECAY_HALF_LIFE_DAYS = 14;

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
}

/**
 * Single registry of dynamic route chunk loaders shared between React.lazy and
 * priority-tiered / hover / focus prefetching so navigation feels instantaneous.
 */
export const routeLoaders = {
  listings: () => import('../pages/ListingsPage'),
  detail: () => import('../pages/DetailModalOrPage'),
  publish: () => import('../pages/PublishPage'),
  planos: () => import('../pages/PlanosPage'),
  map: () => import('../pages/MapPage'),
  frete: () => import('../pages/FreightCalculatorPage'),
  'commercial-video': () => import('../pages/CommercialVideoPage'),
  partners: () => import('../pages/PartnerDirectoryPage'),
  login: () => import('../pages/LoginPage'),
  register: () => import('../pages/RegisterPage'),
  panel: () => import('../pages/PanelPage'),
  'panel-anuncios': () => import('../pages/PanelAnunciosPage'),
  'panel-estudio-ia': () => import('../pages/PanelAiImageLabPage'),
  'panel-mensagens': () => import('../pages/PanelMensagensPage'),
  'panel-favoritos': () => import('../pages/PanelFavoritosPage'),
  admin: () => import('../pages/AdminDashboard'),
  'admin-inteligencia': () => import('../pages/AdminIntelligencePage'),
  'admin-pendentes': () => import('../pages/AdminPendentes'),
  'admin-assistente': () => import('../pages/AdminAssistente'),
  'admin-desenvolvedor': () => import('../pages/AdminDesenvolvedor'),
  'admin-divulgacao': () => import('../pages/AdminDivulgacao'),
  'admin-publicidade': () => import('../pages/AdminPublicidade'),
  'admin-carta-avaliacao': () => import('../pages/AdminCartaAvaliacao'),
  'admin-pdfs': () => import('../pages/AdminPdfsPage'),
  'admin-guia-video': () => import('../pages/AdminGuiaVideoPage'),
  'admin-planos': () => import('../pages/AdminPlanosPage'),
  'admin-seo': () => import('../pages/AdminSeoPage'),
  'admin-tools': () => import('../pages/AdminToolsPages'),
  institutional: () => import('../pages/InstitutionalPage'),
} as const;

const CHUNK_REPRESENTATIVE_HREF: Partial<Record<RouteChunkKey, string>> = {
  listings: '/caminhoes',
  publish: '/anunciar',
  'video-studio': '/animar-video',
  partners: '/parcerias/revendas',
  map: '/mapa',
  frete: '/frete',
  'commercial-video': '/video-comercial',
  planos: '/planos',
  login: '/login',
  register: '/cadastro',
  panel: '/painel',
  'panel-anuncios': '/painel/anuncios',
  'panel-artes': '/painel/artes',
  'panel-estudio-ia': '/painel/estudio-ia',
  'panel-mensagens': '/painel/mensagens',
  'panel-favoritos': '/painel/favoritos',
  admin: '/admin',
  'admin-inteligencia': '/admin/inteligencia',
  'admin-pendentes': '/admin/pendentes',
  'admin-assistente': '/admin/assistente',
  'admin-desenvolvedor': '/admin/desenvolvedor',
  'admin-divulgacao': '/admin/divulgacao',
  'admin-publicidade': '/admin/publicidade',
  'admin-carta-avaliacao': '/admin/carta-avaliacao',
  'admin-pdfs': '/admin/pdfs',
  'admin-guia-video': '/admin/guia-video',
  'admin-planos': '/admin/planos',
  'admin-seo': '/admin/seo',
  'admin-tools': '/admin/anuncios',
};

const BASE_ROUTE_WEIGHTS: Record<RouteChunkKey, number> = {
  listings: 70,
  detail: 65,
  publish: 48,
  partners: 44,
  map: 42,
  frete: 43,
  'commercial-video': 36,
  planos: 40,
  panel: 24,
  'panel-favoritos': 22,
  'panel-anuncios': 20,
  'panel-mensagens': 19,
  'panel-artes': 18,
  'video-studio': 18,
  'panel-estudio-ia': 17,
  login: 18,
  admin: 16,
  'admin-inteligencia': 15,
  'admin-pendentes': 14,
  'admin-tools': 14,
  'admin-divulgacao': 13,
  'admin-publicidade': 12,
  'admin-assistente': 12,
  'admin-desenvolvedor': 11,
  'admin-carta-avaliacao': 11,
  'admin-pdfs': 12,
  'admin-guia-video': 10,
  'admin-planos': 13,
  'admin-seo': 13,
  register: 12,
  institutional: 8,
};

const prefetchedChunks = new Set<RouteChunkKey>();
const injectedPrefetchHrefs = new Set<string>();

function resolveBrowserStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createEmptyRouteClickHistory(nowMs = Date.now()): RouteClickHistoryStore {
  return {
    version: 1,
    totalClicks: 0,
    updatedAt: nowMs,
    routes: {},
  };
}

function isValidRouteChunkKey(key: string): key is RouteChunkKey {
  return Object.prototype.hasOwnProperty.call(BASE_ROUTE_WEIGHTS, key);
}

/**
 * Loads persisted navigation click frequencies used to dynamically re-weight
 * route prefetching on subsequent page loads.
 */
export function loadRouteClickHistory(
  storage?: StorageLike | null
): RouteClickHistoryStore {
  const store = resolveBrowserStorage(storage);
  if (!store) return createEmptyRouteClickHistory();
  try {
    const raw = store.getItem(ROUTE_CLICK_HISTORY_STORAGE_KEY);
    if (!raw) return createEmptyRouteClickHistory();
    const parsed = JSON.parse(raw) as Partial<RouteClickHistoryStore> | null;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 1 || !parsed.routes) {
      return createEmptyRouteClickHistory();
    }

    const sanitizedRoutes: Partial<Record<RouteChunkKey, RouteClickStats>> = {};
    let recomputedTotal = 0;
    for (const [rawKey, entry] of Object.entries(parsed.routes)) {
      if (!isValidRouteChunkKey(rawKey) || !entry || typeof entry !== 'object') continue;
      const clicks = Number((entry as RouteClickStats).clicks);
      const lastClickedAt = Number((entry as RouteClickStats).lastClickedAt);
      if (!Number.isFinite(clicks) || clicks <= 0) continue;
      const cleanClicks = Math.min(10_000, Math.round(clicks));
      sanitizedRoutes[rawKey] = {
        clicks: cleanClicks,
        lastClickedAt: Number.isFinite(lastClickedAt) && lastClickedAt > 0 ? lastClickedAt : Date.now(),
      };
      recomputedTotal += cleanClicks;
    }

    return {
      version: 1,
      totalClicks: recomputedTotal,
      updatedAt:
        typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
          ? parsed.updatedAt
          : Date.now(),
      routes: sanitizedRoutes,
    };
  } catch {
    return createEmptyRouteClickHistory();
  }
}

export function saveRouteClickHistory(
  history: RouteClickHistoryStore,
  storage?: StorageLike | null
): boolean {
  const store = resolveBrowserStorage(storage);
  if (!store) return false;
  try {
    store.setItem(ROUTE_CLICK_HISTORY_STORAGE_KEY, JSON.stringify(history));
    return true;
  } catch {
    return false;
  }
}

export function clearRouteClickHistory(storage?: StorageLike | null): void {
  const store = resolveBrowserStorage(storage);
  if (!store) return;
  try {
    store.removeItem?.(ROUTE_CLICK_HISTORY_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Records a user route click/navigation and persists updated historical frequencies.
 * Accepts either a raw path (e.g. '/caminhoes', '/painel/anuncios') or a RouteChunkKey.
 */
export function recordRouteClick(
  routeOrKey: string,
  options?: {
    storage?: StorageLike | null;
    nowMs?: number;
  }
): RouteClickHistoryStore | null {
  if (!routeOrKey) return null;
  const resolvedKey = isValidRouteChunkKey(routeOrKey)
    ? routeOrKey
    : resolveRoutePrefetchKey(routeOrKey);
  if (!resolvedKey) return null;

  const nowMs = options?.nowMs ?? Date.now();
  const current = loadRouteClickHistory(options?.storage);
  const prevEntry = current.routes[resolvedKey];
  const nextEntry: RouteClickStats = {
    clicks: (prevEntry?.clicks ?? 0) + 1,
    lastClickedAt: nowMs,
  };

  const next: RouteClickHistoryStore = {
    version: 1,
    totalClicks: current.totalClicks + 1,
    updatedAt: nowMs,
    routes: {
      ...current.routes,
      [resolvedKey]: nextEntry,
    },
  };

  saveRouteClickHistory(next, options?.storage);
  return next;
}

/**
 * Checks whether a candidate chunk key is permitted for the active user session.
 */
export function isRouteKeyEligibleForPrefetch(
  key: RouteChunkKey,
  context: PriorityPrefetchContext = {}
): boolean {
  switch (key) {
    case 'listings':
    case 'detail':
    case 'partners':
    case 'map':
    case 'frete':
    case 'commercial-video':
    case 'planos':
    case 'institutional':
      return true;
    case 'login':
    case 'register':
      return !context.isAuthenticated;
    case 'publish':
      return Boolean(context.canPublishListings);
    case 'video-studio':
      return Boolean(context.isAuthenticated && context.canPublishListings);
    case 'panel':
    case 'panel-favoritos':
    case 'panel-mensagens':
    case 'panel-artes':
    case 'panel-estudio-ia':
      return Boolean(context.isAuthenticated);
    case 'panel-anuncios':
      return Boolean(context.isAuthenticated && context.isRevenda);
    case 'admin-divulgacao':
      return Boolean(context.isAuthenticated && (context.canAccessAdmin || context.canPublishListings));
    case 'admin':
    case 'admin-inteligencia':
    case 'admin-pendentes':
    case 'admin-assistente':
    case 'admin-desenvolvedor':
    case 'admin-publicidade':
    case 'admin-carta-avaliacao':
    case 'admin-pdfs':
    case 'admin-guia-video':
    case 'admin-planos':
    case 'admin-seo':
    case 'admin-tools':
      return Boolean(context.isAuthenticated && context.canAccessAdmin);
    default:
      return false;
  }
}

/**
 * Checks if the user's network prefers minimal background bandwidth (Save-Data or 2G).
 */
export function isConstrainedNetwork(
  connection?: NetworkInformationLike | null
): boolean {
  const conn =
    connection !== undefined
      ? connection
      : typeof navigator !== 'undefined'
        ? ((navigator as Navigator & { connection?: NetworkInformationLike }).connection ?? null)
        : null;
  if (!conn) return false;
  if (conn.saveData) return true;
  const eff = String(conn.effectiveType || '').toLowerCase();
  return eff === 'slow-2g' || eff === '2g';
}

/**
 * Injects a deduplicated browser `<link rel="prefetch">` hint with Priority Hinting
 * (`fetchPriority`) when supported by the runtime.
 */
export function injectBrowserPrefetchHint(
  href: string,
  priority: PrefetchPriority = 'low',
  doc?: Document | null
): boolean {
  const targetDoc = doc !== undefined ? doc : typeof document !== 'undefined' ? document : null;
  if (!targetDoc?.head || !href || !href.startsWith('/')) return false;

  const cleanHref = href.split('#')[0];
  if (injectedPrefetchHrefs.has(cleanHref)) return false;

  const existing = targetDoc.head.querySelector?.(
    `link[rel="prefetch"][href="${cleanHref.replace(/"/g, '\\"')}"]`
  );
  if (existing) {
    injectedPrefetchHrefs.add(cleanHref);
    return false;
  }

  try {
    const link = targetDoc.createElement('link');
    link.rel = 'prefetch';
    link.href = cleanHref;
    link.as = 'document';
    const domPriority: 'high' | 'low' | 'auto' = priority === 'medium' ? 'auto' : priority;
    link.setAttribute('fetchpriority', domPriority);
    link.fetchPriority = domPriority;
    targetDoc.head.appendChild(link);
    injectedPrefetchHrefs.add(cleanHref);
    return true;
  } catch {
    return false;
  }
}

export interface PriorityPrefetchTiers {
  high: RouteChunkKey[];
  medium: RouteChunkKey[];
  low: RouteChunkKey[];
}

/**
 * Computes dynamic priority weights for all eligible routes by combining
 * baseline structural importance with the user's historical click-rate and recency.
 */
export function computeRoutePrefetchWeights(
  context: PriorityPrefetchContext = {},
  options: PriorityPrefetchPlanOptions = {}
): WeightedRoutePrefetchEntry[] {
  const currentKey = context.currentPath ? resolveRoutePrefetchKey(context.currentPath) : null;
  const history =
    options.history !== undefined
      ? options.history ?? createEmptyRouteClickHistory()
      : loadRouteClickHistory(options.storage);
  const nowMs = options.nowMs ?? Date.now();

  const candidateSet = new Set<RouteChunkKey>(['listings', 'detail']);

  if (context.canPublishListings) {
    candidateSet.add('publish');
  }
  candidateSet.add('partners');
  candidateSet.add('map');
  candidateSet.add('planos');

  if (context.isAuthenticated) {
    candidateSet.add('panel');
    candidateSet.add('panel-favoritos');
    if (context.isRevenda) {
      candidateSet.add('panel-anuncios');
    }
    if (context.canAccessAdmin) {
      candidateSet.add('admin');
    }
  } else {
    candidateSet.add('login');
  }

  // Include any extra eligible route the user has historically clicked
  for (const rawKey of Object.keys(history.routes)) {
    if (isValidRouteChunkKey(rawKey) && isRouteKeyEligibleForPrefetch(rawKey, context)) {
      candidateSet.add(rawKey);
    }
  }

  const entries: WeightedRoutePrefetchEntry[] = [];

  for (const key of candidateSet) {
    if (key === currentKey) continue;
    if (!isRouteKeyEligibleForPrefetch(key, context)) continue;

    const baseWeight = BASE_ROUTE_WEIGHTS[key] ?? 10;
    const stats = history.routes[key];
    let clicks = 0;
    let clickRate = 0;
    let dynamicBoost = 0;

    if (stats && stats.clicks > 0 && history.totalClicks > 0) {
      clicks = stats.clicks;
      clickRate = Math.min(1, clicks / history.totalClicks);
      const confidence = 1 - Math.exp(-clicks / 3);
      const ageDays = Math.max(0, (nowMs - stats.lastClickedAt) / 86_400_000);
      const recencyDecay = 0.45 + 0.55 * Math.exp(-ageDays / RECENCY_DECAY_HALF_LIFE_DAYS);
      dynamicBoost = Number(
        ((clickRate * 130 + Math.min(45, clicks * 6)) * confidence * recencyDecay).toFixed(2)
      );
    }

    const score = Number((baseWeight + dynamicBoost).toFixed(2));
    const tier: PrefetchPriority =
      score >= HIGH_TIER_SCORE_THRESHOLD
        ? 'high'
        : score >= MEDIUM_TIER_SCORE_THRESHOLD
          ? 'medium'
          : 'low';

    entries.push({
      key,
      baseWeight,
      clicks,
      clickRate: Number(clickRate.toFixed(4)),
      dynamicBoost,
      score,
      tier,
    });
  }

  entries.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.clicks !== a.clicks) return b.clicks - a.clicks;
    return b.baseWeight - a.baseWeight;
  });

  return entries;
}

/**
 * Builds dynamically weighted priority tiers so frequently clicked routes rise
 * to maximum priority on subsequent loads while preserving cold-start catalog ordering.
 */
export function buildPriorityPrefetchPlan(
  context: PriorityPrefetchContext = {},
  options: PriorityPrefetchPlanOptions = {}
): PriorityPrefetchTiers {
  const weighted = computeRoutePrefetchWeights(context, options);
  const maxHigh = Math.max(1, options.maxHigh ?? DEFAULT_MAX_HIGH_ROUTES);
  const maxMedium = Math.max(1, options.maxMedium ?? DEFAULT_MAX_MEDIUM_ROUTES);

  const high: RouteChunkKey[] = [];
  const medium: RouteChunkKey[] = [];
  const low: RouteChunkKey[] = [];

  for (const item of weighted) {
    if (item.tier === 'high' && high.length < maxHigh) {
      high.push(item.key);
    } else if (item.tier !== 'low' && medium.length < maxMedium) {
      medium.push(item.key);
    } else {
      low.push(item.key);
    }
  }

  return { high, medium, low };
}

export function prefetchChunkByKey(
  key: RouteChunkKey | null,
  priority: PrefetchPriority = 'medium'
): void {
  if (!key || prefetchedChunks.has(key)) return;
  prefetchedChunks.add(key);

  const href = CHUNK_REPRESENTATIVE_HREF[key];
  if (href) {
    injectBrowserPrefetchHint(href, priority);
  }

  const loader = (routeLoaders as Partial<Record<RouteChunkKey, () => Promise<unknown>>>)[key];
  if (loader) {
    loader().catch(() => {
      // Allow retry if transient network error occurs
      prefetchedChunks.delete(key);
    });
  }
}

export function prefetchRoute(route: string, priority: PrefetchPriority = 'high'): void {
  const detailTruckId = extractDetailTruckIdFromRoute(route);
  if (detailTruckId) {
    notifyDetailPrerenderCandidate(detailTruckId);
  }
  prefetchChunkByKey(resolveRoutePrefetchKey(route), priority);
}

function scheduleIdleTask(cb: () => void, timeoutMs: number): () => void {
  if (typeof window === 'undefined') return () => {};
  const w = window as Window & {
    requestIdleCallback?: (callback: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (typeof w.requestIdleCallback === 'function') {
    const id = w.requestIdleCallback(cb, { timeout: timeoutMs });
    return () => w.cancelIdleCallback?.(id);
  }
  const timer = window.setTimeout(cb, Math.min(timeoutMs, 1200));
  return () => window.clearTimeout(timer);
}

/**
 * Staged Dynamic Priority-Hinting route preloader:
 * 1. High tier (top dynamic click-rate + Catalog/Detail) runs first during initial idle window.
 * 2. Medium tier runs only after High tier finishes.
 * 3. Low tier runs last when network isn't constrained.
 */
export function scheduleIdleRoutePrefetch(
  context: PriorityPrefetchContext = {},
  options: PriorityPrefetchPlanOptions = {}
): () => void {
  if (typeof window === 'undefined') return () => {};
  if (isConstrainedNetwork()) return () => {};

  const isDevEnv = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
  if (isDevEnv) {
    // In local development, hover/focus prefetch still warms on demand without
    // compiling and caching dozens of unused chunks in Vite/browser RAM on every load.
    return () => {};
  }

  const plan = buildPriorityPrefetchPlan(context, options);
  let cancelled = false;
  const cleanups: Array<() => void> = [];

  const runTier = (
    keys: RouteChunkKey[],
    priority: PrefetchPriority,
    onDone?: () => void
  ) => {
    if (cancelled) return;
    const promises = keys.map((key) => {
      if (prefetchedChunks.has(key)) return Promise.resolve();
      prefetchedChunks.add(key);
      const href = CHUNK_REPRESENTATIVE_HREF[key];
      if (href) {
        injectBrowserPrefetchHint(href, priority);
      }
      const loader = (routeLoaders as Partial<Record<RouteChunkKey, () => Promise<unknown>>>)[key];
      return loader
        ? loader().catch(() => {
            prefetchedChunks.delete(key);
          })
        : Promise.resolve();
    });

    if (onDone) {
      void Promise.allSettled(promises).then(() => {
        if (!cancelled) onDone();
      });
    }
  };

  // Wave 1 (High priority): warm top weighted routes right after initial paint
  cleanups.push(
    scheduleIdleTask(() => {
      runTier(plan.high, 'high', () => {
        // Wave 2 (Medium priority): warm secondary routes after High completes
        const mediumTimer = window.setTimeout(() => {
          cleanups.push(
            scheduleIdleTask(() => {
              runTier(plan.medium, 'medium');
            }, 2500)
          );
        }, 400);
        cleanups.push(() => window.clearTimeout(mediumTimer));
      });
    }, 1200)
  );

  return () => {
    cancelled = true;
    for (const cancel of cleanups) {
      cancel();
    }
  };
}

export function clearRoutePrefetchCaches(doc?: Document | null): number {
  prefetchedChunks.clear();
  injectedPrefetchHrefs.clear();
  const targetDoc = doc !== undefined ? doc : typeof document !== 'undefined' ? document : null;
  if (!targetDoc?.head?.querySelectorAll) return 0;

  let removed = 0;
  try {
    const nodes = targetDoc.head.querySelectorAll('link[rel="prefetch"]');
    nodes.forEach((node) => {
      node.parentNode?.removeChild(node);
      removed += 1;
    });
  } catch {
    // ignore DOM removal errors
  }
  return removed;
}

export function __resetRoutePrefetchStateForTests(): void {
  prefetchedChunks.clear();
  injectedPrefetchHrefs.clear();
}
