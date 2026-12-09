export type MobileNavIconKey =
  | 'home'
  | 'catalog'
  | 'search'
  | 'publish'
  | 'favorites'
  | 'account'
  | 'admin'
  | 'pending';

export type MobileNavActionType = 'route' | 'open-search' | 'open-admin-sheet';

export interface MobileBottomNavItem {
  id: string;
  label: string;
  icon: MobileNavIconKey;
  action: MobileNavActionType;
  route?: string;
  active: boolean;
  emphasis?: boolean;
  badgeCount?: number;
}

export interface MobileBottomNavContext {
  activeRoute: string;
  isAuthenticated: boolean;
  canAccessAdmin: boolean;
  canPublishListings: boolean;
  favoritesCount: number;
  pendingCount: number;
}

export const MOBILE_SEARCH_EVENT = 'cv-open-mobile-search';
export const MOBILE_ADMIN_SHEET_EVENT = 'cv-open-mobile-admin-sheet';
export const RECENT_MOBILE_SEARCHES_KEY = 'cv_recent_mobile_searches_v1';
const MAX_RECENT_SEARCHES = 6;

export const MOBILE_QUICK_CATEGORIES = [
  { label: 'Caminhões', route: '/caminhoes' },
  { label: 'Carretas', route: '/carretas' },
  { label: 'Implementos', route: '/implementos' },
  { label: 'Máquinas', route: '/maquinas' },
  { label: 'Peças', route: '/pecas' },
  { label: 'Revendas', route: '/parcerias/revendas' },
] as const;

export const MOBILE_QUICK_BRANDS = [
  'Scania',
  'Volvo',
  'Mercedes-Benz',
  'DAF',
  'Iveco',
  'Volkswagen',
  'Ford',
] as const;

function normalizePath(route: string): string {
  const path = String(route || '/').split('?')[0].replace(/\/+$/, '');
  return path || '/';
}

/**
 * Returns true on routes that provide their own dedicated sticky bottom bar
 * (e.g., vehicle detail conversion bar or public document signing) so we never
 * stack two fixed bottom bars on mobile.
 */
export function shouldShowMobileBottomNav(activeRoute: string): boolean {
  const path = normalizePath(activeRoute);
  if (path.startsWith('/caminhoes/')) return false;
  if (path.startsWith('/preencher-documento/')) return false;
  return true;
}

function isCatalogPath(path: string): boolean {
  return (
    path === '/caminhoes' ||
    path === '/carretas' ||
    path === '/implementos' ||
    path === '/maquinas' ||
    path === '/pecas'
  );
}

/**
 * Resolves the 5 thumb-zone items for the mobile-only bottom navigation bar,
 * tailored to the user's current role without altering desktop navigation.
 */
export function resolveMobileBottomNavItems(
  ctx: MobileBottomNavContext
): MobileBottomNavItem[] {
  const path = normalizePath(ctx.activeRoute);
  const inAdmin = path.startsWith('/admin');

  if (ctx.canAccessAdmin) {
    return [
      {
        id: 'home',
        label: 'Início',
        icon: 'home',
        action: 'route',
        route: '/',
        active: path === '/',
      },
      {
        id: 'catalog',
        label: 'Estoque',
        icon: 'catalog',
        action: 'route',
        route: '/caminhoes',
        active: isCatalogPath(path),
      },
      {
        id: 'pending',
        label: 'Pendentes',
        icon: 'pending',
        action: 'route',
        route: '/admin/pendentes',
        active: path === '/admin/pendentes',
        emphasis: true,
        badgeCount: ctx.pendingCount > 0 ? ctx.pendingCount : undefined,
      },
      {
        id: 'admin',
        label: inAdmin ? 'Módulos' : 'Admin',
        icon: 'admin',
        action: inAdmin ? 'open-admin-sheet' : 'route',
        route: '/admin',
        active: inAdmin && path !== '/admin/pendentes',
      },
      {
        id: 'search',
        label: 'Buscar',
        icon: 'search',
        action: 'open-search',
        active: false,
      },
    ];
  }

  if (ctx.canPublishListings) {
    return [
      {
        id: 'home',
        label: 'Início',
        icon: 'home',
        action: 'route',
        route: '/',
        active: path === '/',
      },
      {
        id: 'catalog',
        label: 'Estoque',
        icon: 'catalog',
        action: 'route',
        route: '/caminhoes',
        active: isCatalogPath(path),
      },
      {
        id: 'publish',
        label: 'Anunciar',
        icon: 'publish',
        action: 'route',
        route: '/anunciar',
        active: path === '/anunciar',
        emphasis: true,
      },
      {
        id: 'favorites',
        label: 'Favoritos',
        icon: 'favorites',
        action: 'route',
        route: '/painel/favoritos',
        active: path === '/painel/favoritos',
        badgeCount: ctx.favoritesCount > 0 ? ctx.favoritesCount : undefined,
      },
      {
        id: 'account',
        label: 'Painel',
        icon: 'account',
        action: 'route',
        route: '/painel',
        active: path.startsWith('/painel') && path !== '/painel/favoritos',
      },
    ];
  }

  return [
    {
      id: 'home',
      label: 'Início',
      icon: 'home',
      action: 'route',
      route: '/',
      active: path === '/',
    },
    {
      id: 'catalog',
      label: 'Estoque',
      icon: 'catalog',
      action: 'route',
      route: '/caminhoes',
      active: isCatalogPath(path),
    },
    {
      id: 'search',
      label: 'Buscar',
      icon: 'search',
      action: 'open-search',
      active: false,
      emphasis: true,
    },
    {
      id: 'favorites',
      label: 'Favoritos',
      icon: 'favorites',
      action: 'route',
      route: ctx.isAuthenticated ? '/painel/favoritos' : '/login',
      active: path === '/painel/favoritos',
      badgeCount: ctx.favoritesCount > 0 ? ctx.favoritesCount : undefined,
    },
    {
      id: 'account',
      label: ctx.isAuthenticated ? 'Painel' : 'Entrar',
      icon: 'account',
      action: 'route',
      route: ctx.isAuthenticated ? '/painel' : '/login',
      active: path === '/login' || path === '/cadastro' || (path.startsWith('/painel') && path !== '/painel/favoritos'),
    },
  ];
}

export interface StorageSubset {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}

function resolveStorage(storage?: StorageSubset | null): StorageSubset | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadRecentMobileSearches(storage?: StorageSubset | null): string[] {
  const store = resolveStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(RECENT_MOBILE_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter((item) => item.length >= 2)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

export function recordRecentMobileSearch(
  rawTerm: string,
  storage?: StorageSubset | null
): string[] {
  const clean = String(rawTerm || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const existing = loadRecentMobileSearches(storage);
  if (clean.length < 2) return existing;
  const deduped = [
    clean,
    ...existing.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
  ].slice(0, MAX_RECENT_SEARCHES);
  const store = resolveStorage(storage);
  if (store) {
    try {
      store.setItem(RECENT_MOBILE_SEARCHES_KEY, JSON.stringify(deduped));
    } catch {
      // Ignore storage quota errors
    }
  }
  return deduped;
}

export function clearRecentMobileSearches(storage?: StorageSubset | null): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    if (store.removeItem) {
      store.removeItem(RECENT_MOBILE_SEARCHES_KEY);
    } else {
      store.setItem(RECENT_MOBILE_SEARCHES_KEY, '[]');
    }
  } catch {
    // Ignore storage errors
  }
}

export interface CatalogFilterCountsInput {
  searchTerm: string;
  selectedCategory: string;
  selectedBrand: string;
  selectedState: string;
  selectedTraction: string;
  selectedTransmission: string;
  selectedRevendaId: string;
  minPrice: string;
  maxPrice: string;
  minYear: string;
  maxYear: string;
  abaixoFipeOnly: boolean;
  verificadoOnly: boolean;
}

export function countActiveCatalogFilters(input: CatalogFilterCountsInput): number {
  let count = 0;
  if (input.searchTerm.trim()) count += 1;
  if (input.selectedCategory && input.selectedCategory !== 'todos') count += 1;
  if (input.selectedBrand && input.selectedBrand !== 'todos') count += 1;
  if (input.selectedState && input.selectedState !== 'todos') count += 1;
  if (input.selectedTraction && input.selectedTraction !== 'todos') count += 1;
  if (input.selectedTransmission && input.selectedTransmission !== 'todos') count += 1;
  if (input.selectedRevendaId && input.selectedRevendaId !== 'todos') count += 1;
  if (input.minPrice.trim() || input.maxPrice.trim()) count += 1;
  if (input.minYear.trim() || input.maxYear.trim()) count += 1;
  if (input.abaixoFipeOnly) count += 1;
  if (input.verificadoOnly) count += 1;
  return count;
}
