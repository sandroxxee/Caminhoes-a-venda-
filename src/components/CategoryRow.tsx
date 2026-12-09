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
          <div className="flex items-center justify-start sm:justify-center overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3.5 sm:gap-5 lg:gap-7 px-1 py-1.5">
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
                  className="btn-modern-icon shrink-0 snap-start w-12 h-12 sm:w-14 sm:h-14 lg:w-15 lg:h-15 flex items-center justify-center rounded-2xl bg-transparent hover:bg-transparent border-0 shadow-none text-slate-900 dark:text-white group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877f2]"
                >
                  <span className="icon-3d-stage w-11 h-11 sm:w-13 sm:h-13 lg:w-14 lg:h-14 relative z-10">
                    <Icon className="w-11 h-11 sm:w-13 sm:h-13 lg:w-14 lg:h-14" />
                  </span>
                  <span className="sr-only">{cat.label}</span>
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
