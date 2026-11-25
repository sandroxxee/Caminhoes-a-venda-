import { resolveRoutePrefetchKey, RouteChunkKey } from './performanceUtils';

/**
 * Single registry of dynamic route chunk loaders shared between React.lazy and
 * hover/focus/idle prefetching so navigation feels instantaneous with zero spinner flash.
 */
export const routeLoaders = {
  listings: () => import('../pages/ListingsPage'),
  detail: () => import('../pages/DetailModalOrPage'),
  publish: () => import('../pages/PublishPage'),
  'video-studio': () => import('../pages/VideoStudioPage'),
  planos: () => import('../pages/PlanosPage'),
  map: () => import('../pages/MapPage'),
  partners: () => import('../pages/PartnerDirectoryPage'),
  login: () => import('../pages/LoginPage'),
  register: () => import('../pages/RegisterPage'),
  panel: () => import('../pages/PanelPage'),
  'panel-anuncios': () => import('../pages/PanelAnunciosPage'),
  'panel-artes': () => import('../pages/PanelCreativeStudioPage'),
  'panel-mensagens': () => import('../pages/PanelMensagensPage'),
  'panel-favoritos': () => import('../pages/PanelFavoritosPage'),
  admin: () => import('../pages/AdminDashboard'),
  'admin-pendentes': () => import('../pages/AdminPendentes'),
  'admin-assistente': () => import('../pages/AdminAssistente'),
  'admin-desenvolvedor': () => import('../pages/AdminDesenvolvedor'),
  'admin-divulgacao': () => import('../pages/AdminDivulgacao'),
  'admin-publicidade': () => import('../pages/AdminPublicidade'),
  'admin-carta-avaliacao': () => import('../pages/AdminCartaAvaliacao'),
  'admin-guia-video': () => import('../pages/AdminVideoGuide'),
  'admin-tools': () => import('../pages/AdminToolsPages'),
  institutional: () => import('../pages/InstitutionalPage'),
} as const;

const prefetchedChunks = new Set<RouteChunkKey>();

export function prefetchChunkByKey(key: RouteChunkKey | null): void {
  if (!key || prefetchedChunks.has(key)) return;
  prefetchedChunks.add(key);
  const loader = routeLoaders[key];
  if (loader) {
    loader().catch(() => {
      // Allow retry if transient network error occurs
      prefetchedChunks.delete(key);
    });
  }
}

export function prefetchRoute(route: string): void {
  prefetchChunkByKey(resolveRoutePrefetchKey(route));
}

/**
 * Gently warms the top-traffic routes during browser idle time after first paint,
 * without competing with critical hero media or initial rendering.
 */
export function scheduleIdleRoutePrefetch(): () => void {
  if (typeof window === 'undefined') return () => {};
  const hotChunks: RouteChunkKey[] = ['listings', 'detail', 'publish'];

  const run = () => {
    hotChunks.forEach((key) => prefetchChunkByKey(key));
  };

  if (typeof (window as any).requestIdleCallback === 'function') {
    const id = (window as any).requestIdleCallback(run, { timeout: 2500 });
    return () => (window as any).cancelIdleCallback(id);
  }
  const timer = window.setTimeout(run, 1500);
  return () => window.clearTimeout(timer);
}
