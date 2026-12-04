import React, { memo } from 'react';
import { useApp } from '../context/AppContext';
import {
  Icon3DCaminhoes,
  Icon3DImplementos,
  Icon3DPecas,
  Icon3DServicos,
  Icon3DAcessorios,
  Icon3DMaquinas,
  Icon3DOnibus,
  Icon3DUtilitarios,
} from './Icons3D';

const NAV_CATEGORIES = [
  { label: 'Caminhões', path: '/caminhoes?categoria=caminhoes', match: 'categoria=caminhoes', icon: Icon3DCaminhoes },
  { label: 'Implementos', path: '/caminhoes?categoria=implementos', match: 'categoria=implementos', icon: Icon3DImplementos },
  { label: 'Peças', path: '/caminhoes?categoria=pecas', match: 'categoria=pecas', icon: Icon3DPecas },
  { label: 'Serviços', path: '/parcerias/revendas', match: '/parcerias/revendas', icon: Icon3DServicos },
  { label: 'Acessórios', path: '/caminhoes', match: '__acessorios__', icon: Icon3DAcessorios },
  { label: 'Máquinas Pesadas', path: '/caminhoes?categoria=maquinas', match: 'categoria=maquinas', icon: Icon3DMaquinas },
  { label: 'Ônibus', path: '/caminhoes', match: '__onibus__', icon: Icon3DOnibus },
  { label: 'Utilitários', path: '/caminhoes', match: '__utilitarios__', icon: Icon3DUtilitarios },
] as const;

interface NavbarProps {
  onCollapse?: () => void;
}

export const Navbar: React.FC<NavbarProps> = memo(({ onCollapse }) => {
  const { navigate, prefetch, activeRoute } = useApp();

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
            const isActive = activeRoute.includes(cat.match);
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
