import React, { memo } from 'react';
import { useApp } from '../context/AppContext';
import {
  Icon3DCaminhoes,
  Icon3DCarretas,
  Icon3DImplementos,
  Icon3DOnibus,
  Icon3DUtilitarios,
  Icon3DMaquinas,
  Icon3DAgricola,
  Icon3DPecas,
} from './Icons3D';

const NAV_CATEGORIES = [
  { label: 'Caminhões', path: '/caminhoes?categoria=caminhoes', match: 'categoria=caminhoes', altPath: '/caminhoes', icon: Icon3DCaminhoes },
  { label: 'Carretas', path: '/caminhoes?categoria=carretas', match: 'categoria=carretas', altPath: '/carretas', icon: Icon3DCarretas },
  { label: 'Implementos', path: '/caminhoes?categoria=implementos', match: 'categoria=implementos', altPath: '/implementos', icon: Icon3DImplementos },
  { label: 'Ônibus', path: '/caminhoes?categoria=onibus', match: 'categoria=onibus', altPath: '/onibus', icon: Icon3DOnibus },
  { label: 'Utilitários', path: '/caminhoes?categoria=utilitarios', match: 'categoria=utilitarios', altPath: '/utilitarios', icon: Icon3DUtilitarios },
  { label: 'Máquinas Pesadas', path: '/caminhoes?categoria=maquinas', match: 'categoria=maquinas', altPath: '/maquinas', icon: Icon3DMaquinas },
  { label: 'Agrícola', path: '/caminhoes?categoria=agricola', match: 'categoria=agricola', altPath: '/agricola', icon: Icon3DAgricola },
  { label: 'Peças', path: '/caminhoes?categoria=pecas', match: 'categoria=pecas', altPath: '/pecas', icon: Icon3DPecas },
] as const;

interface NavbarProps {
  onCollapse?: () => void;
}

export const Navbar: React.FC<NavbarProps> = memo(({ onCollapse }) => {
  const { navigate, prefetch, activeRoute } = useApp();
  const cleanActivePath = activeRoute.split('?')[0];

  return (
    <nav
      aria-label="Categorias"
      data-testid="category-navbar"
      className="bg-white border-b border-slate-200/80 dark:bg-[#050d22] dark:border-blue-950/75 py-1.5 shadow-2xs dark:shadow-md transition-colors duration-150"
    >
      <div className="site-container">
        <div className="flex items-center justify-start sm:justify-center gap-3.5 sm:gap-6 lg:gap-7 overflow-x-auto scrollbar-none py-1.5">
          {NAV_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isActive =
              activeRoute.includes(cat.match) ||
              (cat.altPath !== '/caminhoes' && cleanActivePath === cat.altPath);
            return (
              <button
                key={cat.label}
                type="button"
                aria-label={cat.label}
                aria-pressed={isActive}
                title={cat.label}
                onClick={() => {
                  navigate(cat.path);
                  onCollapse?.();
                }}
                onPointerEnter={() => prefetch(cat.path)}
                onFocus={() => prefetch(cat.path)}
                className={`btn-modern-icon relative flex flex-col items-center justify-center gap-1 min-w-[68px] sm:min-w-[82px] py-1.5 px-1.5 rounded-2xl bg-transparent hover:bg-transparent border-0 shadow-none group shrink-0 cursor-pointer transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877f2] ${
                  isActive
                    ? 'scale-105 text-[#1d4ed8] dark:text-[#fde047]'
                    : 'text-slate-800 dark:text-white'
                }`}
              >
                <span className="icon-3d-stage w-12 h-12 sm:w-14 sm:h-14 lg:w-16 lg:h-16 relative z-10 transition-transform duration-150 group-hover:scale-105">
                  <Icon className="w-12 h-12 sm:w-14 sm:h-14 lg:w-16 lg:h-16" />
                </span>
                <span className="text-[11px] sm:text-xs font-extrabold tracking-tight leading-tight whitespace-nowrap">
                  {cat.label}
                </span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-2 right-2 h-[3px] rounded-full bg-gradient-to-r from-[#1d4ed8] via-[#38bdf8] to-[#1d4ed8] dark:from-[#38bdf8] dark:via-[#fde047] dark:to-[#38bdf8]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
});

Navbar.displayName = 'Navbar';
