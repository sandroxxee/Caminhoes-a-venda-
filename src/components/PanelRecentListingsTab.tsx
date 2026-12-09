import React, { useMemo, useState } from 'react';
import type { CategoriaVeiculo, TruckItem } from '../types';
import { TruckCard } from './TruckCard';
import { VEHICLE_CATEGORIES } from '../data/vehicleCatalog';
import { Clock, ArrowRight, Sparkles } from 'lucide-react';

interface PanelRecentListingsTabProps {
  trucks: TruckItem[];
  onExploreAll: () => void;
}

export const PanelRecentListingsTab: React.FC<PanelRecentListingsTabProps> = ({
  trucks,
  onExploreAll,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'todos' | CategoriaVeiculo>('todos');

  const recentApprovedTrucks = useMemo(() => {
    return trucks
      .filter((t) => t.status_publicacao === 'aprovado' && !t.vendido)
      .filter((t) => selectedCategory === 'todos' || t.perfil === selectedCategory)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 12);
  }, [trucks, selectedCategory]);

  return (
    <section
      aria-label="Últimos anúncios publicados no portal"
      data-testid="panel-recent-listings-tab"
      className="bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-3xl p-6 space-y-5 shadow-sm dark:shadow-lg"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-blue-500/20">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-[#1877f2] dark:text-[#38bdf8]" />
              Últimos Anúncios Publicados
            </h2>
            <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 text-[11px] font-extrabold text-[#1d4ed8] dark:text-[#38bdf8] tabular-nums">
              {recentApprovedTrucks.length} recentes
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Confira as novidades recém-adicionadas no catálogo por vendedores e revendas parceiras.
          </p>
        </div>

        <button
          type="button"
          data-testid="panel-recent-view-all-btn"
          onClick={onExploreAll}
          className="px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <span>Ver Catálogo Completo</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Quick category filter chips */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedCategory('todos')}
          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
            selectedCategory === 'todos'
              ? 'bg-[#1877f2] text-white border-[#1877f2]'
              : 'bg-slate-50 dark:bg-[#050c1d] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/60'
          }`}
        >
          Todas Categorias
        </button>
        {VEHICLE_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCategory(cat.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
              selectedCategory === cat.id
                ? 'bg-[#1877f2] text-white border-[#1877f2]'
                : 'bg-slate-50 dark:bg-[#050c1d] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/60'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {recentApprovedTrucks.length === 0 ? (
        <div className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-8 text-center space-y-2">
          <Sparkles className="w-7 h-7 text-[#1877f2] dark:text-[#38bdf8] mx-auto" />
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            Nenhum anúncio ativo encontrado nesta categoria.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tente selecionar “Todas Categorias” ou explorar o catálogo completo.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {recentApprovedTrucks.map((truck, idx) => (
            <TruckCard key={truck.id} truck={truck} staggerIndex={idx} />
          ))}
        </div>
      )}
    </section>
  );
};
