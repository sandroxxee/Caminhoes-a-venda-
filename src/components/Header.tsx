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
  Bell,
  Clock,
  MessageSquare,
  Home,
  Truck,
  Store,
  Heart,
  LayoutDashboard,
  PlusCircle,
  CreditCard,
  MapPin,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { countUnreadMessagesForUser } from '../utils/savedSearchAndChat';
import { buildUserNotifications, countUnreadUserNotifications } from '../utils/userNotifications';
import {
  formatBadgeCount,
  getCompactCtaLabel,
  getUserInitials,
  resolveDesktopHeaderItems,
  resolveMobileDrawerItems,
  type BadgeTone,
  type HeaderIconKey,
} from '../utils/headerNavConfig';
import { resolveHeaderIconToSiteIconKey } from '../utils/siteIconEngine';
import type { SiteSettings } from '../utils/siteAppearance';

export const BrandTruckGraphic: React.FC<{ className?: string }> = memo(
  ({ className = 'w-10 h-8' }) => {
    const [failed, setFailed] = useState(false);
    if (failed) {
      return <Truck className={`${className} text-[#1d4ed8] dark:text-[#38bdf8]`} strokeWidth={2} />;
    }
    return (
      <img
        src="/assets/brand-logo-3d-sticker-sm.webp"
        alt="Caminhões à Venda"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} object-contain select-none`}
      />
    );
  }
);
BrandTruckGraphic.displayName = 'BrandTruckGraphic';

const renderGenuineNavIcon = (
  iconKey: HeaderIconKey,
  className = 'w-[18px] h-[18px]',
  filled = false,
  customOverrides?: SiteSettings['customIconOverrides']
) => {
  const mappedSiteKey = resolveHeaderIconToSiteIconKey(iconKey);
  const customOverrideUrl = customOverrides?.[mappedSiteKey];
  if (customOverrideUrl && iconKey !== 'login' && iconKey !== 'signup' && iconKey !== 'panel') {
    return (
      <img
        src={customOverrideUrl}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className={`${className} object-contain shrink-0 select-none pointer-events-none`}
      />
    );
  }
  const props = { className, strokeWidth: 1.9 };
  switch (iconKey) {
    case 'home':
      return <Home {...props} />;
    case 'truck':
      return <Truck {...props} />;
    case 'store':
      return <Store {...props} />;
    case 'login':
      return <LogIn {...props} />;
    case 'signup':
      return <UserPlus {...props} />;
    case 'clock':
      return <Clock {...props} />;
    case 'messages':
      return <MessageSquare {...props} />;
    case 'notifications':
      return <Bell {...props} />;
    case 'favorites':
      return <Heart {...props} className={filled ? `${className} fill-current` : className} />;
    case 'admin':
      return <ShieldCheck {...props} />;
    case 'panel':
      return <LayoutDashboard {...props} />;
    case 'publish':
      return <PlusCircle {...props} />;
    case 'plans':
      return <CreditCard {...props} />;
    case 'map':
      return <MapPin {...props} />;
  }
};

const badgeToneClass = (tone: BadgeTone = 'emerald') => {
  if (tone === 'amber') return 'bg-amber-500 text-slate-950';
  if (tone === 'red') return 'bg-red-500 text-white';
  return 'bg-emerald-500 text-white';
};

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
    currentRouteLabel,
    prefetch,
    activeRoute,
    siteSettings,
    darkMode,
    toggleTheme,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const drawerTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const contactPopoverRef = useRef<HTMLDivElement | null>(null);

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

  const navInput = useMemo(
    () => ({
      activeRoute,
      isAuthenticated: permissions.isAuthenticated,
      canAccessAdmin: permissions.canAccessAdmin,
      canUseFavorites: permissions.canUseFavorites,
      canPublishListings: permissions.canPublishListings,
      unreadMessagesCount,
      unreadNotificationsCount,
      favoritesCount: favorites.length,
      unreadPriceAlertsCount,
    }),
    [
      activeRoute,
      permissions.isAuthenticated,
      permissions.canAccessAdmin,
      permissions.canUseFavorites,
      permissions.canPublishListings,
      unreadMessagesCount,
      unreadNotificationsCount,
      favorites.length,
      unreadPriceAlertsCount,
    ]
  );

  const desktopItems = useMemo(() => resolveDesktopHeaderItems(navInput), [navInput]);
  const mobileItems = useMemo(() => resolveMobileDrawerItems(navInput), [navInput]);
  const compactCtaLabel = useMemo(
    () =>
      getCompactCtaLabel(
        permissions.canPublishListings,
        permissions.isAuthenticated,
        permissions.headerCtaLabel
      ),
    [permissions.canPublishListings, permissions.isAuthenticated, permissions.headerCtaLabel]
  );

  const openMobileMenu = useCallback(() => {
    setContactOpen(false);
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

  // Close contact popover on outside click or Escape
  useEffect(() => {
    if (!contactOpen || typeof window === 'undefined') return;

    const handleClickOutside = (event: MouseEvent) => {
      if (contactPopoverRef.current && !contactPopoverRef.current.contains(event.target as Node)) {
        setContactOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContactOpen(false);
    };

    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [contactOpen]);

  // Close mobile drawer on browser Back or Escape
  useEffect(() => {
    if (!mobileMenuOpen || typeof window === 'undefined') return;

    const handlePopState = () => setMobileMenuOpen(false);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMobileMenu();
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen, closeMobileMenu]);

  const userInitials = getUserInitials(currentUser?.nome);

  const navItemClass = (active: boolean, iconOnly: boolean, gold = false) =>
    `relative inline-flex items-center justify-center ${
      iconOnly ? 'w-9 px-0' : 'px-2.5 xl:px-3 gap-1.5'
    } h-9 rounded-lg text-xs font-semibold tracking-normal whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1d4ed8] ${
      active
        ? gold
          ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-400/15 dark:text-[#fde047] dark:ring-amber-400/35'
          : 'bg-blue-50 text-[#1d4ed8] ring-1 ring-blue-200/80 dark:bg-[#1d4ed8]/25 dark:text-[#7dd3fc] dark:ring-blue-400/35'
        : gold
          ? 'text-amber-700 hover:bg-amber-50/80 dark:text-[#fde047] dark:hover:bg-white/8'
          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-white/8 dark:hover:text-white'
    }`;

  const utilIconBtnClass =
    'inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/10 transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1d4ed8]';

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-[0_2px_12px_rgba(15,23,42,0.05)] dark:bg-[#03091a]/95 dark:border-blue-950/70 dark:shadow-[0_4px_20px_rgba(0,0,0,0.55)] transition-colors duration-150">
      <div className="site-container h-[54px] lg:h-[58px] flex items-center justify-between gap-2 lg:gap-4">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => {
            if (mobileMenuOpen) setMobileMenuOpen(false);
            navigate('/');
          }}
          aria-label="Caminhões à Venda — Ir para o início"
          className="flex items-center gap-1.5 sm:gap-2 text-left group min-w-0 shrink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8] rounded-lg cursor-pointer"
        >
          <BrandTruckGraphic className="w-8 h-6 sm:w-10 sm:h-8 shrink-0" />
          <span className="font-display italic font-black tracking-tight text-[13px] sm:text-[18px] leading-none whitespace-nowrap truncate">
            <span className="text-slate-900 dark:text-white">CAMINHÕES </span>
            <span className="text-[#1d4ed8] dark:text-[#38bdf8]">À VENDA</span>
          </span>
        </button>

        {/* Zone 2: Center Genuine-Lucide Navigation (Desktop) */}
        <nav
          aria-label="Menu principal"
          data-testid="desktop-main-nav"
          className="hidden lg:flex items-center gap-1 px-1 py-1 rounded-xl bg-slate-50/80 border border-slate-200/70 dark:bg-[#08132c]/80 dark:border-blue-900/50"
        >
          {desktopItems.map((item) => {
            const badgeText = formatBadgeCount(item.badgeCount);
            return (
              <button
                key={item.id}
                type="button"
                data-testid={item.testId}
                aria-label={item.tooltip}
                aria-current={item.active ? 'page' : undefined}
                title={item.tooltip}
                onClick={() => navigate(item.path)}
                onPointerEnter={() => {
                  if (item.prefetchPath) prefetch(item.prefetchPath);
                }}
                onFocus={() => {
                  if (item.prefetchPath) prefetch(item.prefetchPath);
                }}
                className={navItemClass(item.active, item.iconOnly, item.gold)}
              >
                {renderGenuineNavIcon(
                  item.iconKey,
                  'w-[18px] h-[18px] shrink-0',
                  item.iconKey === 'favorites' && (item.badgeCount || 0) > 0,
                  siteSettings.customIconOverrides
                )}
                {!item.iconOnly && <span className="whitespace-nowrap">{item.label}</span>}
                {badgeText && (
                  <span
                    data-testid={item.badgeTestId}
                    className={`absolute -top-1 -right-1 ${badgeToneClass(item.badgeTone)} text-[10px] min-w-[17px] h-[17px] px-1 rounded-full flex items-center justify-center font-extrabold leading-none shadow-xs tabular-nums`}
                  >
                    {badgeText}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Compact Icon Utilities + Primary CTA (Desktop) */}
        <div className="hidden lg:flex items-center gap-1.5 shrink-0">
          {/* Theme Switcher — Pure Icon + Tooltip */}
          <button
            type="button"
            data-testid="theme-toggle-btn"
            onClick={toggleTheme}
            aria-label={darkMode ? 'Alternar para modo claro' : 'Alternar para modo escuro'}
            title={darkMode ? 'Modo claro (Fundo Branco)' : 'Modo escuro (Navy Escuro)'}
            className={utilIconBtnClass}
          >
            {darkMode ? (
              <Sun className="w-[18px] h-[18px] text-[#fde047]" strokeWidth={2} />
            ) : (
              <Moon className="w-[18px] h-[18px] text-[#1d4ed8]" strokeWidth={2} />
            )}
          </button>

          {/* Contact Popover Trigger — Replaces permanent 34px phone/email bar */}
          <div ref={contactPopoverRef} className="relative">
            <button
              type="button"
              data-testid="header-contact-btn"
              onClick={() => setContactOpen((prev) => !prev)}
              aria-label="Contato e atendimento"
              aria-expanded={contactOpen}
              title={`Atendimento: ${siteSettings.phone}`}
              className={`${utilIconBtnClass} ${contactOpen ? 'bg-slate-100 text-[#1d4ed8] dark:bg-white/10 dark:text-[#38bdf8]' : ''}`}
            >
              <Phone className="w-[17px] h-[17px]" strokeWidth={2} />
            </button>

            {contactOpen && (
              <div
                role="dialog"
                aria-label="Canais de atendimento"
                className="absolute right-0 mt-2 w-72 rounded-xl bg-white dark:bg-[#091530] border border-slate-200 dark:border-blue-800/70 shadow-xl p-3 space-y-1.5 z-50"
              >
                <div className="px-2 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  Atendimento Caminhões à Venda
                </div>
                <a
                  href={`tel:${siteSettings.phone.replace(/\D/g, '')}`}
                  className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-bold text-slate-900 dark:text-white transition-colors"
                >
                  <Phone className="w-4 h-4 text-[#1d4ed8] dark:text-[#38bdf8] shrink-0" />
                  <span className="tabular-nums">{siteSettings.phone}</span>
                </a>
                <a
                  href={`mailto:${siteSettings.email}`}
                  className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <Mail className="w-4 h-4 text-[#1d4ed8] dark:text-[#38bdf8] shrink-0" />
                  <span className="whitespace-nowrap">{siteSettings.email}</span>
                </a>
                <PWAInstallButton variant="compact" />
              </div>
            )}
          </div>

          {/* DEV Role Switcher (Development only — zero footprint in production) */}
          {import.meta.env.DEV && (
            <select
              data-testid="role-switcher-select"
              value={accessMode}
              onChange={(e) => switchRole(e.target.value as AccessMode)}
              aria-label="Selecionar perfil de acesso"
              title="Trocar perfil (modo desenvolvimento)"
              className="h-9 max-w-[106px] px-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/90 text-slate-800 dark:bg-[#0b1836] dark:border-blue-800/60 dark:text-slate-100 text-[11px] font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8] cursor-pointer shrink-0"
            >
              <option value="visitante" className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-slate-200">
                Visitante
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
          )}

          {/* Primary CTA — Crisp Single-Line Action */}
          <button
            type="button"
            data-testid="header-primary-cta"
            onClick={() => navigate(permissions.headerCtaRoute)}
            onPointerEnter={() => prefetch(permissions.headerCtaRoute)}
            onFocus={() => prefetch(permissions.headerCtaRoute)}
            className={`h-9 px-3.5 rounded-lg text-xs font-bold tracking-wide inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8] ${
              permissions.canPublishListings
                ? 'bg-[#16a34a] hover:bg-[#15803d] text-white shadow-xs'
                : 'bg-[#1d4ed8] hover:bg-[#1e40af] text-white shadow-xs'
            }`}
          >
            {permissions.canPublishListings ? (
              <PlusCircle className="w-4 h-4 shrink-0" strokeWidth={2.2} />
            ) : permissions.isAuthenticated ? (
              <Truck className="w-4 h-4 shrink-0" strokeWidth={2.2} />
            ) : (
              <UserPlus className="w-4 h-4 shrink-0" strokeWidth={2.2} />
            )}
            <span>{compactCtaLabel}</span>
          </button>

          {/* Logged-in Avatar Shortcut + Pure Logout Icon */}
          {currentUser ? (
            <>
              <button
                type="button"
                data-testid="header-user-status"
                onClick={() => navigate(permissions.canAccessAdmin ? '/admin' : '/painel')}
                aria-label={`${currentUser.nome} (${permissions.shortLabel}) — Abrir conta`}
                title={`${currentUser.nome} · ${permissions.shortLabel}`}
                className="w-9 h-9 rounded-lg bg-slate-900 text-white dark:bg-[#1d4ed8] text-xs font-extrabold inline-flex items-center justify-center shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
              >
                {userInitials}
              </button>
              <button
                type="button"
                data-testid="header-logout-btn"
                onClick={logout}
                aria-label="Sair da conta"
                title="Sair da conta"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-red-600 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/60 transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-[17px] h-[17px]" strokeWidth={2} />
              </button>
            </>
          ) : (
            <span data-testid="header-user-status" className="sr-only">
              Visitante (Deslogado)
            </span>
          )}
        </div>

        {/* Mobile Compact Right Controls (Fits 360px+ with zero overflow) */}
        <div className="flex lg:hidden items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (mobileMenuOpen) setMobileMenuOpen(false);
              navigate(permissions.headerCtaRoute);
            }}
            className={`h-9 px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-bold text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
              permissions.canPublishListings
                ? 'bg-[#16a34a] hover:bg-[#15803d]'
                : 'bg-[#1d4ed8] hover:bg-[#1e40af]'
            }`}
          >
            {permissions.canPublishListings ? (
              <PlusCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
            ) : (
              <UserPlus className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
            )}
            <span>{compactCtaLabel}</span>
          </button>

          <button
            type="button"
            data-testid="mobile-menu-toggle-btn"
            onClick={() => (mobileMenuOpen ? closeMobileMenu() : openMobileMenu())}
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileMenuOpen}
            className="w-9 h-9 flex items-center justify-center rounded-lg bg-slate-100 text-slate-800 border border-slate-200/80 dark:border-blue-800/50 dark:bg-[#08152e] dark:text-white cursor-pointer shrink-0"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Unified Genuine-Lucide Mobile Drawer */}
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
          className="lg:hidden border-t border-slate-200 dark:border-blue-900/60 bg-white dark:bg-[#040c21] px-4 py-3 space-y-3 shadow-lg"
        >
          {/* Compact status + theme + dev role strip */}
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-blue-900/50">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate min-w-0">
              {currentUser ? `${currentUser.nome} · ${permissions.shortLabel}` : `Menu · ${currentRouteLabel}`}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={darkMode ? 'Alternar para modo claro' : 'Alternar para modo escuro'}
                title={darkMode ? 'Modo claro' : 'Modo escuro'}
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-slate-100 text-slate-700 dark:bg-[#0b1836] dark:text-[#fde047] cursor-pointer shrink-0"
              >
                {darkMode ? <Sun className="w-4 h-4" strokeWidth={2} /> : <Moon className="w-4 h-4 text-[#1d4ed8]" strokeWidth={2} />}
              </button>
              {import.meta.env.DEV && (
                <select
                  value={accessMode}
                  onChange={(e) => switchRole(e.target.value as AccessMode)}
                  aria-label="Selecionar perfil de acesso mobile"
                  className="h-8 px-2 rounded-lg bg-slate-100 border border-slate-200 text-slate-900 dark:bg-[#0b1836] dark:border-blue-800/60 dark:text-white text-[11px] font-semibold cursor-pointer"
                >
                  <option value="visitante">Visitante</option>
                  <option value="comprador">Comprador</option>
                  <option value="vendedor">Vendedor</option>
                  <option value="revenda">Revenda</option>
                  <option value="admin">Admin</option>
                </select>
              )}
            </div>
          </div>

          {/* 100% Genuine Lucide Grid */}
          <div className="grid grid-cols-2 gap-2">
            {mobileItems.map((item) => {
              const badgeText = formatBadgeCount(item.badgeCount);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    navigate(item.path);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center justify-between gap-2 min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold text-left cursor-pointer transition-colors ${
                    item.active
                      ? 'bg-blue-50 text-[#1d4ed8] ring-1 ring-blue-200 dark:bg-blue-900/40 dark:text-[#7dd3fc] dark:ring-blue-500/40'
                      : 'bg-slate-50 text-slate-800 hover:bg-slate-100 dark:bg-[#08152e] dark:text-slate-100 dark:hover:bg-[#0e2046]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {renderGenuineNavIcon(
                      item.iconKey,
                      'w-4 h-4 shrink-0',
                      item.iconKey === 'favorites' && (item.badgeCount || 0) > 0,
                      siteSettings.customIconOverrides
                    )}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {badgeText && (
                    <span
                      className={`${badgeToneClass(item.badgeTone)} text-[10px] min-w-[18px] h-[18px] px-1 rounded-full inline-flex items-center justify-center font-extrabold tabular-nums shrink-0`}
                    >
                      {badgeText}
                    </span>
                  )}
                </button>
              );
            })}

            {permissions.canAccessAdmin && (
              <button
                type="button"
                onClick={() => {
                  navigate('/admin');
                  setMobileMenuOpen(false);
                }}
                className="col-span-2 flex items-center justify-between gap-2 min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-400/15 dark:text-[#fde047] dark:ring-amber-400/35 cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 shrink-0" strokeWidth={2} />
                  <span>Painel Administrativo</span>
                </span>
                {unreadPriceAlertsCount > 0 && (
                  <span className="bg-emerald-500 text-white text-[10px] min-w-[18px] h-[18px] px-1 rounded-full inline-flex items-center justify-center font-extrabold tabular-nums">
                    {unreadPriceAlertsCount}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Contact Links + PWA + Logout */}
          <div className="pt-2 border-t border-slate-200/80 dark:border-blue-900/50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <a
              href={`tel:${siteSettings.phone.replace(/\D/g, '')}`}
              className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200"
            >
              <Phone className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-[#38bdf8]" />
              <span className="tabular-nums">{siteSettings.phone}</span>
            </a>
            <a
              href={`mailto:${siteSettings.email}`}
              className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300 truncate"
            >
              <Mail className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-[#38bdf8]" />
              <span className="truncate">{siteSettings.email}</span>
            </a>
          </div>

          <PWAInstallButton variant="mobile" />

          {permissions.isAuthenticated && (
            <button
              type="button"
              onClick={() => {
                closeMobileMenu({ skipHistoryPop: true });
                logout();
              }}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-200 text-xs font-bold cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sair da Conta</span>
            </button>
          )}
        </nav>
      )}
    </header>
  );
});

Header.displayName = 'Header';
