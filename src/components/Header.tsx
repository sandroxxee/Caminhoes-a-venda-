import React, { useState, memo } from 'react';
import { useApp } from '../context/AppContext';
import { Phone, Mail, Menu, X } from 'lucide-react';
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
  Icon3DVideoStudio,
  Icon3DMap,
} from './Icons3D';

export const BrandTruckGraphic: React.FC<{ className?: string }> = memo(
  ({ className = 'w-16 h-12' }) => <Icon3DCaminhoes className={className} />
);

export const Header: React.FC = memo(() => {
  const { currentUser, userRole, switchRole, favorites, navigate, prefetch, activeRoute, siteSettings } =
    useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const cleanRoute = activeRoute.split('?')[0];
  const isHome = cleanRoute === '/';
  const isVideo = cleanRoute === '/animar-video';
  const isPublish = cleanRoute === '/anunciar';
  const isFavorites = cleanRoute === '/painel/favoritos';
  const isPanel = cleanRoute.startsWith('/painel') && !isFavorites;
  const isAdmin = cleanRoute.startsWith('/admin');

  const navItemClass = (active: boolean, gold = false) =>
    `btn-modern-nav ${gold ? 'btn-modern-nav-gold' : ''} relative flex flex-col items-center justify-center min-w-[76px] xl:min-w-[82px] h-[62px] px-2.5 rounded-xl text-[12px] font-bold tracking-wide cursor-pointer group shrink-0 ${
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

          <div className="flex items-center gap-3">
            <span className="hidden md:inline text-white italic font-bold text-xs tracking-wide">
              {siteSettings.tagline}
            </span>
            <svg viewBox="0 0 28 20" className="w-6 h-4 rounded-[2px] shadow-sm shrink-0" aria-label="Brasil">
              <rect width="28" height="20" fill="#009c3b" />
              <polygon points="14,2.2 25.8,10 14,17.8 2.2,10" fill="#ffdf00" />
              <circle cx="14" cy="10" r="4.3" fill="#002776" />
              <path d="M10.1 9.5C12.8 8.7 15.6 9.3 17.9 10.8" stroke="#FFFFFF" strokeWidth="1" fill="none" />
            </svg>
            <div className="flex items-center gap-1 bg-[#0b1836] px-2.5 py-0.5 rounded-md border border-blue-400/40">
              <select
                value={userRole}
                onChange={(e) => switchRole(e.target.value as any)}
                aria-label="Selecionar perfil de acesso"
                className="bg-transparent text-white text-[11px] font-bold focus:outline-none cursor-pointer"
              >
                <option value="comprador" className="bg-[#060f24] text-white">Comprador</option>
                <option value="vendedor" className="bg-[#060f24] text-white">Vendedor</option>
                <option value="revenda" className="bg-[#060f24] text-white">Revenda</option>
                <option value="admin" className="bg-[#060f24] text-white">Admin</option>
              </select>
            </div>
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

          {/* Right Action Area: Glass Dock Nav with Studio 3D Icons + Primary CTA */}
          <div className="hidden lg:flex items-center gap-3 shrink-0">
            <nav
              aria-label="Menu principal"
              className="nav-glass-dock flex items-center gap-1 p-1 rounded-2xl"
            >
              <button
                type="button"
                onClick={() => navigate('/')}
                className={navItemClass(isHome)}
              >
                <Icon3DHome className="w-8 h-8 mb-0.5 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
                <span className="text-crisp whitespace-nowrap">Início</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/anunciar')}
                onPointerEnter={() => prefetch('/anunciar')}
                onFocus={() => prefetch('/anunciar')}
                className={navItemClass(isPublish)}
              >
                <Icon3DAnnounce className="w-8 h-8 mb-0.5 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
                <span className="text-crisp whitespace-nowrap">Anunciar</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/animar-video')}
                onPointerEnter={() => prefetch('/animar-video')}
                onFocus={() => prefetch('/animar-video')}
                className={navItemClass(isVideo)}
              >
                <Icon3DVideoStudio className="w-8 h-8 mb-0.5 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
                <span className="text-crisp whitespace-nowrap">Vídeo IA</span>
              </button>

              <button
                type="button"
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

              <button
                type="button"
                onClick={() => navigate(currentUser ? '/painel' : '/login')}
                onPointerEnter={() => prefetch(currentUser ? '/painel' : '/login')}
                onFocus={() => prefetch(currentUser ? '/painel' : '/login')}
                className={navItemClass(isPanel)}
              >
                <Icon3DUser className="w-8 h-8 mb-0.5 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
                <span className="text-crisp whitespace-nowrap">{currentUser ? 'Painel' : 'Entrar'}</span>
              </button>

              {userRole === 'admin' && (
                <button
                  type="button"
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

            {/* Primary Green CTA with Borderless 3D Megaphone */}
            <button
              type="button"
              onClick={() => navigate('/anunciar')}
              onPointerEnter={() => prefetch('/anunciar')}
              onFocus={() => prefetch('/anunciar')}
              className="btn-modern-cta btn-modern-cta-green h-[58px] bg-gradient-to-b from-[#25d366] via-[#1db954] to-[#15803d] hover:from-[#2ae06d] hover:to-[#169c46] text-white px-5 rounded-xl text-[14px] xl:text-[15px] font-extrabold tracking-wide shadow-[0_4px_22px_rgba(34,197,94,0.45)] flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer group"
            >
              <Icon3DMegaphone className="w-8 h-8 group-hover:scale-115 group-hover:-rotate-6 transition-transform duration-200" />
              <span className="text-crisp">Anunciar Grátis</span>
            </button>
          </div>

          {/* Mobile Controls */}
          <div className="flex lg:hidden items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/anunciar')}
              className="btn-modern-cta btn-modern-cta-green bg-gradient-to-b from-[#22c55e] to-[#16a34a] text-white px-3.5 py-2 rounded-xl text-xs font-extrabold shadow flex items-center gap-1.5 whitespace-nowrap"
            >
              <Icon3DMegaphone className="w-6 h-6" />
              <span className="text-crisp">Anunciar</span>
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

        {/* Upgraded Mobile Drawer with Studio-Lit 3D Icons */}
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
                icon: <Icon3DHome className="w-7 h-7" />,
              },
              {
                label: 'Estoque',
                path: '/caminhoes',
                active: cleanRoute === '/caminhoes',
                icon: <Icon3DCaminhoes className="w-8 h-6" />,
              },
              {
                label: 'Vídeo IA',
                path: '/animar-video',
                active: isVideo,
                icon: <Icon3DVideoStudio className="w-7 h-7" />,
              },
              {
                label: `Favoritos (${favorites.length})`,
                path: '/painel/favoritos',
                active: isFavorites,
                icon: <Icon3DFavorites active={favorites.length > 0} className="w-7 h-7" />,
              },
              {
                label: currentUser ? 'Meu Painel' : 'Entrar',
                path: currentUser ? '/painel' : '/login',
                active: isPanel,
                icon: <Icon3DUser className="w-7 h-7" />,
              },
              {
                label: 'Revendas',
                path: '/parcerias/revendas',
                active: cleanRoute === '/parcerias/revendas',
                icon: <Icon3DStore className="w-7 h-7" />,
              },
              {
                label: 'Planos',
                path: '/planos',
                active: cleanRoute === '/planos',
                icon: <Icon3DCreditCard className="w-7 h-7" />,
              },
              {
                label: 'Mapa',
                path: '/mapa',
                active: cleanRoute === '/mapa',
                icon: <Icon3DMap className="w-7 h-7" />,
              },
            ].map((item) => (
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

            {userRole === 'admin' && (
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
          </nav>
        )}
      </div>
    </header>
  );
});

Header.displayName = 'Header';
