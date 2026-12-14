export interface HistoryEntry {
  route: string;
  scrollY: number;
}

export interface NavigationHistoryState {
  entries: HistoryEntry[];
  index: number;
}

export interface RouteBreadcrumb {
  label: string;
  path: string;
}

export interface RouteMeta {
  label: string;
  parentPath: string | null;
  breadcrumbs: RouteBreadcrumb[];
}

export interface BackDestination {
  route: string;
  label: string;
  isHistoryBack: boolean;
}

export interface ForwardDestination {
  route: string;
  label: string;
}

export interface EdgeSwipeInput {
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  viewportWidth: number;
  canGoBack: boolean;
  canGoForward: boolean;
  edgeZonePx?: number;
  activationThresholdPx?: number;
  commitThresholdPx?: number;
}

export interface EdgeSwipeEvaluation {
  direction: 'back' | 'forward' | null;
  active: boolean;
  shouldCommit: boolean;
  progress: number;
  distancePx: number;
}

const MAX_HISTORY_ENTRIES = 60;

const CATEGORY_QUERY_LABELS: Record<string, string> = {
  caminhoes: 'Caminhões',
  carretas: 'Carretas',
  implementos: 'Implementos',
  maquinas: 'Máquinas Pesadas',
  pecas: 'Peças',
};

const INSTITUTIONAL_LABELS: Record<string, string> = {
  sobre: 'Sobre Nós',
  termos: 'Termos de Uso',
  privacidade: 'Privacidade e LGPD',
  seguranca: 'Dicas de Segurança',
  contato: 'Fale Conosco',
  faq: 'Perguntas Frequentes',
};

const STATIC_ROUTE_META: Record<string, { label: string; parentPath: string | null }> = {
  '/': { label: 'Início', parentPath: null },
  '/caminhoes': { label: 'Estoque', parentPath: '/' },
  '/carretas': { label: 'Carretas', parentPath: '/' },
  '/implementos': { label: 'Implementos', parentPath: '/' },
  '/maquinas': { label: 'Máquinas Pesadas', parentPath: '/' },
  '/pecas': { label: 'Peças', parentPath: '/' },
  '/anunciar': { label: 'Anunciar Veículo', parentPath: '/' },
  '/animar-video': { label: 'Estúdio Vídeo IA', parentPath: '/painel' },
  '/planos': { label: 'Planos', parentPath: '/' },
  '/admin/planos': { label: 'Planos & Assinaturas', parentPath: '/admin' },
  '/mapa': { label: 'Mapa por Estado', parentPath: '/' },
  '/frete': { label: 'Calculadora de Frete', parentPath: '/' },
  '/calculadora-frete': { label: 'Calculadora de Frete', parentPath: '/' },
  '/parcerias/revendas': { label: 'Revendas Parceiras', parentPath: '/' },
  '/admin/revendas': { label: 'Revendas & Lojas', parentPath: '/admin' },
  '/login': { label: 'Entrar', parentPath: '/' },
  '/cadastro': { label: 'Criar Conta', parentPath: '/' },
  '/painel': { label: 'Meu Painel', parentPath: '/' },
  '/painel/anuncios': { label: 'Meus Anúncios', parentPath: '/painel' },
  '/painel/artes': { label: 'Artes & Reels IA', parentPath: '/painel' },
  '/estudio-artes': { label: 'Artes & Reels IA', parentPath: '/painel' },
  '/artes-reels': { label: 'Artes & Reels IA', parentPath: '/painel' },
  '/painel/estudio-ia': { label: 'Laboratório IA', parentPath: '/painel' },
  '/laboratorio-ia': { label: 'Laboratório IA', parentPath: '/painel' },
  '/painel/divulgacao': { label: 'Divulgação', parentPath: '/painel' },
  '/painel/mensagens': { label: 'Mensagens', parentPath: '/painel' },
  '/painel/favoritos': { label: 'Favoritos', parentPath: '/painel' },
  '/admin': { label: 'Admin', parentPath: '/' },
  '/admin/pendentes': { label: 'Moderação Pendente', parentPath: '/admin' },
  '/admin/anuncios': { label: 'Todos os Anúncios', parentPath: '/admin' },
  '/admin/usuarios': { label: 'Gestão de Usuários', parentPath: '/admin' },
  '/admin/metricas': { label: 'Métricas Reais', parentPath: '/admin' },
  '/admin/aparencia': { label: 'Aparência', parentPath: '/admin' },
  '/admin/seguranca': { label: 'Segurança & Auditoria', parentPath: '/admin' },
  '/admin/assistente': { label: 'Assistente IA', parentPath: '/admin' },
  '/admin/desenvolvedor': { label: 'Painel Técnico', parentPath: '/admin' },
  '/admin/divulgacao': { label: 'Divulgação & Tráfego', parentPath: '/admin' },
  '/admin/publicidade': { label: 'Publicidade & AdSense', parentPath: '/admin' },
  '/admin/carta-avaliacao': { label: 'Carta de Avaliação', parentPath: '/admin' },
  '/admin/pdfs': { label: 'Central de PDFs', parentPath: '/admin' },
  '/admin/proposta-revendas': { label: 'Proposta Comercial Revendas', parentPath: '/admin' },
  '/admin/guia-video': { label: 'Guia de Vídeo', parentPath: '/admin' },
  '/admin/seo': { label: 'SEO, OpenGraph & Sitemap', parentPath: '/admin' },
};

export function normalizeRoute(route: string): string {
  const trimmed = (route || '/').trim();
  if (!trimmed) return '/';
  const withSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const [rawPath, rawQuery] = withSlash.split('?');
  const cleanPath = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : '/';
  return rawQuery ? `${cleanPath}?${rawQuery}` : cleanPath;
}

export function getRoutePath(route: string): string {
  return normalizeRoute(route).split('?')[0];
}

export function getRouteMeta(route: string): RouteMeta {
  const normalized = normalizeRoute(route);
  const [path, queryString] = normalized.split('?');

  if (path === '/') {
    return {
      label: 'Início',
      parentPath: null,
      breadcrumbs: [{ label: 'Início', path: '/' }],
    };
  }

  if (path.startsWith('/caminhoes/')) {
    return {
      label: 'Detalhes do Veículo',
      parentPath: '/caminhoes',
      breadcrumbs: [
        { label: 'Início', path: '/' },
        { label: 'Estoque', path: '/caminhoes' },
        { label: 'Detalhes do Veículo', path: normalized },
      ],
    };
  }

  if (path.startsWith('/institucional/')) {
    const slug = path.split('/')[2] || '';
    const label = INSTITUTIONAL_LABELS[slug] || 'Institucional';
    return {
      label,
      parentPath: '/',
      breadcrumbs: [
        { label: 'Início', path: '/' },
        { label, path },
      ],
    };
  }

  if (path === '/caminhoes' && queryString) {
    const params = new URLSearchParams(queryString);
    const cat = params.get('categoria')?.toLowerCase() || '';
    const estado = params.get('estado')?.toUpperCase() || '';
    const revenda = params.get('revenda') || '';

    if (cat && CATEGORY_QUERY_LABELS[cat]) {
      return {
        label: CATEGORY_QUERY_LABELS[cat],
        parentPath: '/',
        breadcrumbs: [
          { label: 'Início', path: '/' },
          { label: 'Estoque', path: '/caminhoes' },
          { label: CATEGORY_QUERY_LABELS[cat], path: normalized },
        ],
      };
    }

    if (revenda) {
      return {
        label: 'Estoque da Revenda',
        parentPath: '/parcerias/revendas',
        breadcrumbs: [
          { label: 'Início', path: '/' },
          { label: 'Revendas', path: '/parcerias/revendas' },
          { label: 'Estoque da Revenda', path: normalized },
        ],
      };
    }

    if (estado) {
      return {
        label: `Estoque em ${estado}`,
        parentPath: '/caminhoes',
        breadcrumbs: [
          { label: 'Início', path: '/' },
          { label: 'Estoque', path: '/caminhoes' },
          { label: estado, path: normalized },
        ],
      };
    }
  }

  const staticEntry = STATIC_ROUTE_META[path];
  if (staticEntry) {
    const chain: RouteBreadcrumb[] = [];
    let cursorPath: string | null = path;
    const visited = new Set<string>();
    while (cursorPath && !visited.has(cursorPath)) {
      visited.add(cursorPath);
      const item: { label: string; parentPath: string | null } | undefined =
        STATIC_ROUTE_META[cursorPath];
      if (!item) break;
      chain.unshift({ label: item.label, path: cursorPath });
      cursorPath = item.parentPath;
    }
    if (chain.length === 0 || chain[0].path !== '/') {
      chain.unshift({ label: 'Início', path: '/' });
    }
    return {
      label: staticEntry.label,
      parentPath: staticEntry.parentPath,
      breadcrumbs: chain,
    };
  }

  return {
    label: 'Página',
    parentPath: '/',
    breadcrumbs: [
      { label: 'Início', path: '/' },
      { label: 'Página', path },
    ],
  };
}

export function resolveFallbackParentRoute(route: string): string {
  const meta = getRouteMeta(route);
  return meta.parentPath || '/';
}

export function createInitialHistory(initialRoute: string): NavigationHistoryState {
  return {
    entries: [{ route: normalizeRoute(initialRoute), scrollY: 0 }],
    index: 0,
  };
}

export function pushHistoryRoute(
  state: NavigationHistoryState,
  nextRoute: string,
  currentScrollY = 0,
  options?: { replace?: boolean }
): NavigationHistoryState {
  const normalized = normalizeRoute(nextRoute);
  const current = state.entries[state.index];

  if (current && current.route === normalized) {
    return state;
  }

  const nextEntries = state.entries.slice(0, state.index + 1).map((entry, idx) =>
    idx === state.index
      ? { ...entry, scrollY: Math.max(0, Math.round(currentScrollY)) }
      : entry
  );

  if (options?.replace && nextEntries.length > 0) {
    nextEntries[nextEntries.length - 1] = { route: normalized, scrollY: 0 };
    return {
      entries: nextEntries,
      index: nextEntries.length - 1,
    };
  }

  nextEntries.push({ route: normalized, scrollY: 0 });
  if (nextEntries.length > MAX_HISTORY_ENTRIES) {
    const overflow = nextEntries.length - MAX_HISTORY_ENTRIES;
    return {
      entries: nextEntries.slice(overflow),
      index: MAX_HISTORY_ENTRIES - 1,
    };
  }

  return {
    entries: nextEntries,
    index: nextEntries.length - 1,
  };
}

export function syncPopStateRoute(
  state: NavigationHistoryState,
  poppedRoute: string,
  currentScrollY = 0,
  browserHistoryIndex?: number | null
): { state: NavigationHistoryState; restoreScrollY: number } {
  const normalized = normalizeRoute(poppedRoute);
  const entriesWithCurrentScroll = state.entries.map((entry, idx) =>
    idx === state.index
      ? { ...entry, scrollY: Math.max(0, Math.round(currentScrollY)) }
      : entry
  );

  if (
    typeof browserHistoryIndex === 'number' &&
    Number.isInteger(browserHistoryIndex) &&
    browserHistoryIndex >= 0 &&
    browserHistoryIndex < entriesWithCurrentScroll.length &&
    entriesWithCurrentScroll[browserHistoryIndex].route === normalized
  ) {
    return {
      state: { entries: entriesWithCurrentScroll, index: browserHistoryIndex },
      restoreScrollY: entriesWithCurrentScroll[browserHistoryIndex].scrollY,
    };
  }

  if (
    state.index > 0 &&
    entriesWithCurrentScroll[state.index - 1].route === normalized
  ) {
    const nextIndex = state.index - 1;
    return {
      state: { entries: entriesWithCurrentScroll, index: nextIndex },
      restoreScrollY: entriesWithCurrentScroll[nextIndex].scrollY,
    };
  }

  if (
    state.index + 1 < entriesWithCurrentScroll.length &&
    entriesWithCurrentScroll[state.index + 1].route === normalized
  ) {
    const nextIndex = state.index + 1;
    return {
      state: { entries: entriesWithCurrentScroll, index: nextIndex },
      restoreScrollY: entriesWithCurrentScroll[nextIndex].scrollY,
    };
  }

  const nextState = pushHistoryRoute(
    { entries: entriesWithCurrentScroll, index: state.index },
    normalized,
    currentScrollY
  );
  return { state: nextState, restoreScrollY: 0 };
}

export function getBackDestination(state: NavigationHistoryState): BackDestination | null {
  const current = state.entries[state.index];
  if (!current) return null;

  if (state.index > 0) {
    const previous = state.entries[state.index - 1];
    return {
      route: previous.route,
      label: getRouteMeta(previous.route).label,
      isHistoryBack: true,
    };
  }

  const currentPath = getRoutePath(current.route);
  if (currentPath === '/') {
    return null;
  }

  const fallbackRoute = resolveFallbackParentRoute(current.route);
  return {
    route: fallbackRoute,
    label: getRouteMeta(fallbackRoute).label,
    isHistoryBack: false,
  };
}

export function getForwardDestination(state: NavigationHistoryState): ForwardDestination | null {
  if (state.index + 1 >= state.entries.length) {
    return null;
  }
  const next = state.entries[state.index + 1];
  return {
    route: next.route,
    label: getRouteMeta(next.route).label,
  };
}

export function evaluateEdgeSwipe(input: EdgeSwipeInput): EdgeSwipeEvaluation {
  const edgeZonePx = input.edgeZonePx ?? 48;
  const activationThresholdPx = input.activationThresholdPx ?? 16;
  const commitThresholdPx = input.commitThresholdPx ?? 80;

  const dx = input.currentX - input.startX;
  const dy = input.currentY - input.startY;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  const startedOnLeftEdge = input.startX <= edgeZonePx;
  const startedOnRightEdge = input.startX >= Math.max(0, input.viewportWidth - edgeZonePx);

  let direction: 'back' | 'forward' | null = null;
  if (startedOnLeftEdge && dx > 0 && input.canGoBack) {
    direction = 'back';
  } else if (startedOnRightEdge && dx < 0 && input.canGoForward) {
    direction = 'forward';
  }

  if (!direction) {
    return {
      direction: null,
      active: false,
      shouldCommit: false,
      progress: 0,
      distancePx: 0,
    };
  }

  const isHorizontalDominant = absDx > absDy * 1.45;
  const active = isHorizontalDominant && absDx >= activationThresholdPx;
  const progress = active ? Math.min(1, absDx / commitThresholdPx) : 0;

  return {
    direction,
    active,
    shouldCommit: active && absDx >= commitThresholdPx,
    progress,
    distancePx: absDx,
  };
}

export function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof HTMLElement === 'undefined') return false;
  const el = target instanceof HTMLElement ? target : null;
  if (!el) return false;
  const tag = el.tagName.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'CANVAS') {
    return true;
  }
  if (el.isContentEditable) return true;
  if (el.closest('input, textarea, select, canvas, [contenteditable="true"], [role="slider"]')) {
    return true;
  }
  return false;
}

export function shouldIgnoreSwipeTarget(target: EventTarget | null): boolean {
  if (isEditableElement(target)) return true;
  if (!target || typeof HTMLElement === 'undefined') return false;
  let el: HTMLElement | null = target instanceof HTMLElement ? target : null;

  while (el && el !== document.body) {
    if (
      el.dataset?.noSwipeNav === 'true' ||
      el.getAttribute('role') === 'dialog' ||
      el.getAttribute('aria-modal') === 'true'
    ) {
      return true;
    }

    if (typeof window !== 'undefined' && el.scrollWidth > el.clientWidth + 4) {
      const style = window.getComputedStyle(el);
      if (style.overflowX === 'auto' || style.overflowX === 'scroll') {
        return true;
      }
    }
    el = el.parentElement;
  }

  return false;
}
