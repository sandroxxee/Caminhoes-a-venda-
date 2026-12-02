import React, { useState, memo } from 'react';
import { useApp } from '../context/AppContext';
import type { AccessMode } from '../types';
import { Phone, Mail, Menu, X, LogOut, UserPlus, LogIn, ShieldCheck, Sun, Moon } from 'lucide-react';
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
} from './Icons3D';
import { PWAInstallButton } from './PWAInstallButton';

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
    accessMode,
    permissions,
    switchRole,
    logout,
    favorites,
    unreadPriceAlertsCount,
    navigate,
    prefetch,
    activeRoute,
    siteSettings,
    darkMode,
    toggleTheme,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const cleanRoute = activeRoute.split('?')[0];
  const isHome = cleanRoute === '/';
  const isCatalog = cleanRoute === '/caminhoes';
  const isPartners = cleanRoute === '/parcerias/revendas';
  const isPublish = cleanRoute === '/anunciar';
  const isFavorites = cleanRoute === '/painel/favoritos';
  const isLogin = cleanRoute === '/login';
  const isPanel = (cleanRoute.startsWith('/painel') && !isFavorites && cleanRoute !== '/painel/artes') || cleanRoute === '/animar-video';
  const isCreativeStudio = cleanRoute === '/painel/artes';
  const isAdmin = cleanRoute.startsWith('/admin');

  const navItemClass = (active: boolean, gold = false) =>
    `btn-modern-nav ${gold ? 'btn-modern-nav-gold' : ''} relative flex flex-col items-center justify-center min-w-[74px] xl:min-w-[82px] h-[60px] px-3 rounded-xl text-[12px] font-bold tracking-wide cursor-pointer group shrink-0 ${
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
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2 sm:gap-3 text-left group min-w-0 shrink focus:outline-none cursor-pointer"
          >
            <div className="icon-3d-stage w-12 h-10 sm:w-20 sm:h-14 px-1 sm:px-1.5 shrink-0">
              <BrandTruckGraphic className="w-10 h-8 sm:w-18 sm:h-13" />
            </div>
            <div className="min-w-0">
              <div className="font-display italic font-black tracking-tight leading-[0.94] text-lg sm:text-[26px] text-slate-900 dark:text-white text-crisp whitespace-nowrap">
                CAMINHÕES
              </div>
              <div className="font-display italic font-black tracking-tight leading-[0.95] text-lg sm:text-[26px] text-[#1d4ed8] dark:text-[#38bdf8] text-crisp whitespace-nowrap">
                À VENDA
              </div>
              <div className="hidden sm:block text-[11px] sm:text-xs text-slate-600 dark:text-slate-100 font-semibold tracking-wide mt-0.5 whitespace-nowrap text-crisp">
                {siteSettings.brandSubtitle}
              </div>
            </div>
          </button>

          {/* Right Action Area: Role-Aware Glass Dock Nav + Primary CTA */}
          <div className="hidden lg:flex items-center gap-3 shrink-0">
            <nav
              aria-label="Menu principal"
              data-testid="desktop-main-nav"
              className="nav-glass-dock flex items-center gap-1 p-1 rounded-2xl"
            >
              {/* Sempre visível: Início */}
              <button
                type="button"
                onClick={() => navigate('/')}
                className={navItemClass(isHome)}
              >
                <Icon3DHome className="w-8 h-8 mb-0.5" />
                <span className="text-crisp whitespace-nowrap">Início</span>
              </button>

              {/* Estoque sempre acessível no menu principal */}
              <button
                type="button"
                data-testid="nav-estoque"
                onClick={() => navigate('/caminhoes')}
                onPointerEnter={() => prefetch('/caminhoes')}
                className={navItemClass(isCatalog)}
              >
                <Icon3DCaminhoes className="w-9 h-7 mb-1" />
                <span className="text-crisp whitespace-nowrap">Estoque</span>
              </button>

              {/* Visitante e Revenda veem Revendas no topo */}
              {(!permissions.isAuthenticated || permissions.mode === 'revenda') && (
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
              )}

              {/* Somente usuários logados veem Favoritos e Estúdio de Artes & Reels IA */}
              {permissions.isAuthenticated && (
                <button
                  type="button"
                  data-testid="nav-artes-reels"
                  onClick={() => navigate('/painel/artes')}
                  onPointerEnter={() => prefetch('/painel/artes')}
                  onFocus={() => prefetch('/painel/artes')}
                  className={navItemClass(isCreativeStudio)}
                >
                  <Icon3DSparklesAI className="w-8 h-8 mb-0.5" />
                  <span className="text-crisp whitespace-nowrap">Artes IA</span>
                </button>
              )}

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
                    className="w-8 h-8 mb-0.5"
                  />
                  <span className="text-crisp whitespace-nowrap">Favoritos</span>
                  {favorites.length > 0 && (
                    <span className="absolute top-1 right-1.5 bg-red-500 text-white text-[10px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center font-extrabold shadow tabular-nums">
                      {favorites.length}
                    </span>
                  )}
                </button>
              )}

              {/* Botão único de acesso: Admin (para administrador), Painel (demais logados) ou Entrar (visitante) */}
              {permissions.canAccessAdmin ? (
                <button
                  type="button"
                  data-testid="nav-admin"
                  title={
                    unreadPriceAlertsCount > 0
                      ? `${unreadPriceAlertsCount} alerta(s) de redução de preço`
                      : undefined
                  }
                  onClick={() => navigate('/admin')}
                  onPointerEnter={() => prefetch('/admin')}
                  onFocus={() => prefetch('/admin')}
                  className={navItemClass(isAdmin || isPanel, true)}
                >
                  <Icon3DAdminShield className="w-8 h-8 mb-0.5" />
                  <span className="text-crisp whitespace-nowrap">Admin</span>
                  {unreadPriceAlertsCount > 0 && (
                    <span
                      data-testid="header-price-alerts-badge"
                      className="absolute top-1 right-1.5 bg-emerald-500 text-white text-[10px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center font-extrabold shadow tabular-nums"
                    >
                      {unreadPriceAlertsCount}
                    </span>
                  )}
                </button>
              ) : permissions.isAuthenticated ? (
                <button
                  type="button"
                  data-testid="nav-painel"
                  title={
                    unreadPriceAlertsCount > 0
                      ? `${unreadPriceAlertsCount} alerta(s) de redução de preço`
                      : undefined
                  }
                  onClick={() => navigate('/painel')}
                  onPointerEnter={() => prefetch('/painel')}
                  onFocus={() => prefetch('/painel')}
                  className={navItemClass(isPanel)}
                >
                  <Icon3DUser className="w-8 h-8 mb-0.5" />
                  <span className="text-crisp whitespace-nowrap">Painel</span>
                  {unreadPriceAlertsCount > 0 && (
                    <span
                      data-testid="header-price-alerts-badge"
                      className="absolute top-1 right-1.5 bg-emerald-500 text-white text-[10px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center font-extrabold shadow tabular-nums"
                    >
                      {unreadPriceAlertsCount}
                    </span>
                  )}
                </button>
              ) : (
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
              onClick={() => navigate(permissions.headerCtaRoute)}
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
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
              aria-expanded={mobileMenuOpen}
              className="btn-modern-icon p-2.5 rounded-xl bg-slate-100 text-slate-800 border border-slate-200 dark:border-transparent dark:bg-[#08152e] dark:text-white"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Role-Aware Mobile Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Menu mobile"
            className="lg:hidden mt-3 pt-3 border-t border-slate-200 dark:border-blue-900/60 grid grid-cols-2 gap-2.5 pb-2"
          >
            {[
              {
                label: 'Início',
                path: '/',
                active: isHome,
                show: true,
                icon: <Icon3DHome className="w-7 h-7" />,
              },
              {
                label: 'Estoque',
                path: '/caminhoes',
                active: isCatalog,
                show: true,
                icon: <Icon3DCaminhoes className="w-8 h-6" />,
              },
              {
                label: 'Artes & Reels IA',
                path: '/painel/artes',
                active: isCreativeStudio,
                show: permissions.isAuthenticated,
                icon: <Icon3DSparklesAI className="w-7 h-7" />,
              },
              {
                label: 'Anunciar',
                path: '/anunciar',
                active: isPublish,
                show: permissions.canPublishListings,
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
                label:
                  unreadPriceAlertsCount > 0
                    ? `Meu Painel (${unreadPriceAlertsCount})`
                    : 'Meu Painel',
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
                  logout();
                  setMobileMenuOpen(false);
                }}
                className="col-span-2 flex items-center justify-center gap-2 p-2.5 rounded-xl bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-200 text-xs font-extrabold cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sair da Conta</span>
              </button>
            )}
          </nav>
        )}
      </div>
    </header>
  );
});

Header.displayName = 'Header';
