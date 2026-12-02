import type { TruckItem } from '../types';
import { isConstrainedNetwork } from './routePrefetch';

export interface IdleCallbackScheduler {
  requestIdle: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdle: (handle: number) => void;
  setTimeout: (cb: () => void, ms: number) => number;
  clearTimeout: (handle: number) => void;
}

export interface DetailPrerenderScheduleOptions {
  currentPath: string;
  hasTrucks: boolean;
  isConstrained?: boolean;
  idleTimeoutMs?: number;
  secondaryTimeoutMs?: number;
  scheduler?: IdleCallbackScheduler;
  warmCriticalModules?: () => Promise<unknown>;
  warmSecondaryModules?: () => Promise<unknown>;
  onCriticalReady: () => void;
}

type CandidateListener = (truckId: string) => void;

const candidateListeners = new Set<CandidateListener>();
let lastHoveredTruckId: string | null = null;
let criticalWarmPromise: Promise<void> | null = null;
let secondaryWarmPromise: Promise<void> | null = null;

function createBrowserIdleScheduler(): IdleCallbackScheduler | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  return {
    requestIdle: (cb, opts) => {
      if (typeof w.requestIdleCallback === 'function') {
        return w.requestIdleCallback(cb, opts);
      }
      return window.setTimeout(cb, Math.min(opts?.timeout ?? 800, 350));
    },
    cancelIdle: (handle) => {
      if (typeof w.cancelIdleCallback === 'function') {
        w.cancelIdleCallback(handle);
        return;
      }
      window.clearTimeout(handle);
    },
    setTimeout: (cb, ms) => window.setTimeout(cb, ms),
    clearTimeout: (handle) => window.clearTimeout(handle),
  };
}

/**
 * Extracts `:id` from `/caminhoes/:id` routes, ignoring catalog/query routes.
 */
export function extractDetailTruckIdFromRoute(route: string): string | null {
  if (!route) return null;
  const cleanPath = route.split('?')[0].split('#')[0];
  if (!cleanPath.startsWith('/caminhoes/')) return null;
  const segments = cleanPath.split('/').filter(Boolean);
  if (segments.length !== 2 || segments[0] !== 'caminhoes') return null;
  const id = decodeURIComponent(segments[1] || '').trim();
  return id || null;
}

/**
 * Selects the best listing candidate to pre-instantiate offscreen in Suspense:
 * 1. Explicit hovered/focused truck ID if approved & active;
 * 2. Otherwise the first featured approved truck;
 * 3. Otherwise the first approved non-sold truck.
 */
export function selectPrerenderCandidateTruck(
  trucks: readonly TruckItem[],
  preferredTruckId?: string | null
): TruckItem | null {
  if (!trucks || trucks.length === 0) return null;

  if (preferredTruckId) {
    const preferred = trucks.find(
      (t) => t.id === preferredTruckId && t.status_publicacao === 'aprovado' && !t.vendido
    );
    if (preferred) return preferred;
  }

  const featured = trucks.find(
    (t) => t.status_publicacao === 'aprovado' && !t.vendido && t.destaque
  );
  if (featured) return featured;

  return trucks.find((t) => t.status_publicacao === 'aprovado' && !t.vendido) ?? trucks[0] ?? null;
}

/**
 * Notifies the active Suspense pre-render boundary when a user hovers or focuses
 * a listing card so the exact target truck's gallery & specs warm before click.
 */
export function notifyDetailPrerenderCandidate(truckId: string | null): void {
  if (!truckId) return;
  lastHoveredTruckId = truckId;
  for (const listener of candidateListeners) {
    try {
      listener(truckId);
    } catch {
      // ignore subscriber errors
    }
  }
}

export function getLastDetailPrerenderCandidateId(): string | null {
  return lastHoveredTruckId;
}

export function subscribeDetailPrerenderCandidate(listener: CandidateListener): () => void {
  candidateListeners.add(listener);
  return () => {
    candidateListeners.delete(listener);
  };
}

/**
 * Preloads the critical detail page & gallery chunks so React.lazy resolves
 * synchronously from cache on transition.
 */
export function warmDetailCriticalModules(): Promise<void> {
  if (!criticalWarmPromise) {
    criticalWarmPromise = Promise.allSettled([
      import('../pages/DetailModalOrPage'),
      import('../components/DetailCriticalSections'),
      import('../components/ListingImageGallery'),
    ])
      .then(() => undefined)
      .catch(() => {
        criticalWarmPromise = null;
      });
  }
  return criticalWarmPromise;
}

/**
 * Preloads heavy secondary detail modals in a lower-priority idle wave.
 */
export function warmDetailSecondaryModals(): Promise<void> {
  if (!secondaryWarmPromise) {
    secondaryWarmPromise = Promise.allSettled([
      import('../components/FinancingSimulatorModal'),
      import('../components/SmartShareModal'),
      import('../components/TruckDatasheetModal'),
      import('../components/TruckOpenGraphCardGenerator'),
      import('../components/EditTruckModal'),
    ])
      .then(() => undefined)
      .catch(() => {
        secondaryWarmPromise = null;
      });
  }
  return secondaryWarmPromise;
}

/**
 * Schedules offscreen Suspense component pre-rendering of critical detail parts
 * inside `requestIdleCallback` right after initial load settles.
 */
export function scheduleDetailComponentPrerender(
  options: DetailPrerenderScheduleOptions
): () => void {
  const {
    currentPath,
    hasTrucks,
    isConstrained = isConstrainedNetwork(),
    idleTimeoutMs = 1400,
    secondaryTimeoutMs = 2800,
    warmCriticalModules = warmDetailCriticalModules,
    warmSecondaryModules = warmDetailSecondaryModals,
    onCriticalReady,
  } = options;

  if (!hasTrucks || isConstrained) return () => {};
  const cleanPath = (currentPath || '/').split('?')[0];
  if (cleanPath.startsWith('/caminhoes/')) return () => {};

  const scheduler = options.scheduler ?? createBrowserIdleScheduler();
  if (!scheduler) return () => {};

  let cancelled = false;
  let criticalHandle: number | null = null;
  let secondaryTimer: number | null = null;
  let secondaryHandle: number | null = null;

  criticalHandle = scheduler.requestIdle(
    () => {
      criticalHandle = null;
      if (cancelled) return;
      void Promise.resolve(warmCriticalModules()).then(() => {
        if (cancelled) return;
        onCriticalReady();

        secondaryTimer = scheduler.setTimeout(() => {
          secondaryTimer = null;
          if (cancelled) return;
          secondaryHandle = scheduler.requestIdle(
            () => {
              secondaryHandle = null;
              if (cancelled) return;
              void warmSecondaryModules();
            },
            { timeout: secondaryTimeoutMs }
          );
        }, 450);
      });
    },
    { timeout: idleTimeoutMs }
  );

  return () => {
    cancelled = true;
    if (criticalHandle !== null) {
      scheduler.cancelIdle(criticalHandle);
      criticalHandle = null;
    }
    if (secondaryTimer !== null) {
      scheduler.clearTimeout(secondaryTimer);
      secondaryTimer = null;
    }
    if (secondaryHandle !== null) {
      scheduler.cancelIdle(secondaryHandle);
      secondaryHandle = null;
    }
  };
}

export function __resetDetailPrerenderStateForTests(): void {
  candidateListeners.clear();
  lastHoveredTruckId = null;
  criticalWarmPromise = null;
  secondaryWarmPromise = null;
}
