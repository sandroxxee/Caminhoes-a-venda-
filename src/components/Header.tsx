import React, { useState, useEffect, useCallback, useRef, useMemo, memo, lazy, Suspense } from 'react';
import { useApp } from '../context/AppContext';
import type { AccessMode } from '../types';
import {
  Phone,
  Mail,
  Menu,
  X,
  Truck,
} from 'lucide-react';
import { MOBILE_SEARCH_EVENT } from '../utils/mobileNavigation';
import { PWAInstallButton } from './PWAInstallButton';

const LazyBrowserCacheCleanupModal = lazy(() =>
  import('./BrowserCacheCleanupModal').then((m) => ({
    default: m.BrowserCacheCleanupModal,
  }))
);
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
import { DynamicSiteIcon } from './Icons3D';

export const BrandTruckGraphic: React.FC<{ className?: string; logoUrl?: string }> = memo(
  ({ className = 'w-12 h-9', logoUrl }) => {
    const [failed, setFailed] = useState(false);
    const resolvedSrc = logoUrl && logoUrl.trim() ? logoUrl.trim() : '/assets/brand-logo-3d-sticker-sm.webp';
    useEffect(() => {
      setFailed(false);
    }, [resolvedSrc]);
    if (failed) {
      return <Truck className={`${className} text-[#1d4ed8] dark:text-[#38bdf8]`} strokeWidth={2} />;
    }
    return (
      <img
        src={resolvedSrc}
        alt="Logo do Portal"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} object-contain select-none`}
      />
    );
  }
);
BrandTruckGraphic.displayName = 'BrandTruckGraphic';

const renderHeader3DIcon = (
  iconKey: HeaderIconKey,
  className = 'w-7 h-7 lg:w-[30px] lg:h-[30px]',
  filled = false
) => {
  const mappedSiteKey = resolveHeaderIconToSiteIconKey(iconKey);
  const effectiveKey =
    mappedSiteKey === 'favoritos' && !filled ? 'detail-heart-idle' : mappedSiteKey;
  return (
    <span className="icon-3d-stage shrink-0">
      <DynamicSiteIcon iconKey={effectiveKey} className={className} />
    </span>
  );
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
    serverNotifications,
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
  const [cleanupModalOpen, setCleanupModalOpen] = useState(false);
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
      serverNotifications,
    });
    return countUnreadUserNotifications(list);
  }, [currentUser, chatMessages, priceAlerts, trucks, users, serverNotifications]);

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

  const launchMods = siteSettings.launchModules;
  const filterLaunchItem = useCallback(
    (item: { iconKey: HeaderIconKey }) => {
      if (!launchMods) return true;
      if (item.iconKey === 'freight' && !launchMods.showFreightNav) return false;
      if (item.iconKey === 'store' && !launchMods.showPartnersNav) return false;
      if (item.iconKey === 'plans' && !launchMods.showPlansNav) return false;
      if (item.iconKey === 'map' && !launchMods.showMapNav) return false;
      return true;
    },
    [launchMods]
  );

  const desktopItems = useMemo(
    () => resolveDesktopHeaderItems(navInput).filter(filterLaunchItem),
    [navInput, filterLaunchItem]
  );
  const mobileItems = useMemo(
    () => resolveMobileDrawerItems(navInput).filter(filterLaunchItem),
    [navInput, filterLaunchItem]
  );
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
    `btn-modern-nav ${gold ? 'btn-modern-nav-gold' : ''} group relative inline-flex items-center justify-center ${
      iconOnly ? 'w-10 px-0 rounded-xl' : 'px-3 xl:px-3.5 gap-2 rounded-xl'
    } h-10 text-[12.5px] font-semibold tracking-tight whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1d4ed8] ${
      active
        ? gold
          ? 'text-amber-800 bg-transparent dark:text-[#fde047] font-bold'
          : 'text-[#1d4ed8] bg-transparent dark:text-[#7dd3fc] font-bold'
        : gold
          ? 'text-amber-700 hover:bg-amber-50/45 dark:text-[#fde047] dark:hover:bg-white/5'
          : 'text-slate-700 hover:bg-slate-100/55 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-white/6 dark:hover:text-white'
    }`;

  const utilIconBtnClass =
    'group inline-flex items-center justify-center w-10 h-10 rounded-xl bg-transparent text-slate-600 hover:text-slate-950 hover:bg-slate-100/60 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/8 transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1d4ed8]';

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200/85 shadow-[0_2px_14px_rgba(15,23,42,0.04)] dark:bg-[#03091a]/95 dark:border-blue-950/70 dark:shadow-[0_4px_20px_rgba(0,0,0,0.55)] transition-colors duration-150">
      <div className="site-container h-[56px] lg:h-[64px] flex items-center justify-between gap-2 lg:gap-4">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => {
            if (mobileMenuOpen) setMobileMenuOpen(false);
            navigate('/');
          }}
          aria-label="Caminhões à Venda — Ir para o início"
          className="flex items-center gap-2 text-left group min-w-0 shrink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8] rounded-xl cursor-pointer"
        >
          <BrandTruckGraphic
            className="w-10 h-8 sm:w-12 sm:h-9 shrink-0 transition-transform duration-150 group-hover:scale-105"
            logoUrl={siteSettings.brandLogoUrl}
          />
          <span className="font-display italic font-black tracking-tight text-[13.5px] sm:text-[18.5px] leading-none whitespace-nowrap truncate min-w-0 max-w-full hero-line-enter">
            <span className="text-slate-900 dark:text-white">
              {(siteSettings.brandNameTop || 'CAMINHÕES').trim()}{' '}
            </span>
            <span
              data-text={(siteSettings.brandNameHighlight || 'À VENDA').trim()}
              className="text-[#1d4ed8] dark:text-[#38bdf8] hero-letter-reflect hero-letter-reflect-once"
            >
              {(siteSettings.brandNameHighlight || 'À VENDA').trim()}
            </span>
          </span>
        </button>

        {/* Zone 2: Flat Architectural Navigation (Desktop — no outer box clutter) */}
        <nav
          aria-label="Menu principal"
          data-testid="desktop-main-nav"
          className="hidden lg:flex items-center gap-1"
        >
          {desktopItems.map((item) => {
            const badgeText = formatBadgeCount(item.badgeCount);
            return (
              <button
                key={item.id}
                type="button"
                data-testid={item.testId}
                data-active={item.active ? 'true' : undefined}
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
                {renderHeader3DIcon(
                  item.iconKey,
                  'w-7 h-7 lg:w-[29px] lg:h-[29px] shrink-0',
                  item.iconKey === 'favorites' && (item.badgeCount || 0) > 0
                )}
                {!item.iconOnly && <span className="whitespace-nowrap">{item.label}</span>}
                {badgeText && (
                  <span
                    data-testid={item.badgeTestId}
                    className={`absolute -top-0.5 -right-0.5 ${badgeToneClass(item.badgeTone)} text-[10px] min-w-[17px] h-[17px] px-1 rounded-full flex items-center justify-center font-extrabold leading-none shadow-xs tabular-nums`}
                  >
                    {badgeText}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Compact Loose 3D Icon Utilities + Primary CTA (Desktop) */}
        <div className="hidden lg:flex items-center gap-1.5 shrink-0">
          {/* Theme Switcher — Loose 3D Object + Tooltip */}
          <button
            type="button"
            data-testid="theme-toggle-btn"
            onClick={toggleTheme}
            aria-label={darkMode ? 'Alternar para modo claro' : 'Alternar para modo escuro'}
            title={darkMode ? 'Modo claro (Fundo Branco)' : 'Modo escuro (Navy Escuro)'}
            className={utilIconBtnClass}
          >
            <span className="icon-3d-stage shrink-0">
              <DynamicSiteIcon
                iconKey={darkMode ? 'tema-dia' : 'tema-noite'}
                preset="header"
              />
            </span>
          </button>

          {/* Cache & Memory Cleanup Trigger */}
          <button
            type="button"
            data-testid="header-cache-clean-btn"
            onClick={() => setCleanupModalOpen(true)}
            aria-label="Limpar cache e memória"
            title="Limpar cache e memória do navegador"
            className={utilIconBtnClass}
          >
            <span className="icon-3d-stage shrink-0">
              <DynamicSiteIcon iconKey="cache" preset="header" />
            </span>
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
              className={`${utilIconBtnClass} ${contactOpen ? 'bg-slate-100/75 dark:bg-white/10' : ''}`}
            >
              <span className="icon-3d-stage shrink-0">
                <DynamicSiteIcon iconKey="contato" preset="header" />
              </span>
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

          {/* DEV Access Switcher (Development only — zero footprint in production) */}
          {import.meta.env.DEV && (
            <select
              data-testid="role-switcher-select"
              value={accessMode === 'visitante' ? 'visitante' : accessMode === 'admin' ? 'admin' : 'vendedor'}
              onChange={(e) => switchRole(e.target.value as AccessMode)}
              aria-label="Selecionar estado de acesso"
              title="Trocar acesso (modo desenvolvimento)"
              className="h-9 max-w-[116px] px-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/90 text-slate-800 dark:bg-[#0b1836] dark:border-blue-800/60 dark:text-slate-100 text-[11px] font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8] cursor-pointer shrink-0"
            >
              <option value="visitante" className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-slate-200">
                Visitante
              </option>
              <option value="vendedor" className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-white">
                Conta Logada
              </option>
              <option value="admin" className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-white">
                Admin
              </option>
            </select>
          )}

          {/* Primary CTA — Unified .btn-ui Style */}
          <button
            type="button"
            data-testid="header-primary-cta"
            onClick={() => navigate(permissions.headerCtaRoute)}
            onPointerEnter={() => prefetch(permissions.headerCtaRoute)}
            onFocus={() => prefetch(permissions.headerCtaRoute)}
            className={`group btn-ui btn-ui-sm shrink-0 ${
              permissions.canPublishListings ? 'btn-ui-success' : 'btn-ui-primary'
            }`}
          >
            <DynamicSiteIcon
              iconKey={
                permissions.canPublishListings
                  ? 'anunciar'
                  : permissions.isAuthenticated
                    ? 'caminhoes'
                    : 'cadastro'
              }
              className="w-5 h-5 shrink-0"
            />
            <span>{compactCtaLabel}</span>
          </button>

          {/* Logged-in Profile Avatar Shortcut + Loose 3D Logout Icon */}
          {currentUser ? (
            <>
              <button
                type="button"
                data-testid="header-user-status"
                onClick={() => navigate('/painel?aba=perfil')}
                aria-label={`${currentUser.nome} (${permissions.shortLabel}) — Meu Perfil`}
                title={`${currentUser.nome} · Meu Perfil`}
                className="w-9 h-9 rounded-xl overflow-hidden bg-slate-900 text-white dark:bg-[#1877f2] text-xs font-extrabold inline-flex items-center justify-center shrink-0 cursor-pointer hover:opacity-90 transition-opacity ring-1 ring-slate-200/80 dark:ring-blue-400/35"
              >
                {currentUser.avatar_url ? (
                  <img
                    src={currentUser.avatar_url}
                    alt={currentUser.nome}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  userInitials
                )}
              </button>
              <button
                type="button"
                data-testid="header-logout-btn"
                onClick={logout}
                aria-label="Sair da conta"
                title="Sair da conta"
                className="group inline-flex items-center justify-center w-10 h-10 rounded-xl bg-transparent hover:bg-red-50/70 dark:hover:bg-red-950/50 transition-colors cursor-pointer shrink-0"
              >
                <span className="icon-3d-stage shrink-0">
                  <DynamicSiteIcon iconKey="sair" preset="header" />
                </span>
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
            data-testid="mobile-header-search-btn"
            onClick={() => {
              if (mobileMenuOpen) setMobileMenuOpen(false);
              window.dispatchEvent(new CustomEvent(MOBILE_SEARCH_EVENT));
            }}
            aria-label="Busca rápida"
            className="md:hidden w-9 h-9 flex items-center justify-center rounded-xl bg-transparent cursor-pointer shrink-0 group"
          >
            <DynamicSiteIcon iconKey="busca" className="w-6 h-6" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (mobileMenuOpen) setMobileMenuOpen(false);
              navigate(permissions.headerCtaRoute);
            }}
            aria-label={compactCtaLabel}
            title={compactCtaLabel}
            className={`h-9 w-9 md:w-auto px-0 md:px-3 rounded-xl text-xs font-bold text-white inline-flex items-center justify-center md:gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              permissions.canPublishListings
                ? 'bg-[#16a34a] hover:bg-[#15803d]'
                : 'bg-[#1d4ed8] hover:bg-[#1e40af]'
            }`}
          >
            <DynamicSiteIcon
              iconKey={
                permissions.canPublishListings
                  ? 'anunciar'
                  : permissions.isAuthenticated
                    ? 'caminhoes'
                    : 'cadastro'
              }
              className="w-5 h-5 shrink-0"
            />
            <span className="sr-only md:not-sr-only">{compactCtaLabel}</span>
          </button>

          <button
            type="button"
            data-testid="mobile-menu-toggle-btn"
            onClick={() => (mobileMenuOpen ? closeMobileMenu() : openMobileMenu())}
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileMenuOpen}
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-100 text-slate-800 border border-slate-200/80 dark:border-blue-800/50 dark:bg-[#08152e] dark:text-white cursor-pointer shrink-0"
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
                className="w-9 h-9 rounded-lg inline-flex items-center justify-center bg-transparent cursor-pointer shrink-0 group"
              >
                <DynamicSiteIcon iconKey={darkMode ? 'tema-dia' : 'tema-noite'} className="w-6 h-6" />
              </button>
              <button
                type="button"
                data-testid="mobile-cache-clean-btn"
                onClick={() => {
                  closeMobileMenu({ skipHistoryPop: true });
                  setCleanupModalOpen(true);
                }}
                aria-label="Limpar cache e memória"
                title="Limpar cache e memória"
                className="w-9 h-9 rounded-lg inline-flex items-center justify-center bg-transparent cursor-pointer shrink-0 group"
              >
                <DynamicSiteIcon iconKey="cache" className="w-6 h-6" />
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

          {/* Unified Loose 3D Mobile Drawer Grid */}
          <div className="grid grid-cols-4 md:grid-cols-2 gap-2">
            {mobileItems.map((item) => {
              const badgeText = formatBadgeCount(item.badgeCount);
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-label={item.label}
                  title={item.label}
                  onClick={() => {
                    navigate(item.path);
                    setMobileMenuOpen(false);
                  }}
                  className={`group relative flex items-center justify-center md:justify-between gap-2 min-h-[48px] px-2 md:px-3 py-2 rounded-xl md:rounded-lg text-xs font-semibold text-left cursor-pointer transition-colors ${
                    item.active
                      ? 'bg-blue-50/75 text-[#1d4ed8] ring-1 ring-blue-200 dark:bg-blue-900/35 dark:text-[#7dd3fc] dark:ring-blue-500/40'
                      : 'bg-transparent text-slate-800 hover:bg-slate-100/70 dark:text-slate-100 dark:hover:bg-[#0e2046]'
                  }`}
                >
                  <span className="flex items-center justify-center md:justify-start md:gap-2.5 min-w-0">
                    {renderHeader3DIcon(
                      item.iconKey,
                      'w-6 h-6 shrink-0',
                      item.iconKey === 'favorites' && (item.badgeCount || 0) > 0
                    )}
                    <span className="sr-only md:not-sr-only truncate">{item.label}</span>
                  </span>
                  {badgeText && (
                    <span
                      className={`absolute top-1 right-1 md:static ${badgeToneClass(item.badgeTone)} text-[10px] min-w-[17px] h-[17px] px-1 rounded-full inline-flex items-center justify-center font-extrabold tabular-nums shrink-0`}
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
                aria-label="Painel Administrativo"
                title="Painel Administrativo"
                onClick={() => {
                  navigate('/admin');
                  setMobileMenuOpen(false);
                }}
                className="group relative col-span-1 md:col-span-2 flex items-center justify-center md:justify-between gap-2 min-h-[48px] px-2 md:px-3 py-2 rounded-xl md:rounded-lg text-xs font-bold bg-amber-50/60 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-400/12 dark:text-[#fde047] dark:ring-amber-400/35 cursor-pointer"
              >
                <span className="flex items-center justify-center md:justify-start md:gap-2.5">
                  <DynamicSiteIcon iconKey="admin" className="w-6 h-6 shrink-0" />
                  <span className="sr-only md:not-sr-only">Painel Administrativo</span>
                </span>
                {unreadPriceAlertsCount > 0 && (
                  <span className="absolute top-1 right-1 md:static bg-emerald-500 text-white text-[10px] min-w-[17px] h-[17px] px-1 rounded-full inline-flex items-center justify-center font-extrabold tabular-nums">
                    {unreadPriceAlertsCount}
                  </span>
                )}
              </button>
            )}

            {permissions.isAuthenticated && (
              <button
                type="button"
                aria-label="Sair da Conta"
                title="Sair da Conta"
                onClick={() => {
                  closeMobileMenu({ skipHistoryPop: true });
                  logout();
                }}
                className="group col-span-1 md:col-span-2 min-h-[48px] flex items-center justify-center gap-2 rounded-xl md:rounded-lg bg-red-50/70 hover:bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-200 text-xs font-bold cursor-pointer transition-colors"
              >
                <DynamicSiteIcon iconKey="sair" className="w-6 h-6 shrink-0" />
                <span className="sr-only md:not-sr-only">Sair da Conta</span>
              </button>
            )}
          </div>

          {/* Contact Links + PWA */}
          <div className="pt-2 border-t border-slate-200/80 dark:border-blue-900/50 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <a
                href={`tel:${siteSettings.phone.replace(/\D/g, '')}`}
                aria-label={`Ligar para ${siteSettings.phone}`}
                title={siteSettings.phone}
                className="min-w-[40px] h-10 md:w-auto md:h-auto md:px-0 rounded-xl md:rounded-none bg-slate-100 dark:bg-[#08152e] md:bg-transparent md:dark:bg-transparent inline-flex items-center justify-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200"
              >
                <Phone className="w-4 h-4 md:w-3.5 md:h-3.5 text-[#1d4ed8] dark:text-[#38bdf8]" />
                <span className="sr-only md:not-sr-only tabular-nums">{siteSettings.phone}</span>
              </a>
              <a
                href={`mailto:${siteSettings.email}`}
                aria-label={`Enviar e-mail para ${siteSettings.email}`}
                title={siteSettings.email}
                className="min-w-[40px] h-10 md:w-auto md:h-auto md:px-0 rounded-xl md:rounded-none bg-slate-100 dark:bg-[#08152e] md:bg-transparent md:dark:bg-transparent inline-flex items-center justify-center gap-1.5 font-medium text-slate-600 dark:text-slate-300 truncate"
              >
                <Mail className="w-4 h-4 md:w-3.5 md:h-3.5 text-[#1d4ed8] dark:text-[#38bdf8]" />
                <span className="sr-only md:not-sr-only truncate">{siteSettings.email}</span>
              </a>
            </div>
            <PWAInstallButton variant="compact" />
          </div>
        </nav>
      )}

      {cleanupModalOpen && (
        <Suspense fallback={null}>
          <LazyBrowserCacheCleanupModal onClose={() => setCleanupModalOpen(false)} />
        </Suspense>
      )}
    </header>
  );
});

Header.displayName = 'Header';
