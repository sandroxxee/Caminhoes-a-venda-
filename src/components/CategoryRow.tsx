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
    <div className="bg-white dark:bg-transparent border-b border-slate-100 dark:border-transparent transition-colors duration-150">
      <div className="site-container pt-5 pb-3">
        <div className="cat-glass-tray rounded-3xl py-1">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 sm:gap-3">
            {CATEGORY_ITEMS.map((cat) => {
              const Icon = cat.icon;
              return (
                <button
                  key={cat.label}
                  type="button"
                  onClick={() => navigate(cat.path)}
                  onPointerEnter={() => prefetch(cat.path)}
                  onFocus={() => prefetch(cat.path)}
                  className="btn-modern-cat flex flex-col items-center justify-center py-3 px-2 rounded-2xl bg-transparent text-slate-900 dark:text-white group cursor-pointer"
                >
                  <div className="icon-3d-stage mb-2 w-[72px] h-[54px] relative z-10">
                    <Icon className="w-15 h-11" />
                  </div>
                  <span className="text-[12.5px] font-bold tracking-wide whitespace-nowrap text-slate-800 dark:text-slate-100 text-crisp group-hover:text-[#1d4ed8] dark:group-hover:text-[#fde047] transition-colors duration-150 relative z-10">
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
