import React, { useState, memo } from 'react';
import { useApp } from '../context/AppContext';
import type { AccessMode } from '../types';
import { Phone, Mail, Menu, X, LogOut, UserPlus, LogIn, ShieldCheck } from 'lucide-react';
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
} from './Icons3D';

export const BrandTruckGraphic: React.FC<{ className?: string }> = memo(
  ({ className = 'w-16 h-12' }) => <Icon3DCaminhoes className={className} />
);

export const Header: React.FC = memo(() => {
  const {
    currentUser,
    accessMode,
    permissions,
    switchRole,
    logout,
    favorites,
    navigate,
    prefetch,
    activeRoute,
    siteSettings,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const cleanRoute = activeRoute.split('?')[0];
  const isHome = cleanRoute === '/';
  const isCatalog = cleanRoute === '/caminhoes';
  const isPartners = cleanRoute === '/parcerias/revendas';
  const isPublish = cleanRoute === '/anunciar';
  const isFavorites = cleanRoute === '/painel/favoritos';
  const isLogin = cleanRoute === '/login';
  const isPanel = (cleanRoute.startsWith('/painel') && !isFavorites) || cleanRoute === '/animar-video';
  const isAdmin = cleanRoute.startsWith('/admin');

  const navItemClass = (active: boolean, gold = false) =>
    `btn-modern-nav ${gold ? 'btn-modern-nav-gold' : ''} relative flex flex-col items-center justify-center min-w-[74px] xl:min-w-[80px] h-[62px] px-2.5 rounded-xl text-[12px] font-bold tracking-wide cursor-pointer group shrink-0 ${
      active
        ? 'bg-gradient-to-b from-[#1d4ed8]/95 to-[#1e3a8a]/95 text-white border-blue-400/50 shadow-[0_4px_20px_rgba(37,99,235,0.52),inset_0_1px_0_rgba(255,255,255,0.22)]'
        : gold
          ? 'bg-transparent hover:bg-white/8 text-[#fde047]'
          : 'bg-transparent hover:bg-white/8 text-slate-100 hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-50 bg-[#03091a]/98 border-b border-blue-500/30 shadow-[0_8px_32px_rgba(0,0,0,0.72)] transform-gpu">
      {/* Slim Top Utility Bar */}
      <div className="bg-[#020612] border-b border-blue-950/90 text-white text-xs py-1.5 px-4">
        <div className="max-w-7xl mx-auto flex flex-wrap justify-between items-center gap-2">
          <div className="flex items-center gap-4">
            <a
              href={`tel:${siteSettings.phone.replace(/\D/g, '')}`}
              className="flex items-center gap-1.5 font-bold text-white hover:text-[#facc15] transition-colors"
            >
              <Phone className="w-3.5 h-3.5 text-[#facc15] fill-[#facc15]" />
              <span className="tabular-nums tracking-wide">{siteSettings.phone}</span>
            </a>
            <span className="text-slate-500 hidden sm:inline">|</span>
            <a
              href={`mailto:${siteSettings.email}`}
              className="hidden sm:flex items-center gap-1.5 font-semibold text-slate-100 hover:text-white transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-[#facc15]" />
              <span>{siteSettings.email}</span>
            </a>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {currentUser ? (
              <span
                data-testid="header-user-status"
                className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${permissions.badgeClass}`}
              >
                <ShieldCheck className="w-3 h-3" />
                <span className="max-w-[160px] truncate">{currentUser.nome}</span>
                <span className="opacity-75">· {permissions.shortLabel}</span>
              </span>
            ) : (
              <span
                data-testid="header-user-status"
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-slate-700 bg-slate-900/80 text-slate-300 text-[11px] font-bold"
              >
                Visitante (Deslogado)
              </span>
            )}

            <svg viewBox="0 0 28 20" className="w-6 h-4 rounded-[2px] shadow-sm shrink-0" aria-label="Brasil">
              <rect width="28" height="20" fill="#009c3b" />
              <polygon points="14,2.2 25.8,10 14,17.8 2.2,10" fill="#ffdf00" />
              <circle cx="14" cy="10" r="4.3" fill="#002776" />
              <path d="M10.1 9.5C12.8 8.7 15.6 9.3 17.9 10.8" stroke="#FFFFFF" strokeWidth="1" fill="none" />
            </svg>

            <div className="flex items-center gap-1 bg-[#0b1836] px-2.5 py-0.5 rounded-md border border-blue-400/40">
              <select
                data-testid="role-switcher-select"
                value={accessMode}
                onChange={(e) => switchRole(e.target.value as AccessMode)}
                aria-label="Selecionar perfil de acesso"
                className="bg-transparent text-white text-[11px] font-bold focus:outline-none cursor-pointer"
              >
                <option value="visitante" className="bg-[#060f24] text-slate-200">
                  Visitante (Deslogado)
                </option>
                <option value="comprador" className="bg-[#060f24] text-white">
                  Comprador
                </option>
                <option value="vendedor" className="bg-[#060f24] text-white">
                  Vendedor
                </option>
                <option value="revenda" className="bg-[#060f24] text-white">
                  Revenda
                </option>
                <option value="admin" className="bg-[#060f24] text-white">
                  Admin
                </option>
              </select>
            </div>

            {currentUser && (
              <button
                type="button"
                data-testid="header-logout-btn"
                onClick={logout}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-red-950/60 hover:bg-red-900/70 border border-red-500/35 text-red-200 text-[11px] font-bold cursor-pointer transition-colors"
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
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5">
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2 sm:gap-3 text-left group min-w-0 shrink focus:outline-none cursor-pointer"
          >
            <div className="icon-3d-stage w-12 h-10 sm:w-20 sm:h-15 px-1 sm:px-1.5 shrink-0">
              <BrandTruckGraphic className="w-10 h-8 sm:w-18 sm:h-13 group-hover:scale-108 transition-transform duration-200" />
            </div>
            <div className="min-w-0">
              <div className="font-display italic font-black tracking-tight leading-[0.94] text-lg sm:text-[26px] text-white text-crisp whitespace-nowrap">
                CAMINHÕES
              </div>
              <div className="font-display italic font-black tracking-tight leading-[0.95] text-lg sm:text-[26px] text-[#38bdf8] text-crisp whitespace-nowrap">
                À VENDA
              </div>
              <div className="hidden sm:block text-[11px] sm:text-xs text-slate-100 font-semibold tracking-wide mt-0.5 whitespace-nowrap text-crisp">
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
                <Icon3DHome className="w-8 h-8 mb-0.5 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
                <span className="text-crisp whitespace-nowrap">Início</span>
              </button>

              {/* Visitante e Comprador veem Estoque diretamente no menu principal */}
              {(!permissions.isAuthenticated || permissions.mode === 'comprador') && (
                <button
                  type="button"
                  data-testid="nav-estoque"
                  onClick={() => navigate('/caminhoes')}
                  onPointerEnter={() => prefetch('/caminhoes')}
                  className={navItemClass(isCatalog)}
                >
                  <Icon3DCaminhoes className="w-9 h-7 mb-1 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
                  <span className="text-crisp whitespace-nowrap">Estoque</span>
                </button>
              )}

              {/* Visitante e Revenda veem Revendas no topo */}
              {(!permissions.isAuthenticated || permissions.mode === 'revenda') && (
                <button
                  type="button"
                  data-testid="nav-revendas"
                  onClick={() => navigate('/parcerias/revendas')}
                  onPointerEnter={() => prefetch('/parcerias/revendas')}
                  className={navItemClass(isPartners)}
                >
                  <Icon3DStore className="w-8 h-8 mb-0.5 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
                  <span className="text-crisp whitespace-nowrap">Revendas</span>
                </button>
              )}

              {/* Somente Vendedor, Revenda e Admin (logados) veem Anunciar no menu */}
              {permissions.canPublishListings && (
                <button
                  type="button"
                  data-testid="nav-anunciar"
                  onClick={() => navigate('/anunciar')}
                  onPointerEnter={() => prefetch('/anunciar')}
                  onFocus={() => prefetch('/anunciar')}
                  className={navItemClass(isPublish)}
                >
                  <Icon3DAnnounce className="w-8 h-8 mb-0.5 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
                  <span className="text-crisp whitespace-nowrap">Anunciar</span>
                </button>
              )}

              {/* Somente usuários logados veem Favoritos */}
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
                    className="w-8 h-8 mb-0.5 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200"
                  />
                  <span className="text-crisp whitespace-nowrap">Favoritos</span>
                  {favorites.length > 0 && (
                    <span className="absolute top-1 right-1.5 bg-red-500 text-white text-[10px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center font-extrabold shadow tabular-nums">
                      {favorites.length}
                    </span>
                  )}
                </button>
              )}

              {/* Logado vê Painel; Deslogado vê Entrar */}
              {permissions.isAuthenticated ? (
                <button
                  type="button"
                  data-testid="nav-painel"
                  onClick={() => navigate('/painel')}
                  onPointerEnter={() => prefetch('/painel')}
                  onFocus={() => prefetch('/painel')}
                  className={navItemClass(isPanel)}
                >
                  <Icon3DUser className="w-8 h-8 mb-0.5 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
                  <span className="text-crisp whitespace-nowrap">Painel</span>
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
                  <Icon3DUser className="w-8 h-8 mb-0.5 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
                  <span className="text-crisp whitespace-nowrap">Entrar</span>
                </button>
              )}

              {/* Somente Admin logado vê botão Admin */}
              {permissions.canAccessAdmin && (
                <button
                  type="button"
                  data-testid="nav-admin"
                  onClick={() => navigate('/admin')}
                  onPointerEnter={() => prefetch('/admin')}
                  onFocus={() => prefetch('/admin')}
                  className={navItemClass(isAdmin, true)}
                >
                  <Icon3DAdminShield className="w-8 h-8 mb-0.5 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
                  <span className="text-crisp whitespace-nowrap">Admin</span>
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
                <Icon3DMegaphone className="w-8 h-8 group-hover:scale-115 group-hover:-rotate-6 transition-transform duration-200" />
              ) : permissions.isAuthenticated ? (
                <Icon3DCaminhoes className="w-9 h-7 group-hover:scale-110 transition-transform duration-200" />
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
              className="btn-modern-icon p-2.5 rounded-xl bg-[#08152e] border border-blue-500/35 text-white"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Role-Aware Mobile Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Menu mobile"
            className="lg:hidden mt-3 pt-3 border-t border-blue-900/60 grid grid-cols-2 gap-2.5 pb-2"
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
                label: 'Meu Painel',
                path: '/painel',
                active: isPanel,
                show: permissions.isAuthenticated,
                icon: <Icon3DUser className="w-7 h-7" />,
              },
              {
                label: 'Entrar',
                path: '/login',
                active: isLogin,
                show: !permissions.isAuthenticated,
                icon: <LogIn className="w-5 h-5 text-[#38bdf8]" />,
              },
              {
                label: 'Criar Conta',
                path: '/cadastro',
                active: cleanRoute === '/cadastro',
                show: !permissions.isAuthenticated,
                icon: <UserPlus className="w-5 h-5 text-[#4ade80]" />,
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
                      ? 'bg-blue-700/45 border-blue-400/60 text-white'
                      : 'bg-[#08152e] border-blue-500/20 text-slate-100'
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
                className={`btn-modern-cat col-span-2 flex items-center gap-2.5 p-2.5 rounded-xl text-sm font-bold text-[#fde047] group cursor-pointer ${
                  isAdmin ? 'bg-blue-800/60 border-[#facc15]/60' : 'bg-blue-950/80 border-amber-400/25'
                }`}
              >
                <span className="icon-3d-stage w-10 h-10 shrink-0">
                  <Icon3DAdminShield className="w-7 h-7" />
                </span>
                <span className="text-crisp">Painel Administrativo</span>
              </button>
            )}

            {permissions.isAuthenticated && (
              <button
                type="button"
                onClick={() => {
                  logout();
                  setMobileMenuOpen(false);
                }}
                className="col-span-2 flex items-center justify-center gap-2 p-2.5 rounded-xl bg-red-950/60 border border-red-500/35 text-red-200 text-xs font-extrabold cursor-pointer"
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
