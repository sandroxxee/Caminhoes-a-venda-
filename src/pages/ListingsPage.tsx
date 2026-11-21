import React, { useState, useEffect, useMemo, useDeferredValue } from 'react';
import { useApp } from '../context/AppContext';
import { TruckCard } from '../components/TruckCard';
import { Search, Filter, ArrowUpDown, Bookmark, RotateCcw } from 'lucide-react';
import { buildTruckSearchIndex, filterAndSortTrucks } from '../utils/performanceUtils';

const PAGE_SIZE = 12;

export const ListingsPage: React.FC = () => {
  const { trucks, saveSearch, activeRoute } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('todos');
  const [selectedBrand, setSelectedBrand] = useState('todos');
  const [selectedState, setSelectedState] = useState('todos');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minYear, setMinYear] = useState('');
  const [maxYear, setMaxYear] = useState('');
  const [abaixoFipeOnly, setAbaixoFipeOnly] = useState(false);
  const [verificadoOnly, setVerificadoOnly] = useState(false);
  const [sortBy, setSortBy] = useState('relevancia');
  const [showcaseIds, setShowcaseIds] = useState<string[]>([]);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Defer text/numeric filter inputs so typing never blocks keystrokes or drops frames
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const deferredMinPrice = useDeferredValue(minPrice);
  const deferredMaxPrice = useDeferredValue(maxPrice);
  const deferredMinYear = useDeferredValue(minYear);
  const deferredMaxYear = useDeferredValue(maxYear);

  // Parse URL search params on route change
  useEffect(() => {
    const queryStr = activeRoute.includes('?') ? activeRoute.split('?')[1] : window.location.search;
    const params = new URLSearchParams(queryStr);
    const q = params.get('q');
    const cat = params.get('categoria');
    const est = params.get('estado');
    const fipe = params.get('abaixo_fipe');
    const idsParam = params.get('ids');
    setSearchTerm(q || '');
    setSelectedCategory(cat || 'todos');
    if (est) setSelectedState(est);
    if (fipe === 'true') setAbaixoFipeOnly(true);
    setShowcaseIds(
      idsParam
        ? idsParam
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean)
        : []
    );
  }, [activeRoute]);

  const brands = useMemo(() => Array.from(new Set(trucks.map(t => t.marca))), [trucks]);
  const searchIndex = useMemo(() => buildTruckSearchIndex(trucks), [trucks]);

  const sortedTrucks = useMemo(() => {
    const base = filterAndSortTrucks(trucks, searchIndex, {
      searchTerm: deferredSearchTerm,
      selectedCategory,
      selectedBrand,
      selectedState,
      minPrice: deferredMinPrice,
      maxPrice: deferredMaxPrice,
      minYear: deferredMinYear,
      maxYear: deferredMaxYear,
      abaixoFipeOnly,
      verificadoOnly,
      sortBy,
    });
    if (showcaseIds.length === 0) return base;
    const allowed = new Set(showcaseIds);
    return base.filter((t) => allowed.has(t.id));
  }, [
    trucks,
    searchIndex,
    deferredSearchTerm,
    selectedCategory,
    selectedBrand,
    selectedState,
    deferredMinPrice,
    deferredMaxPrice,
    deferredMinYear,
    deferredMaxYear,
    abaixoFipeOnly,
    verificadoOnly,
    sortBy,
    showcaseIds,
  ]);

  // Keep DOM footprint small whenever filter criteria change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [
    deferredSearchTerm,
    selectedCategory,
    selectedBrand,
    selectedState,
    deferredMinPrice,
    deferredMaxPrice,
    deferredMinYear,
    deferredMaxYear,
    abaixoFipeOnly,
    verificadoOnly,
    sortBy,
    showcaseIds,
  ]);

  const visibleTrucks = useMemo(() => sortedTrucks.slice(0, visibleCount), [sortedTrucks, visibleCount]);

  const handleSaveSearchClick = () => {
    const termLabel = searchTerm || selectedCategory;
    saveSearch(termLabel, { selectedCategory, selectedBrand, selectedState, minPrice, maxPrice });
  };

  const resetFilters = () => {
    setSearchTerm('');
    setSelectedCategory('todos');
    setSelectedBrand('todos');
    setSelectedState('todos');
    setMinPrice('');
    setMaxPrice('');
    setMinYear('');
    setMaxYear('');
    setAbaixoFipeOnly(false);
    setVerificadoOnly(false);
    setShowcaseIds([]);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header bar */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-slate-800 p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
            Listagem de Veículos Pesados
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {sortedTrucks.length} veículos encontrados com base nos filtros selecionados
          </p>
        </div>
        <div className="flex items-center gap-3 w-full md:w-auto">
          <button
            type="button"
            onClick={handleSaveSearchClick}
            className="btn-modern-pill flex items-center gap-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 border border-transparent px-4 py-2.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <Bookmark className="w-4 h-4 text-[#1877f2]" /> Salvar Busca
          </button>
          <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-700 px-3 py-2 rounded-xl">
            <ArrowUpDown className="w-4 h-4 text-slate-500" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="relevancia">Mais Relevantes</option>
              <option value="recente">Mais Recentes</option>
              <option value="menor-preco">Menor Preço</option>
              <option value="maior-preco">Maior Preço</option>
              <option value="mais-vistos">Mais Vistos</option>
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        {/* Filters Sidebar */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 space-y-6 sticky top-24">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-700">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Filter className="w-4 h-4 text-[#1877f2]" /> Filtros de Busca
              </h3>
              <button
                onClick={resetFilters}
                className="text-xs text-slate-500 hover:text-[#1877f2] flex items-center gap-1 font-semibold"
              >
                <RotateCcw className="w-3 h-3" /> Limpar
              </button>
            </div>

            {/* Keyword Search */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Palavra-chave</label>
              <input
                type="text"
                placeholder="Ex: Scania, R450, Bitrem..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs"
              />
            </div>

            {/* Category */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Categoria</label>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs cursor-pointer"
              >
                <option value="todos">Todas</option>
                <option value="caminhoes">Caminhões</option>
                <option value="carretas">Carretas</option>
                <option value="implementos">Implementos</option>
                <option value="maquinas">Máquinas</option>
                <option value="pecas">Peças</option>
              </select>
            </div>

            {/* Brand */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Marca</label>
              <select
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs cursor-pointer"
              >
                <option value="todos">Todas as Marcas</option>
                {brands.map(b => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>

            {/* State */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Estado (UF)</label>
              <select
                value={selectedState}
                onChange={(e) => setSelectedState(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs cursor-pointer"
              >
                <option value="todos">Todos os Estados</option>
                <option value="SP">São Paulo (SP)</option>
                <option value="PR">Paraná (PR)</option>
                <option value="SC">Santa Catarina (SC)</option>
                <option value="RS">Rio Grande do Sul (RS)</option>
                <option value="GO">Goiás (GO)</option>
                <option value="MG">Minas Gerais (MG)</option>
              </select>
            </div>

            {/* Price Range */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Faixa de Preço (R$)</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  placeholder="Mín"
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  placeholder="Máx"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs"
                />
              </div>
            </div>

            {/* Badges Checkboxes */}
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-700">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={abaixoFipeOnly}
                  onChange={(e) => setAbaixoFipeOnly(e.target.checked)}
                  className="rounded text-[#1877f2] focus:ring-[#1877f2] w-4 h-4"
                />
                Apenas Abaixo da FIPE
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={verificadoOnly}
                  onChange={(e) => setVerificadoOnly(e.target.checked)}
                  className="rounded text-[#1877f2] focus:ring-[#1877f2] w-4 h-4"
                />
                Apenas Verificados
              </label>
            </div>
          </div>
        </div>

        {/* Listings Grid */}
        <div className="lg:col-span-3">
          {sortedTrucks.length === 0 ? (
            <div className="bg-white dark:bg-slate-800 p-16 rounded-3xl text-center border border-slate-200 dark:border-slate-700 space-y-4">
              <div className="w-16 h-16 bg-blue-50 dark:bg-blue-950 text-[#1877f2] rounded-full flex items-center justify-center mx-auto">
                <Search className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Nenhum veículo encontrado</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Não encontramos anúncios correspondentes aos filtros selecionados. Tente limpar os filtros ou buscar por outros termos.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="btn-modern-cta btn-modern-cta-blue bg-[#1877f2] text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow cursor-pointer"
              >
                Limpar Filtros
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {visibleTrucks.map(truck => (
                  <TruckCard key={truck.id} truck={truck} />
                ))}
              </div>
              {sortedTrucks.length > visibleCount && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setVisibleCount(c => c + PAGE_SIZE)}
                    className="btn-modern-pill bg-[#0b162f] hover:bg-[#132a5c] text-white border border-blue-500/35 px-6 py-3 rounded-2xl text-xs font-extrabold cursor-pointer"
                  >
                    Carregar mais anúncios ({sortedTrucks.length - visibleCount} restantes)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
