import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { OptimizedImage } from '../components/OptimizedImage';
import { MapPin, ArrowLeft, Search, RotateCcw, ArrowRight, Compass } from 'lucide-react';
import type { CategoriaVeiculo } from '../types';
import {
  BRAZIL_REGIONS,
  computeUfInventoryStats,
  type BrazilRegionName,
} from '../utils/regionalStats';

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});

export const MapPage: React.FC = () => {
  const { trucks, navigate } = useApp();

  const [selectedRegion, setSelectedRegion] = useState<BrazilRegionName | 'todas'>('todas');
  const [selectedUf, setSelectedUf] = useState<string>('');
  const [category, setCategory] = useState<CategoriaVeiculo | 'todos'>('todos');
  const [searchTerm, setSearchTerm] = useState('');

  const summary = useMemo(
    () =>
      computeUfInventoryStats(trucks, {
        category,
        searchTerm,
        selectedRegion,
        selectedUf,
      }),
    [trucks, category, searchTerm, selectedRegion, selectedUf]
  );

  const visibleRegions = useMemo(() => {
    if (selectedRegion === 'todas') return summary.regionStats;
    return summary.regionStats.filter((r) => r.region === selectedRegion);
  }, [summary.regionStats, selectedRegion]);

  const handleToggleUf = (uf: string) => {
    setSelectedUf((prev) => (prev === uf ? '' : uf));
  };

  const clearFilters = () => {
    setSelectedRegion('todas');
    setSelectedUf('');
    setCategory('todos');
    setSearchTerm('');
  };

  const hasActiveFilters =
    selectedRegion !== 'todas' || Boolean(selectedUf) || category !== 'todos' || Boolean(searchTerm.trim());

  return (
    <div className="site-container py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-[#09132b] p-5 sm:p-6 rounded-3xl shadow-sm dark:shadow-lg border border-slate-200 dark:border-blue-500/30">
        <div>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="text-xs font-bold text-blue-700 dark:text-[#38bdf8] flex items-center gap-1 mb-1 cursor-pointer hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Início
          </button>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <MapPin className="w-6 h-6 text-red-500 dark:text-red-400" /> Mapa Interativo por Estado &amp; Região
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            {summary.totalVehicles} veículo(s) publicados em {summary.activeUfsCount} estado(s). Clique em qualquer UF para filtrar o estoque ao lado.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedUf && (
            <button
              type="button"
              data-testid="map-open-catalog-uf-btn"
              onClick={() => navigate(`/caminhoes?estado=${selectedUf}`)}
              className="px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold flex items-center gap-1.5 shadow cursor-pointer"
            >
              Ver Catálogo {selectedUf} <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Limpar Filtros
            </button>
          )}
        </div>
      </div>

      {/* Synchronized Filter Bar */}
      <div className="bg-white dark:bg-[#09132b] p-4 rounded-2xl border border-slate-200 dark:border-blue-500/30 grid grid-cols-1 md:grid-cols-3 items-center gap-3 shadow-xs dark:shadow-none">
        <div className="relative w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Buscar por modelo, cidade ou estado no mapa"
            data-testid="map-search-input"
            placeholder="Buscar cidade, marca ou modelo..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-9 pr-3 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
          />
        </div>

        <select
          aria-label="Filtrar mapa por categoria"
          data-testid="map-category-select"
          value={category}
          onChange={(e) => setCategory(e.target.value as CategoriaVeiculo | 'todos')}
          className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
        >
          <option value="todos">Todas as Categorias</option>
          <option value="caminhoes">Caminhões</option>
          <option value="carretas">Carretas</option>
          <option value="implementos">Implementos</option>
          <option value="maquinas">Máquinas</option>
          <option value="pecas">Peças</option>
        </select>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedRegion('todas')}
            className={`px-2.5 py-2 rounded-xl text-[11px] font-extrabold border cursor-pointer ${
              selectedRegion === 'todas'
                ? 'bg-[#1877f2] border-blue-500 text-white'
                : 'bg-slate-50 dark:bg-[#050c1d] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-300 hover:border-blue-500 dark:hover:border-[#38bdf8]'
            }`}
          >
            Todas ({summary.totalVehicles})
          </button>
          {BRAZIL_REGIONS.map((region) => {
            const stat = summary.regionStats.find((r) => r.region === region);
            return (
              <button
                key={region}
                type="button"
                data-testid={`map-region-btn-${region}`}
                onClick={() => {
                  setSelectedRegion((prev) => (prev === region ? 'todas' : region));
                  setSelectedUf('');
                }}
                className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                  selectedRegion === region
                    ? 'bg-[#1877f2] border-blue-500 text-white'
                    : 'bg-slate-50 dark:bg-[#050c1d] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-300 hover:border-blue-500 dark:hover:border-[#38bdf8]'
                }`}
              >
                {region} ({stat?.count || 0})
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content: Regional/UF Interactive Grid + Synchronized Vehicle Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Regional Grid */}
        <div className="lg:col-span-8 space-y-5">
          {visibleRegions.map((reg) => (
            <section
              key={reg.region}
              aria-label={`Região ${reg.region}`}
              className="bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-3xl p-5 space-y-4 shadow-sm dark:shadow-lg"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-blue-500/20">
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-blue-600 dark:text-[#38bdf8]" />
                  <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                    Região {reg.region}
                  </h2>
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-[#38bdf8] border border-blue-200 dark:border-blue-500/30">
                    {reg.count} veículo(s)
                  </span>
                </div>
                {reg.minPrice !== null && reg.avgPrice !== null && (
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 font-semibold tabular-nums">
                    Menor: <strong className="text-slate-950 dark:text-[#fde047]">{brlFormatter.format(reg.minPrice)}</strong> · Média:{' '}
                    <strong className="text-slate-900 dark:text-white">{brlFormatter.format(reg.avgPrice)}</strong>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5">
                {reg.ufs.map((ufItem) => {
                  const isSelected = selectedUf === ufItem.uf;
                  const hasStock = ufItem.count > 0;
                  return (
                    <button
                      key={ufItem.uf}
                      type="button"
                      data-testid={`map-uf-card-${ufItem.uf}`}
                      onClick={() => handleToggleUf(ufItem.uf)}
                      aria-pressed={isSelected}
                      className={`text-left p-3 rounded-2xl border transition cursor-pointer flex flex-col justify-between gap-1.5 ${
                        isSelected
                          ? 'bg-blue-50 dark:bg-[#1877f2]/25 border-blue-600 dark:border-[#38bdf8] ring-2 ring-blue-500/25 dark:ring-[#38bdf8]/40 shadow-md'
                          : hasStock
                            ? 'bg-slate-50 dark:bg-[#050c1d] border-slate-200 dark:border-blue-500/35 hover:border-blue-500 dark:hover:border-[#38bdf8]'
                            : 'bg-slate-50/60 dark:bg-[#040917]/75 border-slate-200/70 dark:border-slate-800/80 opacity-75 hover:opacity-100 hover:border-blue-400 dark:hover:border-blue-500/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-sm font-black text-slate-900 dark:text-white">{ufItem.uf}</span>
                        <span
                          className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-full tabular-nums ${
                            hasStock
                              ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-[#4ade80] border border-emerald-200 dark:border-emerald-500/35'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {ufItem.count}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold truncate">
                        {ufItem.name}
                      </div>
                      {ufItem.minPrice !== null ? (
                        <div className="text-[10px] font-bold text-slate-900 dark:text-[#fde047] tabular-nums truncate">
                          A partir de {brlFormatter.format(ufItem.minPrice)}
                        </div>
                      ) : (
                        <div className="text-[10px] text-slate-400 dark:text-slate-500">Sem anúncios</div>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        {/* Right: Synchronized Vehicle Sidebar */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-3xl p-5 space-y-4 sticky top-24 shadow-sm dark:shadow-lg">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-blue-500/20">
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  {selectedUf
                    ? `Anúncios em ${selectedUf} (${summary.filteredTrucks.length})`
                    : `Veículos no Mapa (${summary.filteredTrucks.length})`}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {selectedUf ? 'Lista filtrada pelo estado selecionado' : 'Clique em um estado para filtrar'}
                </p>
              </div>
            </div>

            {summary.filteredTrucks.length === 0 ? (
              <div className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-6 text-center space-y-3">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Nenhum veículo ativo encontrado para esta seleção.
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="px-3.5 py-2 rounded-xl bg-[#1877f2] text-white text-xs font-extrabold cursor-pointer"
                  >
                    Ver todos os estados
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                {summary.filteredTrucks.map((truck) => (
                  <button
                    key={truck.id}
                    type="button"
                    data-testid={`map-sidebar-truck-${truck.id}`}
                    onClick={() => navigate(`/caminhoes/${truck.id}`)}
                    className="truck-row-perf w-full text-left bg-slate-50 hover:bg-blue-50 dark:bg-[#050c1d] dark:hover:bg-[#0b1836] p-3.5 rounded-2xl border border-slate-200 dark:border-blue-500/25 hover:border-blue-500 dark:hover:border-[#38bdf8] transition flex items-center gap-3 cursor-pointer"
                  >
                    <OptimizedImage
                      src={truck.imagens?.[0]?.image_url}
                      alt={truck.titulo}
                      variant="thumb"
                      wrapperClassName="w-16 h-12 rounded-xl shrink-0"
                      className="w-full h-full object-cover"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <h3 className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{truck.titulo}</h3>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-red-500 dark:text-red-400 shrink-0" />
                        <span className="truncate">
                          {truck.cidade}/{truck.estado}
                        </span>
                      </p>
                      <div className="text-xs font-black text-slate-950 dark:text-[#fde047] tabular-nums">
                        {brlFormatter.format(truck.preco)}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
