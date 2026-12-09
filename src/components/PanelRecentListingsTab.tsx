import React, { useMemo, useState, useEffect } from 'react';
import type { CategoriaVeiculo, TruckItem } from '../types';
import { TruckCard } from './TruckCard';
import { VEHICLE_CATEGORIES } from '../data/vehicleCatalog';
import { DynamicSiteIcon } from './Icons3D';
import { resolveCategoryIconKey } from '../utils/siteIconEngine';
import { Clock, ArrowRight, Sparkles, Filter, X } from 'lucide-react';

interface PanelRecentListingsTabProps {
  trucks: TruckItem[];
  onExploreAll: () => void;
}

export const PanelRecentListingsTab: React.FC<PanelRecentListingsTabProps> = ({
  trucks,
  onExploreAll,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'todos' | CategoriaVeiculo>('todos');
  const [highlightPulseKey, setHighlightPulseKey] = useState<string | null>(null);

  const handleCategorySelect = (category: 'todos' | CategoriaVeiculo) => {
    setSelectedCategory(category);
    setHighlightPulseKey(`${category}-${Date.now()}`);
  };

  useEffect(() => {
    if (!highlightPulseKey) return;
    const timer = setTimeout(() => {
      setHighlightPulseKey(null);
    }, 750);
    return () => clearTimeout(timer);
  }, [highlightPulseKey]);

  const recentApprovedTrucks = useMemo(() => {
    return trucks
      .filter((t) => t.status_publicacao === 'aprovado' && !t.vendido)
      .filter((t) => selectedCategory === 'todos' || t.perfil === selectedCategory)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 12);
  }, [trucks, selectedCategory]);

  const activeCategoryMeta = useMemo(() => {
    if (selectedCategory === 'todos') return null;
    return VEHICLE_CATEGORIES.find((c) => c.id === selectedCategory) || null;
  }, [selectedCategory]);

  return (
    <section
      aria-label="Últimos anúncios publicados no portal"
      data-testid="panel-recent-listings-tab"
      className="bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-3xl p-6 space-y-5 shadow-sm dark:shadow-lg transition-all"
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
          className="px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition"
        >
          <span>Ver Catálogo Completo</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Quick category filter chips with micro-animations */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
          <Filter className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
          <span>Filtrar por categoria principal:</span>
        </div>

        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filtro de categoria">
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'todos'}
            onClick={() => handleCategorySelect('todos')}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
              selectedCategory === 'todos'
                ? 'bg-[#1877f2] text-white border-[#1877f2] shadow-sm category-filter-btn-active'
                : 'bg-slate-50 dark:bg-[#050c1d] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/60 hover:bg-slate-100 dark:hover:bg-[#0b1736]'
            }`}
          >
            <span>Todas</span>
          </button>

          {VEHICLE_CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            const iconKey = resolveCategoryIconKey(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`panel-filter-category-${cat.id}`}
                onClick={() => handleCategorySelect(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-[#1877f2] text-white border-[#1877f2] shadow-sm category-filter-btn-active'
                    : 'bg-slate-50 dark:bg-[#050c1d] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/60 hover:bg-slate-100 dark:hover:bg-[#0b1736]'
                }`}
              >
                <span className="w-4 h-4 flex items-center justify-center shrink-0">
                  <DynamicSiteIcon iconKey={iconKey} preset="compact" className="w-4 h-4 object-contain" />
                </span>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Filter Notification Strip with highlight pulse */}
      {activeCategoryMeta && (
        <div
          data-testid="panel-active-category-strip"
          className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-blue-50/90 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-500/35 text-xs text-[#1d4ed8] dark:text-[#38bdf8] category-badge-pop"
        >
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 flex items-center justify-center shrink-0">
              <DynamicSiteIcon iconKey={resolveCategoryIconKey(activeCategoryMeta.id)} preset="compact" className="w-5 h-5 object-contain" />
            </span>
            <span className="font-extrabold">
              Exibindo apenas {activeCategoryMeta.label} ({recentApprovedTrucks.length} encontrado{recentApprovedTrucks.length === 1 ? '' : 's'})
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleCategorySelect('todos')}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white px-2 py-0.5 rounded-lg hover:bg-white/60 dark:hover:bg-blue-900/40 transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Remover filtro</span>
          </button>
        </div>
      )}

      {recentApprovedTrucks.length === 0 ? (
        <div className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-8 text-center space-y-2 category-filter-item-enter">
          <Sparkles className="w-7 h-7 text-[#1877f2] dark:text-[#38bdf8] mx-auto" />
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            Nenhum anúncio ativo encontrado nesta categoria.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tente selecionar “Todas” ou explorar o catálogo completo do portal.
          </p>
        </div>
      ) : (
        <div
          key={highlightPulseKey || selectedCategory}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
        >
          {recentApprovedTrucks.map((truck, idx) => (
            <div
              key={truck.id}
              style={{ animationDelay: `${Math.min(idx, 8) * 45}ms` }}
              className={`category-filter-item-enter ${highlightPulseKey ? 'category-highlight-pulse-active' : ''} rounded-2xl`}
            >
              <TruckCard truck={truck} staggerIndex={idx} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
