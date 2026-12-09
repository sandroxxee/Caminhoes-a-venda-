import React, { memo } from 'react';
import { useNavigateActions } from '../context/AppContext';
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

const CATEGORY_ITEMS = [
  { label: 'Caminhões', path: '/caminhoes?categoria=caminhoes', icon: Icon3DCaminhoes },
  { label: 'Carretas', path: '/caminhoes?categoria=carretas', icon: Icon3DCarretas },
  { label: 'Implementos', path: '/caminhoes?categoria=implementos', icon: Icon3DImplementos },
  { label: 'Ônibus', path: '/caminhoes?categoria=onibus', icon: Icon3DOnibus },
  { label: 'Utilitários', path: '/caminhoes?categoria=utilitarios', icon: Icon3DUtilitarios },
  { label: 'Máquinas Pesadas', path: '/caminhoes?categoria=maquinas', icon: Icon3DMaquinas },
  { label: 'Agrícola', path: '/caminhoes?categoria=agricola', icon: Icon3DAgricola },
  { label: 'Peças', path: '/caminhoes?categoria=pecas', icon: Icon3DPecas },
] as const;

export const CategoryRow: React.FC = memo(() => {
  const { navigate, prefetch } = useNavigateActions();

  return (
    <div className="bg-white dark:bg-transparent border-b border-slate-100/90 dark:border-transparent transition-colors duration-150">
      <div className="site-container pt-3.5 sm:pt-4 pb-2.5 sm:pb-3.5">
        <div className="cat-glass-tray">
          <div className="flex items-start justify-start sm:justify-center overflow-x-auto no-scrollbar snap-x snap-mandatory gap-4 sm:gap-6 lg:gap-8 px-2 py-2">
            {CATEGORY_ITEMS.map((cat) => {
              const Icon = cat.icon;
              return (
                <button
                  key={cat.label}
                  type="button"
                  aria-label={cat.label}
                  title={cat.label}
                  onClick={() => navigate(cat.path)}
                  onPointerEnter={() => prefetch(cat.path)}
                  onFocus={() => prefetch(cat.path)}
                  className="btn-modern-icon shrink-0 snap-start min-w-[74px] sm:min-w-[88px] lg:min-w-[96px] py-1.5 px-1.5 flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-transparent hover:bg-transparent border-0 shadow-none text-slate-900 dark:text-white group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877f2]"
                >
                  <span className="icon-3d-stage w-14 h-14 sm:w-16 sm:h-16 lg:w-18 lg:h-18 relative z-10 transition-transform duration-200 group-hover:scale-105">
                    <Icon className="w-14 h-14 sm:w-16 sm:h-16 lg:w-18 lg:h-18" />
                  </span>
                  <span className="text-[11px] sm:text-xs font-extrabold tracking-tight text-slate-800 dark:text-slate-100 group-hover:text-[#1d4ed8] dark:group-hover:text-[#fde047] leading-tight text-center whitespace-nowrap">
                    {cat.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
});

CategoryRow.displayName = 'CategoryRow';
