import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Clock,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  DynamicSiteIcon,
  Icon3DCaminhoes,
  Icon3DCarretas,
  Icon3DImplementos,
  Icon3DMaquinas,
  Icon3DPecas,
  Icon3DStore,
} from './Icons3D';
import { useApp } from '../context/AppContext';
import { resolveMobileNavIconToSiteIconKey } from '../utils/siteIconEngine';
import {
  ADMIN_GROUPS,
  getAdminRoutesByGroup,
  normalizeAdminPath,
} from '../utils/adminNavigation';
import {
  MOBILE_ADMIN_SHEET_EVENT,
  MOBILE_QUICK_BRANDS,
  MOBILE_QUICK_CATEGORIES,
  MOBILE_SEARCH_EVENT,
  clearRecentMobileSearches,
  loadRecentMobileSearches,
  recordRecentMobileSearch,
  resolveMobileBottomNavItems,
  shouldShowMobileBottomNav,
  type MobileBottomNavItem,
  type MobileNavIconKey,
} from '../utils/mobileNavigation';

function renderTabIcon(key: MobileNavIconKey, active: boolean, emphasis?: boolean) {
  const mappedKey = resolveMobileNavIconToSiteIconKey(key);
  const effectiveKey =
    mappedKey === 'favoritos' && !active ? 'detail-heart-idle' : mappedKey;
  return (
    <span className="icon-3d-stage shrink-0">
      <DynamicSiteIcon
        iconKey={effectiveKey}
        className={emphasis ? 'w-[26px] h-[26px]' : 'w-6 h-6'}
      />
    </span>
  );
}

export const MobileBottomNav: React.FC = memo(() => {
  const {
    activeRoute,
    permissions,
    favorites,
    trucks,
    navigate,
    prefetch,
  } = useApp();

  const [searchOpen, setSearchOpen] = useState(false);
  const [adminSheetOpen, setAdminSheetOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    loadRecentMobileSearches()
  );
  const [showScrollTop, setShowScrollTop] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const showBottomBar = shouldShowMobileBottomNav(activeRoute);
  const currentAdminPath = normalizeAdminPath(activeRoute);

  const pendingCount = useMemo(
    () => trucks.filter((t) => t.status_publicacao === 'pendente').length,
    [trucks]
  );

  const items = useMemo(
    () =>
      resolveMobileBottomNavItems({
        activeRoute,
        isAuthenticated: permissions.isAuthenticated,
        canAccessAdmin: permissions.canAccessAdmin,
        canPublishListings: permissions.canPublishListings,
        favoritesCount: favorites.length,
        pendingCount,
      }),
    [
      activeRoute,
      permissions.isAuthenticated,
      permissions.canAccessAdmin,
      permissions.canPublishListings,
      favorites.length,
      pendingCount,
    ]
  );

  // Listen for external triggers from Header mobile search icon & AdminWorkspaceBar mobile trigger
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOpenSearch = () => {
      setAdminSheetOpen(false);
      setRecentSearches(loadRecentMobileSearches());
      setSearchOpen(true);
    };
    const onOpenAdmin = () => {
      setSearchOpen(false);
      setAdminSheetOpen(true);
    };
    window.addEventListener(MOBILE_SEARCH_EVENT, onOpenSearch);
    window.addEventListener(MOBILE_ADMIN_SHEET_EVENT, onOpenAdmin);
    return () => {
      window.removeEventListener(MOBILE_SEARCH_EVENT, onOpenSearch);
      window.removeEventListener(MOBILE_ADMIN_SHEET_EVENT, onOpenAdmin);
    };
  }, []);

  // Auto-focus search input when overlay opens & close sheets on Escape
  useEffect(() => {
    if (!searchOpen && !adminSheetOpen) return;
    if (searchOpen) {
      const t = window.setTimeout(() => searchInputRef.current?.focus(), 60);
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setSearchOpen(false);
      };
      window.addEventListener('keydown', onKey);
      return () => {
        window.clearTimeout(t);
        window.removeEventListener('keydown', onKey);
      };
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAdminSheetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, adminSheetOpen]);

  // Passive scroll listener for the mobile Scroll-to-Top button
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        setShowScrollTop(window.scrollY > 560);
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close mobile sheets on route change
  useEffect(() => {
    setSearchOpen(false);
    setAdminSheetOpen(false);
  }, [activeRoute]);

  const liveMatches = useMemo(() => {
    const clean = query.trim().toLowerCase();
    if (clean.length < 2) return [];
    return trucks
      .filter((t) => t.status_publicacao === 'aprovado' && !t.vendido)
      .filter((t) => {
        const hay = `${t.titulo} ${t.marca} ${t.modelo} ${t.cidade} ${t.estado}`.toLowerCase();
        return hay.includes(clean);
      })
      .slice(0, 5);
  }, [query, trucks]);

  const submitSearch = useCallback(
    (term: string) => {
      const clean = term.trim();
      setSearchOpen(false);
      if (!clean) {
        navigate('/caminhoes');
        return;
      }
      setRecentSearches(recordRecentMobileSearch(clean));
      setQuery('');
      navigate(`/caminhoes?q=${encodeURIComponent(clean)}`);
    },
    [navigate]
  );

  const handleTabPress = (item: MobileBottomNavItem) => {
    if (item.action === 'open-search') {
      setAdminSheetOpen(false);
      setRecentSearches(loadRecentMobileSearches());
      setSearchOpen(true);
      return;
    }
    if (item.action === 'open-admin-sheet') {
      setSearchOpen(false);
      setAdminSheetOpen((prev) => !prev);
      return;
    }
    if (item.route) {
      navigate(item.route);
    }
  };

  return (
    <>
      {/* Mobile-Only Floating Scroll-to-Top Button */}
      <button
        type="button"
        data-testid="mobile-scroll-top-btn"
        aria-label="Voltar ao topo"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        className={`md:hidden no-print fixed right-3.5 z-30 w-11 h-11 rounded-full bg-slate-900/90 dark:bg-[#1877f2] text-white shadow-lg border border-white/15 flex items-center justify-center cursor-pointer transition-all duration-200 ${
          showBottomBar
            ? 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))]'
            : 'bottom-[calc(5.25rem+env(safe-area-inset-bottom))]'
        } ${
          showScrollTop && !searchOpen && !adminSheetOpen
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-3 pointer-events-none'
        }`}
      >
        <ArrowUp className="w-5 h-5" strokeWidth={2.3} />
      </button>

      {/* Mobile-Only Fixed Thumb-Zone Bottom Tab Bar (zero desktop footprint) */}
      {showBottomBar && (
        <nav
          aria-label="Navegação inferior mobile"
          data-testid="mobile-bottom-nav"
          data-no-swipe-nav="true"
          className="md:hidden no-print fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#050d22]/95 backdrop-blur-md border-t border-slate-200/90 dark:border-blue-500/30 shadow-[0_-4px_20px_rgba(15,23,42,0.08)] dark:shadow-[0_-4px_24px_rgba(0,0,0,0.45)] pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 items-center h-[62px] px-1">
            {items.map((item) => {
              const isPublishAccent = item.emphasis && item.icon === 'publish';
              const isPrimaryAccent = item.emphasis && !isPublishAccent;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`mobile-nav-${item.id}`}
                  aria-label={item.label}
                  title={item.label}
                  aria-current={item.active ? 'page' : undefined}
                  onClick={() => handleTabPress(item)}
                  onPointerEnter={() => {
                    if (item.route) prefetch(item.route);
                  }}
                  className={`relative flex flex-col items-center justify-center min-h-[50px] px-1 rounded-xl cursor-pointer transition-colors active:scale-[0.95] ${
                    item.active
                      ? 'text-[#1d4ed8] dark:text-[#38bdf8]'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <span
                    className={`relative inline-flex items-center justify-center rounded-xl transition-transform ${
                      isPublishAccent || isPrimaryAccent
                        ? 'w-10 h-7 scale-105'
                        : item.active
                          ? 'w-10 h-7 scale-105'
                          : 'w-10 h-7'
                    }`}
                  >
                    {renderTabIcon(item.icon, item.active, item.emphasis)}
                    {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                      <span className="absolute -top-1 -right-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black leading-none flex items-center justify-center tabular-nums shadow-xs">
                        {item.badgeCount > 99 ? '99+' : item.badgeCount}
                      </span>
                    )}
                  </span>
                  <span
                    className={`mt-0.5 text-[10px] leading-none truncate max-w-full ${
                      isPublishAccent
                        ? 'font-extrabold text-[#15803d] dark:text-emerald-400'
                        : item.active
                          ? 'font-extrabold'
                          : 'font-semibold'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Mobile-Only Quick Search Overlay */}
      {searchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Busca rápida de caminhões"
          data-testid="mobile-search-sheet"
          data-no-swipe-nav="true"
          className="md:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex flex-col justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSearchOpen(false);
          }}
        >
          <div className="bg-white dark:bg-[#071128] rounded-t-3xl border-t border-slate-200 dark:border-blue-500/35 max-h-[86vh] flex flex-col shadow-2xl pb-[env(safe-area-inset-bottom)]">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-600 rounded-full mx-auto mt-2.5 mb-1 shrink-0" />

            <div className="px-4 py-3 border-b border-slate-200 dark:border-blue-900/60 flex items-center gap-2 shrink-0">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitSearch(query);
                }}
                className="flex-1 flex items-center gap-2 bg-slate-100 dark:bg-[#0d1c40] rounded-xl px-3 h-11 border border-slate-200 dark:border-blue-500/30"
              >
                <Search className="w-4 h-4 text-slate-500 dark:text-sky-300 shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  inputMode="search"
                  enterKeyHint="search"
                  data-testid="mobile-search-input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar Scania, FH 540, carreta, cidade..."
                  className="w-full bg-transparent text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    aria-label="Limpar busca"
                    onClick={() => setQuery('')}
                    className="p-1 text-slate-500 dark:text-slate-300 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </form>
              <button
                type="button"
                aria-label="Fechar busca rápida"
                onClick={() => setSearchOpen(false)}
                className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-[#0d1c40] text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto px-4 py-4 space-y-5">
              {/* Instant Truck Matches while typing */}
              {query.trim().length >= 2 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                      Resultados imediatos
                    </span>
                    <button
                      type="button"
                      onClick={() => submitSearch(query)}
                      className="text-xs font-bold text-[#1877f2] dark:text-[#38bdf8] cursor-pointer"
                    >
                      Ver todos →
                    </button>
                  </div>
                  {liveMatches.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                      Nenhum caminhão direto para “{query.trim()}”. Toque em Buscar para abrir o catálogo filtrado.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-blue-900/50 rounded-2xl border border-slate-200 dark:border-blue-500/25 overflow-hidden">
                      {liveMatches.map((truck) => {
                        const thumb =
                          truck.imagens?.find((i) => i.principal)?.image_url ||
                          truck.imagens?.[0]?.image_url ||
                          '/src/assets/images/truck_actros_white_1794670547112.jpg';
                        return (
                          <button
                            key={truck.id}
                            type="button"
                            onClick={() => {
                              recordRecentMobileSearch(query);
                              setSearchOpen(false);
                              navigate(`/caminhoes/${encodeURIComponent(truck.id)}`);
                            }}
                            className="w-full flex items-center gap-3 p-2.5 bg-white dark:bg-[#0b1736] hover:bg-slate-50 dark:hover:bg-[#10204a] text-left cursor-pointer"
                          >
                            <img
                              src={thumb}
                              alt={truck.titulo}
                              referrerPolicy="no-referrer"
                              className="w-14 h-11 rounded-lg object-cover shrink-0 bg-slate-200 dark:bg-slate-800"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                {truck.titulo}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {truck.cidade}/{truck.estado} · {truck.ano_fabricacao}
                              </p>
                            </div>
                            <span className="text-xs font-black text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0">
                              {truck.preco > 0 ? `R$ ${Math.round(truck.preco).toLocaleString('pt-BR')}` : 'Valor a consultar'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Recent Searches */}
              {recentSearches.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      Buscas recentes
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        clearRecentMobileSearches();
                        setRecentSearches([]);
                      }}
                      className="text-[11px] font-bold text-slate-500 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Limpar
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => submitSearch(term)}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#0d1c40] border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick Categories — Icon-Only */}
              <div className="space-y-2">
                <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 block">
                  Categorias rápidas
                </span>
                <div className="grid grid-cols-6 gap-1.5">
                  {MOBILE_QUICK_CATEGORIES.map((cat) => (
                    <button
                      key={cat.route}
                      type="button"
                      aria-label={cat.label}
                      title={cat.label}
                      onClick={() => {
                        setSearchOpen(false);
                        navigate(cat.route);
                      }}
                      className="min-h-[48px] p-1 rounded-xl bg-transparent border-0 flex items-center justify-center cursor-pointer active:scale-[0.95] group"
                    >
                      {cat.route === '/caminhoes' ? (
                        <Icon3DCaminhoes className="w-9 h-9" />
                      ) : cat.route === '/carretas' ? (
                        <Icon3DCarretas className="w-9 h-9" />
                      ) : cat.route === '/implementos' ? (
                        <Icon3DImplementos className="w-9 h-9" />
                      ) : cat.route === '/maquinas' ? (
                        <Icon3DMaquinas className="w-9 h-9" />
                      ) : cat.route === '/pecas' ? (
                        <Icon3DPecas className="w-9 h-9" />
                      ) : (
                        <Icon3DStore className="w-9 h-9" />
                      )}
                      <span className="sr-only">{cat.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Popular Brands */}
              <div className="space-y-2">
                <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 block">
                  Marcas mais procuradas
                </span>
                <div className="flex flex-wrap gap-2">
                  {MOBILE_QUICK_BRANDS.map((brand) => (
                    <button
                      key={brand}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        navigate(`/caminhoes?marca=${encodeURIComponent(brand)}`);
                      }}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-400/30 text-xs font-extrabold text-[#1d4ed8] dark:text-[#38bdf8] cursor-pointer"
                    >
                      {brand}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile-Only Admin Quick-Modules Bottom Sheet */}
      {adminSheetOpen && permissions.canAccessAdmin && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Módulos do painel administrativo"
          data-testid="mobile-admin-sheet"
          data-no-swipe-nav="true"
          className="md:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex flex-col justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAdminSheetOpen(false);
          }}
        >
          <div className="bg-white dark:bg-[#071128] rounded-t-3xl border-t border-slate-200 dark:border-blue-500/35 max-h-[84vh] flex flex-col shadow-2xl pb-[env(safe-area-inset-bottom)]">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-600 rounded-full mx-auto mt-2.5 mb-1 shrink-0" />
            <div className="px-4 py-3 border-b border-slate-200 dark:border-blue-900/60 flex items-center justify-between gap-2 shrink-0">
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  Módulos do Painel Admin
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Acesso em 1 toque para operar pelo celular
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar módulos admin"
                onClick={() => setAdminSheetOpen(false)}
                className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#0d1c40] text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto px-4 py-4 space-y-4">
              <button
                type="button"
                onClick={() => {
                  setAdminSheetOpen(false);
                  navigate('/admin');
                }}
                className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-between cursor-pointer border ${
                  currentAdminPath === '/admin'
                    ? 'bg-[#1877f2] text-white border-blue-500'
                    : 'bg-slate-50 dark:bg-[#0d1c40] text-slate-900 dark:text-white border-slate-200 dark:border-blue-500/25'
                }`}
              >
                <span>Visão Geral do Painel Admin</span>
                <span>→</span>
              </button>

              {ADMIN_GROUPS.map((group) => {
                const routes = getAdminRoutesByGroup(group.id);
                return (
                  <div key={group.id} className="space-y-2">
                    <h3 className="text-xs font-extrabold text-slate-500 dark:text-slate-400">
                      {group.label}
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                      {routes.map((route) => {
                        const isCurrent = currentAdminPath === route.path;
                        return (
                          <button
                            key={route.path}
                            type="button"
                            onClick={() => {
                              setAdminSheetOpen(false);
                              navigate(route.path);
                            }}
                            className={`min-h-[48px] px-3 py-2.5 rounded-xl text-left border cursor-pointer transition-colors flex items-center justify-between gap-1.5 ${
                              isCurrent
                                ? 'bg-blue-50 border-blue-400 text-[#1d4ed8] dark:bg-blue-500/20 dark:border-blue-400/50 dark:text-[#38bdf8]'
                                : 'bg-slate-50 dark:bg-[#0d1c40] border-slate-200 dark:border-blue-500/20 text-slate-800 dark:text-slate-100'
                            }`}
                          >
                            <span className="text-xs font-bold leading-snug line-clamp-2">
                              {route.shortLabel}
                            </span>
                            {route.path === '/admin/pendentes' && pendingCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black tabular-nums shrink-0">
                                {pendingCount}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
});

MobileBottomNav.displayName = 'MobileBottomNav';
