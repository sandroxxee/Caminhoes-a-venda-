import React, { useState, useEffect, useCallback, useRef, useMemo, memo } from 'react';
import { useApp } from '../context/AppContext';
import type { AccessMode } from '../types';
import {
  Phone,
  Mail,
  Menu,
  X,
  LogOut,
  UserPlus,
  LogIn,
  ShieldCheck,
  Sun,
  Moon,
  ArrowLeft,
  Bell,
  Clock,
  MessageSquare,
} from 'lucide-react';
import {
  Icon3DHome,
  Icon3DAnnounce,
  Icon3DFavorites,
  Icon3DUser,
  Icon3DAdminShield,
  Icon3DMegaphone,
  Icon3DCaminhoes,
  Icon3DStore,
  Icon3DCreditCard,
  Icon3DMap,
  Icon3DSparklesAI,
  Icon3DChat,
  Icon3DClock,
} from './Icons3D';
import { PWAInstallButton } from './PWAInstallButton';
import { countUnreadMessagesForUser } from '../utils/savedSearchAndChat';
import { buildUserNotifications, countUnreadUserNotifications } from '../utils/userNotifications';

export const BrandTruckGraphic: React.FC<{ className?: string }> = memo(
  ({ className = 'w-16 h-12' }) => {
    const [failed, setFailed] = useState(false);
    if (failed) {
      return <Icon3DCaminhoes className={className} />;
    }
    return (
      <img
        src="/assets/brand-logo-3d-sticker-sm.webp"
        alt="Caminhões à Venda Oficial — Caminhão 3D com mapa do Brasil"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} object-contain select-none drop-shadow-[0_3px_6px_rgba(2,12,34,0.35)]`}
      />
    );
  }
);

export const Header: React.FC = memo(() => {
  const {
    currentUser,
    users,
    accessMode,
    permissions,
    switchRole,
    logout,
    favorites,
    trucks,
    chatMessages,
    priceAlerts,
    unreadPriceAlertsCount,
    navigate,
    goBack,
    canGoBack,
    backDestination,
    currentRouteLabel,
    prefetch,
    activeRoute,
    siteSettings,
    darkMode,
    toggleTheme,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const drawerTouchStartRef = useRef<{ x: number; y: number } | null>(null);

  const unreadMessagesCount = useMemo(
    () => countUnreadMessagesForUser(chatMessages, currentUser?.id),
    [chatMessages, currentUser?.id]
  );

  const unreadNotificationsCount = useMemo(() => {
    if (!currentUser) return 0;
    const list = buildUserNotifications({
      currentUser,
      chatMessages,
      priceAlerts,
      trucks,
      users,
    });
    return countUnreadUserNotifications(list);
  }, [currentUser, chatMessages, priceAlerts, trucks, users]);

  const openMobileMenu = useCallback(() => {
    setMobileMenuOpen(true);
    if (typeof window !== 'undefined') {
      const currentState = window.history.state as { cvMobileMenu?: boolean } | null;
      if (!currentState?.cvMobileMenu) {
        window.history.pushState(
          { ...(currentState && typeof currentState === 'object' ? currentState : {}), cvMobileMenu: true },
          '',
          window.location.pathname + window.location.search
        );
      }
    }
  }, []);

  const closeMobileMenu = useCallback((options?: { skipHistoryPop?: boolean }) => {
    setMobileMenuOpen(false);
    if (!options?.skipHistoryPop && typeof window !== 'undefined') {
      const currentState = window.history.state as { cvMobileMenu?: boolean } | null;
      if (currentState?.cvMobileMenu) {
        window.history.back();
      }
    }
  }, []);

  // Close mobile drawer when browser Back button is pressed or Escape is pressed
  useEffect(() => {
    if (!mobileMenuOpen || typeof window === 'undefined') return;

    const handlePopState = () => {
      setMobileMenuOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeMobileMenu();
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen, closeMobileMenu]);

  const cleanRoute = activeRoute.split('?')[0];
  const queryParams = useMemo(() => {
    const queryStr = activeRoute.includes('?') ? activeRoute.split('?')[1] : '';
    return new URLSearchParams(queryStr);
  }, [activeRoute]);
  const panelTabParam = queryParams.get('aba')?.toLowerCase() || '';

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
  const isPanel =
    cleanRoute.startsWith('/painel') &&
    !isFavorites &&
    !isMessages &&
    !isNotifications;
  const isAdmin = cleanRoute.startsWith('/admin');

  const navItemClass = (active: boolean, gold = false) =>
    `btn-modern-nav ${gold ? 'btn-modern-nav-gold' : ''} relative flex flex-col items-center justify-center min-w-[68px] xl:min-w-[78px] h-[60px] px-2.5 xl:px-3 rounded-xl text-[11px] xl:text-[12px] font-bold tracking-wide cursor-pointer group shrink-0 ${
      active
        ? 'bg-blue-50 text-[#1d4ed8] dark:bg-gradient-to-b dark:from-[#1d4ed8]/90 dark:to-[#1e3a8a]/90 dark:text-white dark:shadow-[0_4px_18px_rgba(37,99,235,0.45)]'
        : gold
          ? 'bg-transparent text-amber-700 hover:bg-amber-50 dark:hover:bg-white/8 dark:text-[#fde047]'
          : 'bg-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:hover:bg-white/8 dark:text-slate-100 dark:hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-slate-200/90 shadow-[0_4px_20px_rgba(15,23,42,0.06)] dark:bg-[#03091a] dark:border-blue-950/60 dark:shadow-[0_8px_32px_rgba(0,0,0,0.65)] transition-colors duration-150">
      {/* Slim Top Utility Bar */}
      <div className="bg-slate-50 border-b border-slate-200/80 text-slate-700 dark:bg-[#020612] dark:border-blue-950/60 dark:text-white text-xs py-1.5">
        <div className="site-container flex flex-wrap justify-between items-center gap-2">
          <div className="flex items-center gap-4">
            <a
              href={`tel:${siteSettings.phone.replace(/\D/g, '')}`}
              className="flex items-center gap-1.5 font-bold text-slate-900 hover:text-[#1d4ed8] dark:text-white dark:hover:text-[#facc15] transition-colors"
            >
              <Phone className="w-3.5 h-3.5 text-[#1d4ed8] fill-[#1d4ed8] dark:text-[#facc15] dark:fill-[#facc15]" />
              <span className="tabular-nums tracking-wide">{siteSettings.phone}</span>
            </a>
            <span className="text-slate-300 dark:text-slate-500 hidden sm:inline">|</span>
            <a
              href={`mailto:${siteSettings.email}`}
              className="hidden sm:flex items-center gap-1.5 font-semibold text-slate-700 hover:text-[#1d4ed8] dark:text-slate-100 dark:hover:text-white transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-[#facc15]" />
              <span>{siteSettings.email}</span>
            </a>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {currentUser ? (
              <span
                data-testid="header-user-status"
                className="hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:text-slate-200"
              >
                <ShieldCheck className="w-3 h-3 text-[#1d4ed8] dark:text-[#facc15]" />
                <span className="max-w-[160px] truncate">{currentUser.nome}</span>
                <span className="opacity-75">· {permissions.shortLabel}</span>
              </span>
            ) : (
              <span
                data-testid="header-user-status"
                className="hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 text-slate-600 dark:text-slate-300 text-[11px] font-bold"
              >
                Visitante (Deslogado)
              </span>
            )}

            {/* Theme Switcher: Fundo Branco vs Navy Escuro */}
            <button
              type="button"
              data-testid="theme-toggle-btn"
              onClick={toggleTheme}
              aria-label={darkMode ? 'Alternar para Fundo Branco' : 'Alternar para Navy Escuro'}
              title={darkMode ? 'Alternar para Fundo Branco (Claro)' : 'Alternar para Navy Escuro'}
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-bold cursor-pointer transition-colors bg-white border-slate-300 text-slate-800 hover:bg-slate-100 dark:bg-[#0b1836] dark:border-blue-500/35 dark:text-[#fde047] dark:hover:bg-[#132856]"
            >
              {darkMode ? (
                <>
                  <Sun className="w-3 h-3 text-[#fde047]" />
                  <span>Fundo Branco</span>
                </>
              ) : (
                <>
                  <Moon className="w-3 h-3 text-[#1d4ed8]" />
                  <span>Navy Escuro</span>
                </>
              )}
            </button>

            <PWAInstallButton variant="compact" />

            <svg viewBox="0 0 28 20" className="w-6 h-4 rounded-[2px] shadow-sm shrink-0" aria-label="Brasil">
              <rect width="28" height="20" fill="#009c3b" />
              <polygon points="14,2.2 25.8,10 14,17.8 2.2,10" fill="#ffdf00" />
              <circle cx="14" cy="10" r="4.3" fill="#002776" />
              <path d="M10.1 9.5C12.8 8.7 15.6 9.3 17.9 10.8" stroke="#FFFFFF" strokeWidth="1" fill="none" />
            </svg>

            {import.meta.env.DEV && <div className="flex items-center gap-1 bg-white border border-slate-300 dark:bg-[#0b1836] dark:border-transparent px-2.5 py-0.5 rounded-md">
              <select
                data-testid="role-switcher-select"
                value={accessMode}
                onChange={(e) => switchRole(e.target.value as AccessMode)}
                aria-label="Selecionar perfil de acesso"
                className="bg-transparent text-slate-900 dark:text-white text-[11px] font-bold focus:outline-none cursor-pointer"
              >
                <option value="visitante" className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-slate-200">
                  Visitante (Deslogado)
                </option>
                <option value="comprador" className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-white">
                  Comprador
                </option>
                <option value="vendedor" className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-white">
                  Vendedor
                </option>
                <option value="revenda" className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-white">
                  Revenda
                </option>
                <option value="admin" className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-white">
                  Admin
                </option>
              </select>
            </div>}

            {currentUser && (
              <button
                type="button"
                data-testid="header-logout-btn"
                onClick={logout}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 dark:border-transparent dark:bg-red-950/60 dark:hover:bg-red-900/70 dark:text-red-200 text-[11px] font-bold cursor-pointer transition-colors"
                title="Sair da conta"
              >
                <LogOut className="w-3 h-3" />
                <span>Sair</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Navigation Row */}
      <div className="site-container py-2.5">
        <div className="flex items-center justify-between gap-2 sm:gap-4">
          {/* Mobile Sticky Back Button + Brand Logo */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink">
            {!isHome && canGoBack && (
              <button
                type="button"
                data-testid="header-mobile-back-btn"
                onClick={() => {
                  if (mobileMenuOpen) {
                    closeMobileMenu();
                  } else {
                    goBack();
                  }
                }}
                aria-label={
                  mobileMenuOpen
                    ? 'Fechar menu e voltar'
                    : `Voltar para ${backDestination?.label || 'página anterior'}`
                }
                title={`Voltar para ${backDestination?.label || 'página anterior'}`}
                className="lg:hidden btn-modern-icon inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 hover:bg-blue-50 text-slate-800 hover:text-[#1d4ed8] border border-slate-200 dark:border-blue-500/30 dark:bg-[#08152e] dark:text-white dark:hover:text-[#38bdf8] shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (mobileMenuOpen) setMobileMenuOpen(false);
                navigate('/');
              }}
              className="flex items-center gap-2 sm:gap-3 text-left group min-w-0 shrink focus:outline-none cursor-pointer"
            >
              <div className="icon-3d-stage w-11 h-9 sm:w-20 sm:h-14 px-0.5 sm:px-1.5 shrink-0">
                <BrandTruckGraphic className="w-9 h-7 sm:w-18 sm:h-13" />
              </div>
              <div className="min-w-0">
                <div className="font-display italic font-black tracking-tight leading-[0.94] text-base sm:text-[26px] text-slate-900 dark:text-white text-crisp whitespace-nowrap">
                  CAMINHÕES
                </div>
                <div className="font-display italic font-black tracking-tight leading-[0.95] text-base sm:text-[26px] text-[#1d4ed8] dark:text-[#38bdf8] text-crisp whitespace-nowrap">
                  À VENDA
                </div>
                <div className="hidden sm:block text-[11px] sm:text-xs text-slate-600 dark:text-slate-100 font-semibold tracking-wide mt-0.5 whitespace-nowrap text-crisp">
                  {siteSettings.brandSubtitle}
                </div>
              </div>
            </button>
          </div>

          {/* Right Action Area: Role-Aware Glass Dock Nav + Primary CTA */}
          <div className="hidden lg:flex items-center gap-3 shrink-0">
            <nav
              aria-label="Menu principal"
              data-testid="desktop-main-nav"
              className="nav-glass-dock flex items-center gap-1 p-1 rounded-2xl"
            >
              {/* Visitante: Início, Estoque, Revendas, Entrar | Logado: Últimos Anúncios, Mensagens, Notificações, Favoritos, Painel/Admin */}
              {!permissions.isAuthenticated ? (
                <>
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className={navItemClass(isHome)}
                  >
                    <Icon3DHome className="w-8 h-8 mb-0.5" />
                    <span className="text-crisp whitespace-nowrap">Início</span>
                  </button>

                  <button
                    type="button"
                    data-testid="nav-estoque"
                    onClick={() => navigate('/caminhoes')}
                    onPointerEnter={() => prefetch('/caminhoes')}
                    className={navItemClass(isCatalog)}
                  >
                    <Icon3DCaminhoes className="w-9 h-7 mb-1" />
                    <span className="text-crisp whitespace-nowrap">Anúncios</span>
                  </button>

                  <button
                    type="button"
                    data-testid="nav-revendas"
                    onClick={() => navigate('/parcerias/revendas')}
                    onPointerEnter={() => prefetch('/parcerias/revendas')}
                    className={navItemClass(isPartners)}
                  >
                    <Icon3DStore className="w-8 h-8 mb-0.5" />
                    <span className="text-crisp whitespace-nowrap">Revendas</span>
                  </button>

                  <button
                    type="button"
                    data-testid="nav-entrar"
                    onClick={() => navigate('/login')}
                    onPointerEnter={() => prefetch('/login')}
                    onFocus={() => prefetch('/login')}
                    className={navItemClass(isLogin)}
                  >
                    <Icon3DUser className="w-8 h-8 mb-0.5" />
                    <span className="text-crisp whitespace-nowrap">Entrar</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className={navItemClass(isHome)}
                  >
                    <Icon3DHome className="w-7 h-7 mb-0.5" />
                    <span className="text-crisp whitespace-nowrap">Início</span>
                  </button>

                  <button
                    type="button"
                    data-testid="nav-ultimos-anuncios"
                    onClick={() => navigate('/caminhoes?sort=recente')}
                    onPointerEnter={() => prefetch('/caminhoes')}
                    className={navItemClass(isRecentListings || isCatalog)}
                  >
                    <Icon3DClock className="w-7 h-7 mb-0.5" />
                    <span className="text-crisp whitespace-nowrap">Últimos</span>
                  </button>

                  <button
                    type="button"
                    data-testid="nav-mensagens"
                    onClick={() => navigate('/painel/mensagens')}
                    onPointerEnter={() => prefetch('/painel/mensagens')}
                    onFocus={() => prefetch('/painel/mensagens')}
                    className={navItemClass(isMessages)}
                  >
                    <Icon3DChat className="w-7 h-7 mb-0.5" />
                    <span className="text-crisp whitespace-nowrap">Mensagens</span>
                    {unreadMessagesCount > 0 && (
                      <span
                        data-testid="header-messages-badge"
                        className="absolute top-1 right-1 bg-amber-500 text-slate-950 text-[10px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center font-black shadow tabular-nums"
                      >
                        {unreadMessagesCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    data-testid="nav-notificacoes"
                    title={
                      unreadNotificationsCount > 0
                        ? `${unreadNotificationsCount} notificação(ões) não lida(s)`
                        : 'Central de notificações'
                    }
                    onClick={() => navigate('/painel?aba=notificacoes')}
                    onPointerEnter={() => prefetch('/painel')}
                    onFocus={() => prefetch('/painel')}
                    className={navItemClass(isNotifications)}
                  >
                    <Bell className="w-6 h-6 mb-1 text-[#1877f2] dark:text-[#38bdf8]" />
                    <span className="text-crisp whitespace-nowrap">Notificações</span>
                    {unreadNotificationsCount > 0 && (
                      <span
                        data-testid="header-notifications-badge"
                        className="absolute top-1 right-1 bg-emerald-500 text-white text-[10px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center font-extrabold shadow tabular-nums"
                      >
                        {unreadNotificationsCount}
                      </span>
                    )}
                  </button>

                  {permissions.canUseFavorites && (
                    <button
                      type="button"
                      data-testid="nav-favoritos"
                      onClick={() => navigate('/painel/favoritos')}
                      onPointerEnter={() => prefetch('/painel/favoritos')}
                      onFocus={() => prefetch('/painel/favoritos')}
                      className={navItemClass(isFavorites)}
                    >
                      <Icon3DFavorites
                        active={favorites.length > 0}
                        className="w-7 h-7 mb-0.5"
                      />
                      <span className="text-crisp whitespace-nowrap">Favoritos</span>
                      {favorites.length > 0 && (
                        <span className="absolute top-1 right-1 bg-red-500 text-white text-[10px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center font-extrabold shadow tabular-nums">
                          {favorites.length}
                        </span>
                      )}
                    </button>
                  )}

                  {permissions.canAccessAdmin ? (
                    <button
                      type="button"
                      data-testid="nav-admin"
                      onClick={() => navigate('/admin')}
                      onPointerEnter={() => prefetch('/admin')}
                      onFocus={() => prefetch('/admin')}
                      className={navItemClass(isAdmin || isPanel, true)}
                    >
                      <Icon3DAdminShield className="w-7 h-7 mb-0.5" />
                      <span className="text-crisp whitespace-nowrap">Admin</span>
                      {unreadPriceAlertsCount > 0 && (
                        <span
                          data-testid="header-price-alerts-badge"
                          className="absolute top-1 right-1 bg-emerald-500 text-white text-[10px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center font-extrabold shadow tabular-nums"
                        >
                          {unreadPriceAlertsCount}
                        </span>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="nav-painel"
                      onClick={() => navigate('/painel')}
                      onPointerEnter={() => prefetch('/painel')}
                      onFocus={() => prefetch('/painel')}
                      className={navItemClass(isPanel)}
                    >
                      <Icon3DUser className="w-7 h-7 mb-0.5" />
                      <span className="text-crisp whitespace-nowrap">Painel</span>
                      {unreadPriceAlertsCount > 0 && (
                        <span
                          data-testid="header-price-alerts-badge"
                          className="absolute top-1 right-1 bg-emerald-500 text-white text-[10px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center font-extrabold shadow tabular-nums"
                        >
                          {unreadPriceAlertsCount}
                        </span>
                      )}
                    </button>
                  )}
                </>
              )}
            </nav>

            {/* Role-Aware Primary CTA */}
            <button
              type="button"
              data-testid="header-primary-cta"
              onClick={() => navigate(permissions.headerCtaRoute)}
              onPointerEnter={() => prefetch(permissions.headerCtaRoute)}
              onFocus={() => prefetch(permissions.headerCtaRoute)}
              className={`btn-modern-cta h-[58px] px-5 rounded-xl text-[14px] xl:text-[15px] font-extrabold tracking-wide flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer group ${
                permissions.canPublishListings
                  ? 'btn-modern-cta-green bg-gradient-to-b from-[#25d366] via-[#1db954] to-[#15803d] hover:from-[#2ae06d] hover:to-[#169c46] text-white shadow-[0_4px_22px_rgba(34,197,94,0.45)]'
                  : 'btn-modern-cta-blue bg-gradient-to-b from-[#2563eb] via-[#1d4ed8] to-[#1e40af] hover:from-[#3b82f6] hover:to-[#1d4ed8] text-white shadow-[0_4px_22px_rgba(37,99,235,0.45)]'
              }`}
            >
              {permissions.canPublishListings ? (
                <Icon3DMegaphone className="w-8 h-8" />
              ) : permissions.isAuthenticated ? (
                <Icon3DCaminhoes className="w-9 h-7" />
              ) : (
                <UserPlus className="w-5 h-5" />
              )}
              <span className="text-crisp">{permissions.headerCtaLabel}</span>
            </button>
          </div>

          {/* Mobile Controls */}
          <div className="flex lg:hidden items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (mobileMenuOpen) setMobileMenuOpen(false);
                navigate(permissions.headerCtaRoute);
              }}
              className={`btn-modern-cta text-white px-3.5 py-2 rounded-xl text-xs font-extrabold shadow flex items-center gap-1.5 whitespace-nowrap ${
                permissions.canPublishListings
                  ? 'btn-modern-cta-green bg-gradient-to-b from-[#22c55e] to-[#16a34a]'
                  : 'btn-modern-cta-blue bg-gradient-to-b from-[#2563eb] to-[#1d4ed8]'
              }`}
            >
              {permissions.canPublishListings ? (
                <Icon3DMegaphone className="w-6 h-6" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              <span className="text-crisp">{permissions.headerCtaLabel}</span>
            </button>
            <button
              type="button"
              data-testid="mobile-menu-toggle-btn"
              onClick={() => (mobileMenuOpen ? closeMobileMenu() : openMobileMenu())}
              aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
              aria-expanded={mobileMenuOpen}
              className="btn-modern-icon min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-slate-100 text-slate-800 border border-slate-200 dark:border-transparent dark:bg-[#08152e] dark:text-white cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Role-Aware Mobile Drawer with Voltar bar & swipe-to-close */}
        {mobileMenuOpen && (
          <nav
            aria-label="Menu mobile"
            data-testid="mobile-menu-drawer"
            data-no-swipe-nav="true"
            onTouchStart={(e) => {
              if (e.touches.length === 1) {
                drawerTouchStartRef.current = {
                  x: e.touches[0].clientX,
                  y: e.touches[0].clientY,
                };
              }
            }}
            onTouchEnd={(e) => {
              const start = drawerTouchStartRef.current;
              drawerTouchStartRef.current = null;
              if (!start || e.changedTouches.length !== 1) return;
              const dx = e.changedTouches[0].clientX - start.x;
              const dy = e.changedTouches[0].clientY - start.y;
              if (dy < -65 && Math.abs(dy) > Math.abs(dx) * 1.2) {
                closeMobileMenu();
              } else if (dx < -75 && Math.abs(dx) > Math.abs(dy) * 1.3) {
                closeMobileMenu();
              }
            }}
            className="lg:hidden mt-3 pt-3 border-t border-slate-200 dark:border-blue-900/60 space-y-3 pb-2"
          >
            {/* Mobile Drawer Top Back Bar */}
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-blue-900/50">
              <button
                type="button"
                data-testid="mobile-drawer-back-btn"
                onClick={() => closeMobileMenu()}
                className="btn-modern-pill inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-50 text-slate-900 hover:text-[#1d4ed8] dark:bg-[#08152e] dark:hover:bg-[#132856] dark:text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Voltar</span>
              </button>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-300 truncate">
                Menu · {currentRouteLabel}
              </span>
              {!isHome && backDestination ? (
                <button
                  type="button"
                  data-testid="mobile-drawer-prev-page-btn"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate(backDestination.route, { skipClickTracking: true });
                  }}
                  className="text-xs font-bold text-[#1d4ed8] dark:text-[#38bdf8] hover:underline whitespace-nowrap shrink-0 cursor-pointer px-1.5 py-2"
                >
                  Ir p/ {backDestination.label}
                </button>
              ) : (
                <span className="w-6 shrink-0" aria-hidden="true" />
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
            {[
              {
                label: 'Início',
                path: '/',
                active: isHome,
                show: true,
                icon: <Icon3DHome className="w-7 h-7" />,
              },
              {
                label: permissions.isAuthenticated ? 'Últimos Anúncios' : 'Anúncios',
                path: permissions.isAuthenticated ? '/caminhoes?sort=recente' : '/caminhoes',
                active: isCatalog || isRecentListings,
                show: true,
                icon: permissions.isAuthenticated ? (
                  <Clock className="w-5 h-5 text-[#1877f2] dark:text-[#38bdf8]" />
                ) : (
                  <Icon3DCaminhoes className="w-8 h-6" />
                ),
              },
              {
                label:
                  unreadMessagesCount > 0
                    ? `Mensagens (${unreadMessagesCount})`
                    : 'Mensagens',
                path: '/painel/mensagens',
                active: isMessages,
                show: permissions.isAuthenticated,
                icon: <MessageSquare className="w-5 h-5 text-[#1877f2] dark:text-[#38bdf8]" />,
              },
              {
                label:
                  unreadNotificationsCount > 0
                    ? `Notificações (${unreadNotificationsCount})`
                    : 'Notificações',
                path: '/painel?aba=notificacoes',
                active: isNotifications,
                show: permissions.isAuthenticated,
                icon: <Bell className="w-5 h-5 text-emerald-600 dark:text-[#4ade80]" />,
              },
              {
                label: permissions.canPublishListings ? 'Anunciar' : 'Quero Anunciar',
                path: '/anunciar',
                active: isPublish,
                show: permissions.isAuthenticated,
                icon: <Icon3DAnnounce className="w-7 h-7" />,
              },
              {
                label: `Favoritos (${favorites.length})`,
                path: '/painel/favoritos',
                active: isFavorites,
                show: permissions.canUseFavorites,
                icon: <Icon3DFavorites active={favorites.length > 0} className="w-7 h-7" />,
              },
              {
                label: 'Meu Painel',
                path: '/painel',
                active: isPanel,
                show: permissions.isAuthenticated && !permissions.canAccessAdmin,
                icon: <Icon3DUser className="w-7 h-7" />,
              },
              {
                label: 'Entrar',
                path: '/login',
                active: isLogin,
                show: !permissions.isAuthenticated,
                icon: <LogIn className="w-5 h-5 text-[#1d4ed8] dark:text-[#38bdf8]" />,
              },
              {
                label: 'Criar Conta',
                path: '/cadastro',
                active: cleanRoute === '/cadastro',
                show: !permissions.isAuthenticated,
                icon: <UserPlus className="w-5 h-5 text-emerald-600 dark:text-[#4ade80]" />,
              },
              {
                label: 'Revendas',
                path: '/parcerias/revendas',
                active: isPartners,
                show: true,
                icon: <Icon3DStore className="w-7 h-7" />,
              },
              {
                label: 'Planos',
                path: '/planos',
                active: cleanRoute === '/planos',
                show: true,
                icon: <Icon3DCreditCard className="w-7 h-7" />,
              },
              {
                label: 'Mapa',
                path: '/mapa',
                active: cleanRoute === '/mapa',
                show: true,
                icon: <Icon3DMap className="w-7 h-7" />,
              },
            ]
              .filter((item) => item.show)
              .map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    navigate(item.path);
                    setMobileMenuOpen(false);
                  }}
                  className={`btn-modern-cat flex items-center gap-2.5 p-2.5 rounded-xl text-sm font-bold text-left group cursor-pointer ${
                    item.active
                      ? 'bg-blue-50 text-[#1d4ed8] dark:bg-blue-700/45 dark:text-white'
                      : 'bg-slate-50 text-slate-800 hover:bg-slate-100 dark:bg-[#08152e]/80 dark:text-slate-100'
                  }`}
                >
                  <span className="icon-3d-stage w-10 h-10 shrink-0">{item.icon}</span>
                  <span className="text-crisp whitespace-nowrap truncate">{item.label}</span>
                </button>
              ))}

            {permissions.canAccessAdmin && (
              <button
                type="button"
                onClick={() => {
                  navigate('/admin');
                  setMobileMenuOpen(false);
                }}
                className={`btn-modern-cat col-span-2 flex items-center gap-2.5 p-2.5 rounded-xl text-sm font-bold text-amber-700 dark:text-[#fde047] group cursor-pointer ${
                  isAdmin ? 'bg-amber-50 dark:bg-blue-800/60' : 'bg-amber-50/60 dark:bg-blue-950/80'
                }`}
              >
                <span className="icon-3d-stage w-10 h-10 shrink-0">
                  <Icon3DAdminShield className="w-7 h-7" />
                </span>
                <span className="text-crisp">
                  Painel Administrativo
                  {unreadPriceAlertsCount > 0 ? ` (${unreadPriceAlertsCount})` : ''}
                </span>
              </button>
            )}

            <PWAInstallButton variant="mobile" />

            {permissions.isAuthenticated && (
              <button
                type="button"
                onClick={() => {
                  closeMobileMenu({ skipHistoryPop: true });
                  logout();
                }}
                className="col-span-2 flex items-center justify-center gap-2 p-2.5 rounded-xl bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-200 text-xs font-extrabold cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sair da Conta</span>
              </button>
            )}
            </div>
          </nav>
        )}
      </div>
    </header>
  );
});

Header.displayName = 'Header';
