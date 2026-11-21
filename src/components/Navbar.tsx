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

export const Navbar: React.FC = memo(() => {
  const { navigate, prefetch, activeRoute } = useApp();

  return (
    <nav aria-label="Categorias" className="bg-[#050d22] border-b border-blue-500/25 py-2 shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 overflow-x-auto scrollbar-none">
          {NAV_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isActive = activeRoute.includes(cat.match);
            return (
              <button
                key={cat.label}
                type="button"
                onClick={() => navigate(cat.path)}
                onPointerEnter={() => prefetch(cat.path)}
                onFocus={() => prefetch(cat.path)}
                className={`btn-modern-cat flex flex-col items-center justify-center min-w-[112px] py-1.5 px-2.5 rounded-xl text-white group shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-blue-700/35 border-blue-400/55 shadow-[0_0_16px_rgba(56,189,248,0.22)]'
                    : 'bg-transparent'
                }`}
              >
                <div className="icon-3d-stage mb-1 w-14 h-10 transform-gpu relative z-10">
                  <Icon className="w-12 h-8.5 group-hover:scale-115 group-hover:-translate-y-0.5 transition-transform duration-200" />
                </div>
                <span
                  className={`text-xs font-bold tracking-wide whitespace-nowrap text-crisp transition-colors duration-150 relative z-10 ${
                    isActive ? 'text-[#fde047]' : 'text-slate-100 group-hover:text-[#fde047]'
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
