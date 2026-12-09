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
        <div className="flex items-center justify-between gap-2 overflow-x-auto scrollbar-none">
          {NAV_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isActive =
              activeRoute.includes(cat.match) ||
              (cat.altPath !== '/caminhoes' && cleanActivePath === cat.altPath);
            return (
              <button
                key={cat.label}
                type="button"
                onClick={() => {
                  navigate(cat.path);
                  onCollapse?.();
                }}
                onPointerEnter={() => prefetch(cat.path)}
                onFocus={() => prefetch(cat.path)}
                className={`btn-modern-cat flex flex-col items-center justify-center min-w-[108px] py-1 px-2.5 rounded-xl group shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-blue-50 text-[#1d4ed8] dark:bg-blue-700/35 dark:text-[#fde047] dark:shadow-[0_0_16px_rgba(56,189,248,0.18)]'
                    : 'bg-transparent text-slate-800 dark:text-white'
                }`}
              >
                <div className="icon-3d-stage mb-0.5 w-12 h-9 relative z-10">
                  <Icon className="w-11 h-8" />
                </div>
                <span
                  className={`text-xs font-bold tracking-wide whitespace-nowrap text-crisp transition-colors duration-150 relative z-10 ${
                    isActive
                      ? 'text-[#1d4ed8] dark:text-[#fde047]'
                      : 'text-slate-700 group-hover:text-[#1d4ed8] dark:text-slate-100 dark:group-hover:text-[#fde047]'
                  }`}
                >
                  {cat.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
});

Navbar.displayName = 'Navbar';
