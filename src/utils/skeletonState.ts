export type RouteSkeletonVariant = 'listings' | 'detail' | 'default';

const LISTING_SKELETON_PATHS = new Set<string>([
  '/caminhoes',
  '/carretas',
  '/implementos',
  '/maquinas',
  '/pecas',
  '/painel/favoritos',
  '/painel/anuncios',
]);

/**
 * Resolves which structural skeleton should be shown while loading a lazy route.
 */
export function resolveRouteSkeletonVariant(routeOrPath: string): RouteSkeletonVariant {
  if (!routeOrPath) return 'default';
  const cleanPath = routeOrPath.split('?')[0].replace(/\/+$/, '') || '/';
  if (cleanPath.startsWith('/caminhoes/')) {
    return 'detail';
  }
  if (LISTING_SKELETON_PATHS.has(cleanPath)) {
    return 'listings';
  }
  return 'default';
}

export interface DeferredFilterPair {
  live: string;
  deferred: string;
}

/**
 * Returns true when any text/numeric filter is still settling via useDeferredValue.
 */
export function hasPendingDeferredFilters(pairs: readonly DeferredFilterPair[]): boolean {
  for (let i = 0; i < pairs.length; i++) {
    if (pairs[i].live !== pairs[i].deferred) {
      return true;
    }
  }
  return false;
}

/**
 * Clamps how many skeleton cards to render in listing grids for balanced layout.
 */
export function getSkeletonCardCount(
  preferredCount = 6,
  minCount = 3,
  maxCount = 9
): number {
  if (!Number.isFinite(preferredCount)) return 6;
  const rounded = Math.round(preferredCount);
  if (rounded < minCount) return minCount;
  if (rounded > maxCount) return maxCount;
  return rounded;
}

export type DetailViewState = 'skeleton' | 'not-found' | 'ready';

export interface DetailLoadingInput {
  isLoading?: boolean;
  truckPresent: boolean;
}

/**
 * Determines whether DetailPage should render its skeleton, empty fallback, or content.
 */
export function resolveDetailLoadingState(input: DetailLoadingInput): DetailViewState {
  if (input.isLoading) return 'skeleton';
  if (!input.truckPresent) return 'not-found';
  return 'ready';
}
