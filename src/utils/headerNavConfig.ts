export type HeaderIconKey =
  | 'home'
  | 'truck'
  | 'store'
  | 'login'
  | 'signup'
  | 'clock'
  | 'messages'
  | 'notifications'
  | 'favorites'
  | 'admin'
  | 'panel'
  | 'publish'
  | 'plans'
  | 'map'
  | 'freight';

export type BadgeTone = 'amber' | 'emerald' | 'red';

export interface HeaderNavItem {
  id: string;
  label: string;
  tooltip: string;
  path: string;
  prefetchPath?: string;
  iconKey: HeaderIconKey;
  iconOnly: boolean;
  active: boolean;
  gold?: boolean;
  badgeCount?: number;
  badgeTone?: BadgeTone;
  badgeTestId?: string;
  testId?: string;
}

export interface HeaderNavInput {
  activeRoute: string;
  isAuthenticated: boolean;
  canAccessAdmin: boolean;
  canUseFavorites: boolean;
  canPublishListings: boolean;
  unreadMessagesCount: number;
  unreadNotificationsCount: number;
  favoritesCount: number;
  unreadPriceAlertsCount: number;
}

export function formatBadgeCount(count?: number): string | null {
  if (!count || count <= 0) return null;
  return count > 99 ? '99+' : String(count);
}

export function getUserInitials(name?: string | null): string {
  const cleaned = (name || '').trim();
  if (!cleaned) return 'US';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function getCompactCtaLabel(
  canPublishListings: boolean,
  isAuthenticated: boolean,
  fallbackLabel?: string
): string {
  if (canPublishListings) return 'Anunciar';
  if (!isAuthenticated) return 'Criar Conta';
  return fallbackLabel || 'Ver Estoque';
}

export function resolveActiveNavFlags(activeRoute: string) {
  const raw = activeRoute || '/';
  const cleanRoute = raw.split('?')[0] || '/';
  const queryStr = raw.includes('?') ? raw.split('?')[1] : '';
  const queryParams = new URLSearchParams(queryStr);
  const panelTabParam = (queryParams.get('aba') || '').toLowerCase();

  const isHome = cleanRoute === '/';
  const isCatalog = cleanRoute === '/caminhoes';
  const isPartners = cleanRoute === '/parcerias/revendas';
  const isPublish = cleanRoute === '/anunciar';
  const isFavorites = cleanRoute === '/painel/favoritos';
  const isMessages = cleanRoute === '/painel/mensagens';
  const isNotifications = cleanRoute === '/painel' && panelTabParam === 'notificacoes';
  const isRecentListings =
    (cleanRoute === '/caminhoes' && queryParams.get('sort') === 'recente') ||
    (cleanRoute === '/painel' && panelTabParam === 'ultimos');
  const isLogin = cleanRoute === '/login';
  const isRegister = cleanRoute === '/cadastro';
  const isPlans = cleanRoute === '/planos';
  const isMap = cleanRoute === '/mapa';
  const isFreight = cleanRoute === '/frete' || cleanRoute === '/calculadora-frete';
  const isPanel =
    cleanRoute.startsWith('/painel') &&
    !isFavorites &&
    !isMessages &&
    !isNotifications;
  const isAdmin = cleanRoute.startsWith('/admin');

  return {
    cleanRoute,
    isHome,
    isCatalog,
    isPartners,
    isPublish,
    isFavorites,
    isMessages,
    isNotifications,
    isRecentListings,
    isLogin,
    isRegister,
    isPlans,
    isMap,
    isFreight,
    isPanel,
    isAdmin,
  };
}

export function resolveDesktopHeaderItems(input: HeaderNavInput): HeaderNavItem[] {
  const flags = resolveActiveNavFlags(input.activeRoute);

  if (!input.isAuthenticated) {
    return [
      {
        id: 'home',
        label: 'Início',
        tooltip: 'Ir para a página inicial',
        path: '/',
        iconKey: 'home',
        iconOnly: false,
        active: flags.isHome,
      },
      {
        id: 'catalog',
        label: 'Anúncios',
        tooltip: 'Explorar estoque de veículos',
        path: '/caminhoes',
        prefetchPath: '/caminhoes',
        iconKey: 'truck',
        iconOnly: false,
        active: flags.isCatalog,
        testId: 'nav-estoque',
      },
      {
        id: 'partners',
        label: 'Revendas',
        tooltip: 'Ver revendas e lojas parceiras',
        path: '/parcerias/revendas',
        prefetchPath: '/parcerias/revendas',
        iconKey: 'store',
        iconOnly: false,
        active: flags.isPartners,
        testId: 'nav-revendas',
      },
      {
        id: 'freight',
        label: 'Frete',
        tooltip: 'Calculadora de frete, rota e pedágio em tempo real',
        path: '/frete',
        prefetchPath: '/frete',
        iconKey: 'freight',
        iconOnly: false,
        active: flags.isFreight,
        testId: 'nav-frete',
      },
      {
        id: 'login',
        label: 'Entrar',
        tooltip: 'Acessar sua conta',
        path: '/login',
        prefetchPath: '/login',
        iconKey: 'login',
        iconOnly: false,
        active: flags.isLogin,
        testId: 'nav-entrar',
      },
    ];
  }

  const items: HeaderNavItem[] = [
    {
      id: 'home',
      label: 'Início',
      tooltip: 'Página inicial do site',
      path: '/',
      iconKey: 'home',
      iconOnly: false,
      active: flags.isHome,
    },
    {
      id: 'recent',
      label: 'Últimos',
      tooltip: 'Últimos anúncios publicados',
      path: '/caminhoes?sort=recente',
      prefetchPath: '/caminhoes',
      iconKey: 'clock',
      iconOnly: false,
      active: flags.isRecentListings || flags.isCatalog,
      testId: 'nav-ultimos-anuncios',
    },
    {
      id: 'freight',
      label: 'Frete',
      tooltip: 'Calculadora de frete, rota e pedágio em tempo real',
      path: '/frete',
      prefetchPath: '/frete',
      iconKey: 'freight',
      iconOnly: false,
      active: flags.isFreight,
      testId: 'nav-frete',
    },
    {
      id: 'messages',
      label: 'Mensagens',
      tooltip:
        input.unreadMessagesCount > 0
          ? `Mensagens (${input.unreadMessagesCount} não lida${input.unreadMessagesCount > 1 ? 's' : ''})`
          : 'Mensagens e chat',
      path: '/painel/mensagens',
      prefetchPath: '/painel/mensagens',
      iconKey: 'messages',
      iconOnly: true,
      active: flags.isMessages,
      badgeCount: input.unreadMessagesCount,
      badgeTone: 'amber',
      badgeTestId: 'header-messages-badge',
      testId: 'nav-mensagens',
    },
    {
      id: 'notifications',
      label: 'Notificações',
      tooltip:
        input.unreadNotificationsCount > 0
          ? `Notificações (${input.unreadNotificationsCount} não lida${input.unreadNotificationsCount > 1 ? 's' : ''})`
          : 'Central de notificações',
      path: '/painel?aba=notificacoes',
      prefetchPath: '/painel',
      iconKey: 'notifications',
      iconOnly: true,
      active: flags.isNotifications,
      badgeCount: input.unreadNotificationsCount,
      badgeTone: 'emerald',
      badgeTestId: 'header-notifications-badge',
      testId: 'nav-notificacoes',
    },
  ];

  if (input.canUseFavorites) {
    items.push({
      id: 'favorites',
      label: 'Favoritos',
      tooltip:
        input.favoritesCount > 0
          ? `Favoritos (${input.favoritesCount} salvo${input.favoritesCount > 1 ? 's' : ''})`
          : 'Veículos favoritos',
      path: '/painel/favoritos',
      prefetchPath: '/painel/favoritos',
      iconKey: 'favorites',
      iconOnly: true,
      active: flags.isFavorites,
      badgeCount: input.favoritesCount,
      badgeTone: 'red',
      testId: 'nav-favoritos',
    });
  }

  if (input.canAccessAdmin) {
    items.push({
      id: 'admin',
      label: 'Admin',
      tooltip: 'Console administrativo',
      path: '/admin',
      prefetchPath: '/admin',
      iconKey: 'admin',
      iconOnly: false,
      active: flags.isAdmin || flags.isPanel,
      gold: true,
      badgeCount: input.unreadPriceAlertsCount,
      badgeTone: 'emerald',
      badgeTestId: 'header-price-alerts-badge',
      testId: 'nav-admin',
    });
  } else {
    items.push({
      id: 'panel',
      label: 'Painel',
      tooltip: 'Meu painel de conta',
      path: '/painel',
      prefetchPath: '/painel',
      iconKey: 'panel',
      iconOnly: false,
      active: flags.isPanel,
      badgeCount: input.unreadPriceAlertsCount,
      badgeTone: 'emerald',
      badgeTestId: 'header-price-alerts-badge',
      testId: 'nav-painel',
    });
  }

  return items;
}

export function resolveMobileDrawerItems(input: HeaderNavInput): HeaderNavItem[] {
  const flags = resolveActiveNavFlags(input.activeRoute);
  const items: HeaderNavItem[] = [
    {
      id: 'mobile-home',
      label: 'Início',
      tooltip: 'Página inicial',
      path: '/',
      iconKey: 'home',
      iconOnly: false,
      active: flags.isHome,
    },
    {
      id: 'mobile-catalog',
      label: input.isAuthenticated ? 'Últimos Anúncios' : 'Anúncios',
      tooltip: 'Catálogo de veículos',
      path: input.isAuthenticated ? '/caminhoes?sort=recente' : '/caminhoes',
      iconKey: input.isAuthenticated ? 'clock' : 'truck',
      iconOnly: false,
      active: flags.isCatalog || flags.isRecentListings,
    },
  ];

  if (input.isAuthenticated) {
    items.push(
      {
        id: 'mobile-messages',
        label: 'Mensagens',
        tooltip: 'Mensagens internas',
        path: '/painel/mensagens',
        iconKey: 'messages',
        iconOnly: false,
        active: flags.isMessages,
        badgeCount: input.unreadMessagesCount,
        badgeTone: 'amber',
      },
      {
        id: 'mobile-notifications',
        label: 'Notificações',
        tooltip: 'Alertas e avisos',
        path: '/painel?aba=notificacoes',
        iconKey: 'notifications',
        iconOnly: false,
        active: flags.isNotifications,
        badgeCount: input.unreadNotificationsCount,
        badgeTone: 'emerald',
      }
    );

    if (input.canUseFavorites) {
      items.push({
        id: 'mobile-favorites',
        label: 'Favoritos',
        tooltip: 'Anúncios favoritados',
        path: '/painel/favoritos',
        iconKey: 'favorites',
        iconOnly: false,
        active: flags.isFavorites,
        badgeCount: input.favoritesCount,
        badgeTone: 'red',
      });
    }

    if (!input.canAccessAdmin) {
      items.push({
        id: 'mobile-panel',
        label: 'Meu Painel',
        tooltip: 'Painel da conta',
        path: '/painel',
        iconKey: 'panel',
        iconOnly: false,
        active: flags.isPanel,
        badgeCount: input.unreadPriceAlertsCount,
        badgeTone: 'emerald',
      });
    }
  } else {
    items.push({
      id: 'mobile-login',
      label: 'Entrar',
      tooltip: 'Fazer login',
      path: '/login',
      iconKey: 'login',
      iconOnly: false,
      active: flags.isLogin,
    });
  }

  items.push(
    {
      id: 'mobile-partners',
      label: 'Revendas',
      tooltip: 'Revendas parceiras',
      path: '/parcerias/revendas',
      iconKey: 'store',
      iconOnly: false,
      active: flags.isPartners,
    },
    {
      id: 'mobile-plans',
      label: 'Planos',
      tooltip: 'Planos e pacotes',
      path: '/planos',
      iconKey: 'plans',
      iconOnly: false,
      active: flags.isPlans,
    },
    {
      id: 'mobile-freight',
      label: 'Calculadora de Frete',
      tooltip: 'Calcular rota, pedágio em tempo real e consumo',
      path: '/frete',
      iconKey: 'freight',
      iconOnly: false,
      active: flags.isFreight,
    },
    {
      id: 'mobile-map',
      label: 'Mapa',
      tooltip: 'Mapa por estado',
      path: '/mapa',
      iconKey: 'map',
      iconOnly: false,
      active: flags.isMap,
    }
  );

  return items;
}
