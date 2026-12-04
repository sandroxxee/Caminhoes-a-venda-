import { getRoutePath } from './navigationHistory';

export interface CategoryNavbarVisibilityInput {
  pathname: string;
  isAuthenticated: boolean;
  canAccessAdmin: boolean;
  categoriesExpanded?: boolean;
}

export interface MainMenuAction {
  route: string;
  label: string;
  contextHint?: string;
  ariaLabel: string;
  roleContext: 'admin' | 'panel' | 'site';
  isPrimaryHub: boolean;
}

export interface SecondarySiteAction {
  route: string;
  label: string;
  ariaLabel: string;
}

export interface WorkspaceBarActions {
  primary: MainMenuAction;
  siteShortcut: SecondarySiteAction | null;
  canToggleCategories: boolean;
}

const PUBLIC_CATALOG_EXACT_ROUTES = new Set<string>([
  '/caminhoes',
  '/carretas',
  '/implementos',
  '/maquinas',
  '/pecas',
  '/mapa',
  '/parcerias/revendas',
]);

const WORKSPACE_ROUTE_PREFIXES = [
  '/admin',
  '/painel',
  '/anunciar',
  '/animar-video',
  '/estudio-artes',
  '/artes-reels',
  '/laboratorio-ia',
  '/login',
  '/cadastro',
] as const;

export function isPublicCatalogRoute(route: string): boolean {
  const path = getRoutePath(route);
  if (PUBLIC_CATALOG_EXACT_ROUTES.has(path)) {
    return true;
  }
  return path.startsWith('/caminhoes/');
}

export function isWorkspaceRoute(route: string): boolean {
  const path = getRoutePath(route);
  return WORKSPACE_ROUTE_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`)
  );
}

/**
 * Determines whether the horizontal 3D category bar (<Navbar />) should render.
 *
 * Rules for vertical space optimization:
 * - Never renders on Home ('/'), which already presents its own category entry points.
 * - Never renders on workspace, admin, panel, publish, or auth routes.
 * - When authenticated (admin or logged-in user), stays hidden by default across all
 *   routes to maximize usable screen height, and only expands on explicit toggle while
 *   browsing public catalog pages.
 * - For logged-out visitors, renders only on public catalog discovery routes.
 */
export function shouldShowCategoryNavbar(input: CategoryNavbarVisibilityInput): boolean {
  const path = getRoutePath(input.pathname);
  if (path === '/' || isWorkspaceRoute(path)) {
    return false;
  }

  const isCatalog = isPublicCatalogRoute(path);
  if (!isCatalog) {
    return false;
  }

  if (input.isAuthenticated) {
    return Boolean(input.categoriesExpanded);
  }

  return true;
}

export function canToggleCategoryNavbar(input: {
  pathname: string;
  isAuthenticated: boolean;
}): boolean {
  const path = getRoutePath(input.pathname);
  if (!input.isAuthenticated || path === '/' || isWorkspaceRoute(path)) {
    return false;
  }
  return isPublicCatalogRoute(path);
}

/**
 * Resolves the recentering "Menu Principal" button and optional public-site link
 * for the slim workspace navigation bar.
 */
export function resolveWorkspaceBarActions(input: {
  pathname: string;
  isAuthenticated: boolean;
  canAccessAdmin: boolean;
}): WorkspaceBarActions {
  const path = getRoutePath(input.pathname);
  const canToggleCategories = canToggleCategoryNavbar({
    pathname: path,
    isAuthenticated: input.isAuthenticated,
  });

  if (input.isAuthenticated && input.canAccessAdmin) {
    if (path === '/admin') {
      return {
        primary: {
          route: '/',
          label: 'Site Público',
          ariaLabel: 'Ir para o Início do Site Público',
          roleContext: 'site',
          isPrimaryHub: false,
        },
        siteShortcut: null,
        canToggleCategories,
      };
    }

    return {
      primary: {
        route: '/admin',
        label: 'Menu Principal',
        contextHint: 'Admin',
        ariaLabel: 'Voltar ao Menu Principal do Admin',
        roleContext: 'admin',
        isPrimaryHub: true,
      },
      siteShortcut: {
        route: '/',
        label: 'Site',
        ariaLabel: 'Ir para o Início do Site',
      },
      canToggleCategories,
    };
  }

  if (input.isAuthenticated) {
    if (path === '/painel') {
      return {
        primary: {
          route: '/',
          label: 'Início',
          ariaLabel: 'Ir para o Início do Site',
          roleContext: 'site',
          isPrimaryHub: false,
        },
        siteShortcut: null,
        canToggleCategories,
      };
    }

    return {
      primary: {
        route: '/painel',
        label: 'Menu Principal',
        contextHint: 'Painel',
        ariaLabel: 'Voltar ao Menu Principal (Meu Painel)',
        roleContext: 'panel',
        isPrimaryHub: true,
      },
      siteShortcut: {
        route: '/',
        label: 'Início',
        ariaLabel: 'Ir para o Início do Site',
      },
      canToggleCategories,
    };
  }

  return {
    primary: {
      route: '/',
      label: 'Menu Principal',
      ariaLabel: 'Voltar ao Menu Principal (Início)',
      roleContext: 'site',
      isPrimaryHub: false,
    },
    siteShortcut: null,
    canToggleCategories: false,
  };
}
