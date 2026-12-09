import React, { useState, useEffect, useMemo, useDeferredValue } from 'react';
import { useApp } from '../context/AppContext';
import { TruckCard } from '../components/TruckCard';
import { TruckCompareModal } from '../components/TruckCompareModal';
import { ListingsGridSkeleton, ListingsPageSkeleton } from '../components/PageSkeleton';
import { AdSenseBannerSlot } from '../components/AdSenseBannerSlot';
import {
  buildListingsFeedWithAds,
  getActiveSlotsByPlacement,
  isTruckVipAdFree,
} from '../utils/adSenseSlots';
import type { AdTargetingContext, CategoriaVeiculo } from '../types';
import {
  Search,
  Filter,
  ArrowUpDown,
  Bookmark,
  RotateCcw,
  GitCompareArrows,
  X,
  Trash2,
  Play,
  Store,
  WifiOff,
  Database,
} from 'lucide-react';
import { formatOfflineTimestamp } from '../utils/offlineCatalogDb';
import { buildTruckSearchIndex, filterAndSortTrucks } from '../utils/performanceUtils';
import {
  ALL_BRAZIL_UFS,
  CAMBIO_OPTIONS,
  TRACAO_OPTIONS,
} from '../utils/listingDescriptionParser';
import { VEHICLE_CATEGORIES } from '../data/vehicleCatalog';
import { MAX_COMPARE_TRUCKS, toggleCompareIds } from '../utils/truckComparison';
import {
  buildListingsRouteFromSavedSearch,
  summarizeSavedSearchFilters,
} from '../utils/savedSearchAndChat';
import { hasPendingDeferredFilters } from '../utils/skeletonState';
import { scheduleCatalogImageWarmup } from '../utils/imageCacheWarmup';

const PAGE_SIZE = 12;

export const ListingsPage: React.FC<{ isLoading?: boolean }> = ({ isLoading = false }) => {
  const {
    trucks,
    partners,
    savedSearches,
    saveSearch,
    removeSavedSearch,
    adSenseConfig,
    vipUserIds,
    activeRoute,
    navigate,
    showToast,
    offlineCatalogState,
  } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('todos');
  const [selectedBrand, setSelectedBrand] = useState('todos');
  const [selectedState, setSelectedState] = useState('todos');
  const [selectedTraction, setSelectedTraction] = useState('todos');
  const [selectedTransmission, setSelectedTransmission] = useState('todos');
  const [selectedRevendaId, setSelectedRevendaId] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minYear, setMinYear] = useState('');
  const [maxYear, setMaxYear] = useState('');
  const [abaixoFipeOnly, setAbaixoFipeOnly] = useState(false);
  const [verificadoOnly, setVerificadoOnly] = useState(false);
  const [sortBy, setSortBy] = useState('relevancia');
  const [showcaseIds, setShowcaseIds] = useState<string[]>([]);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [showSavedSearchesPanel, setShowSavedSearchesPanel] = useState(false);

  // Defer text/numeric filter inputs so typing never blocks keystrokes or drops frames
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const deferredMinPrice = useDeferredValue(minPrice);
  const deferredMaxPrice = useDeferredValue(maxPrice);
  const deferredMinYear = useDeferredValue(minYear);
  const deferredMaxYear = useDeferredValue(maxYear);

  // Parse URL search params & category pathname on route change
  useEffect(() => {
    const cleanPath = (activeRoute || window.location.pathname).split('?')[0];
    const queryStr = activeRoute.includes('?') ? activeRoute.split('?')[1] : window.location.search;
    const params = new URLSearchParams(queryStr);
    const q = params.get('q');
    const pathSlug = cleanPath.replace(/^\//, '').toLowerCase();
    const pathCategory =
      pathSlug === 'carretas' ||
      pathSlug === 'implementos' ||
      pathSlug === 'onibus' ||
      pathSlug === 'utilitarios' ||
      pathSlug === 'maquinas' ||
      pathSlug === 'agricola' ||
      pathSlug === 'pecas'
        ? pathSlug
        : null;
    const cat = params.get('categoria') || pathCategory;
    const marca = params.get('marca');
    const est = params.get('estado');
    const tracao = params.get('tracao');
    const cambio = params.get('cambio');
    const revenda = params.get('revenda');
    const minP = params.get('minPrice');
    const maxP = params.get('maxPrice');
    const minY = params.get('minYear');
    const maxY = params.get('maxYear');
    const fipe = params.get('abaixo_fipe');
    const verif = params.get('verificado');
    const idsParam = params.get('ids');
    const sortParam = params.get('sort');

    setSearchTerm(q || '');
    setSelectedCategory(cat || 'todos');
    setSelectedBrand(marca || 'todos');
    setSelectedState(est || 'todos');
    setSelectedTraction(tracao || 'todos');
    setSelectedTransmission(cambio || 'todos');
    setSelectedRevendaId(revenda || '');
    setMinPrice(minP || '');
    setMaxPrice(maxP || '');
    setMinYear(minY || '');
    setMaxYear(maxY || '');
    setAbaixoFipeOnly(fipe === 'true');
    setVerificadoOnly(verif === 'true');
    if (
      sortParam === 'relevancia' ||
      sortParam === 'recente' ||
      sortParam === 'menor-preco' ||
      sortParam === 'maior-preco' ||
      sortParam === 'mais-vistos'
    ) {
      setSortBy(sortParam);
    } else if (!sortParam) {
      setSortBy('relevancia');
    }
    setShowcaseIds(
      idsParam
        ? idsParam
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean)
        : []
    );
  }, [activeRoute]);

  const brands = useMemo(() => Array.from(new Set(trucks.map((t) => t.marca))), [trucks]);
  const tractionOptions = useMemo(() => {
    const dynamic = trucks.map((t) => (t.tracao || '').trim()).filter(Boolean);
    const combined = Array.from(new Set([...TRACAO_OPTIONS.filter((o) => o !== 'Não se aplica'), ...dynamic]));
    return combined;
  }, [trucks]);
  const transmissionOptions = useMemo(() => {
    const base = CAMBIO_OPTIONS.filter((o) => o !== 'Não se aplica');
    return base;
  }, []);

  const selectedPartnerStore = useMemo(
    () => partners.find((p) => p.id === selectedRevendaId) || null,
    [partners, selectedRevendaId]
  );

  const searchIndex = useMemo(() => buildTruckSearchIndex(trucks), [trucks]);

  const sortedTrucks = useMemo(() => {
    const base = filterAndSortTrucks(trucks, searchIndex, {
      searchTerm: deferredSearchTerm,
      selectedCategory,
      selectedBrand,
      selectedState,
      selectedTraction,
      selectedTransmission,
      selectedRevendaId,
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
    selectedTraction,
    selectedTransmission,
    selectedRevendaId,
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
    selectedTraction,
    selectedTransmission,
    selectedRevendaId,
    deferredMinPrice,
    deferredMaxPrice,
    deferredMinYear,
    deferredMaxYear,
    abaixoFipeOnly,
    verificadoOnly,
    sortBy,
    showcaseIds,
  ]);

  const visibleTrucks = useMemo(
    () => sortedTrucks.slice(0, visibleCount),
    [sortedTrucks, visibleCount]
  );

  useEffect(() => {
    if (sortedTrucks.length === 0) return;
    return scheduleCatalogImageWarmup(sortedTrucks.slice(0, visibleCount + PAGE_SIZE), {
      variant: 'card',
      maxListings: visibleCount + PAGE_SIZE,
      photosPerTruck: 1,
    });
  }, [sortedTrucks, visibleCount]);

  const adTargetingContext = useMemo<AdTargetingContext>(() => {
    const parsedMin = Number(deferredMinPrice);
    const parsedMax = Number(deferredMaxPrice);
    const isVipStorefront =
      Boolean(selectedRevendaId) &&
      visibleTrucks.length > 0 &&
      visibleTrucks.some((t) => isTruckVipAdFree(t, vipUserIds));

    return {
      categoria:
        selectedCategory !== 'todos'
          ? (selectedCategory as CategoriaVeiculo)
          : 'todos',
      precoMinFiltro: Number.isFinite(parsedMin) && parsedMin > 0 ? parsedMin : undefined,
      precoMaxFiltro: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : undefined,
      isVipAdFree: isVipStorefront,
    };
  }, [
    selectedCategory,
    deferredMinPrice,
    deferredMaxPrice,
    selectedRevendaId,
    visibleTrucks,
    vipUserIds,
  ]);

  const topAdSlots = useMemo(
    () => getActiveSlotsByPlacement(adSenseConfig, 'listings_top', adTargetingContext),
    [adSenseConfig, adTargetingContext]
  );

  const listingsFeedEntries = useMemo(
    () => buildListingsFeedWithAds(visibleTrucks, adSenseConfig, adTargetingContext),
    [visibleTrucks, adSenseConfig, adTargetingContext]
  );

  const compareTrucks = useMemo(
    () =>
      compareIds
        .map((id) => trucks.find((t) => t.id === id))
        .filter((t): t is NonNullable<typeof t> => Boolean(t)),
    [compareIds, trucks]
  );

  const handleToggleCompare = (truckId: string) => {
    const result = toggleCompareIds(compareIds, truckId, MAX_COMPARE_TRUCKS);
    if (result.action === 'limit_reached') {
      showToast(`Você pode comparar no máximo ${MAX_COMPARE_TRUCKS} veículos por vez.`, 'warning');
      return;
    }
    setCompareIds(result.ids);
  };

  const handleSaveSearchClick = () => {
    const termLabel =
      searchTerm.trim() ||
      (selectedBrand !== 'todos'
        ? selectedBrand
        : selectedCategory !== 'todos'
          ? selectedCategory
          : selectedState !== 'todos'
            ? `Ofertas ${selectedState}`
            : 'Busca personalizada');
    saveSearch(termLabel, {
      searchTerm,
      selectedCategory,
      selectedBrand,
      selectedState,
      selectedTraction,
      selectedTransmission,
      minPrice,
      maxPrice,
      minYear,
      maxYear,
      abaixoFipeOnly,
      verificadoOnly,
    });
    setShowSavedSearchesPanel(true);
  };

  const resetFilters = () => {
    setSearchTerm('');
    setSelectedCategory('todos');
    setSelectedBrand('todos');
    setSelectedState('todos');
    setSelectedTraction('todos');
    setSelectedTransmission('todos');
    setSelectedRevendaId('');
    setMinPrice('');
    setMaxPrice('');
    setMinYear('');
    setMaxYear('');
    setAbaixoFipeOnly(false);
    setVerificadoOnly(false);
    setShowcaseIds([]);
  };

  const isDeferredFilterPending = hasPendingDeferredFilters([
    { live: searchTerm, deferred: deferredSearchTerm },
    { live: minPrice, deferred: deferredMinPrice },
    { live: maxPrice, deferred: deferredMaxPrice },
    { live: minYear, deferred: deferredMinYear },
    { live: maxYear, deferred: deferredMaxYear },
  ]);

  if (isLoading) {
    return <ListingsPageSkeleton />;
  }

  return (
    <div className="site-container py-6 sm:py-8 pb-28 space-y-6">
      {(!offlineCatalogState.isOnline || offlineCatalogState.usingOfflineCache) && (
        <div
          role="status"
          data-testid="listings-offline-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-950 dark:text-amber-100"
        >
          <div className="flex items-center gap-2.5">
            <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              <strong>Catálogo offline ativo:</strong> exibindo as últimas listagens salvas no{' '}
              <strong>IndexedDB</strong> ({offlineCatalogState.cachedCount || trucks.length}{' '}
              veículo(s) em cache
              {offlineCatalogState.lastCachedAt
                ? ` · atualizado em ${formatOfflineTimestamp(offlineCatalogState.lastCachedAt)}`
                : ''}
              ). Busca e filtros continuam funcionando localmente.
            </span>
          </div>
          <span className="inline-flex items-center gap-1 font-extrabold text-[11px] px-2.5 py-1 rounded-lg bg-amber-200/70 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200">
            <Database className="w-3.5 h-3.5" />
            IndexedDB
          </span>
        </div>
      )}

      {/* Header bar */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-[#09132b] p-5 sm:p-6 rounded-3xl shadow-sm dark:shadow-lg border border-slate-200 dark:border-blue-500/30">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
            Veículos Anunciados na Plataforma
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            {sortedTrucks.length} anúncio(s) publicado(s) por terceiros e parceiros. Informações, preços e disponibilidade sujeitos à confirmação direta com o anunciante.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          <button
            type="button"
            data-testid="listings-save-search-btn"
            onClick={handleSaveSearchClick}
            className="btn-modern-pill flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-[#0b1836] dark:hover:bg-[#132a5c] border border-slate-200 dark:border-blue-500/35 px-4 py-2.5 rounded-xl text-xs font-bold text-slate-800 dark:text-white cursor-pointer"
          >
            <Bookmark className="w-4 h-4 text-blue-600 dark:text-[#38bdf8]" /> Salvar Busca
          </button>

          <button
            type="button"
            data-testid="listings-saved-searches-toggle"
            onClick={() => setShowSavedSearchesPanel((prev) => !prev)}
            className={`btn-modern-pill flex items-center gap-1.5 border px-3.5 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
              showSavedSearchesPanel
                ? 'bg-[#1877f2] border-blue-500 text-white'
                : 'bg-slate-50 dark:bg-[#050c1d] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 hover:border-blue-500 dark:hover:border-[#38bdf8]'
            }`}
          >
            Buscas Salvas ({savedSearches.length})
          </button>

          <div className="flex items-center gap-2 bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 px-3 py-2 rounded-xl">
            <ArrowUpDown className="w-4 h-4 text-blue-600 dark:text-[#38bdf8]" />
            <select
              aria-label="Ordenar listagem"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-900 dark:text-white focus:outline-none cursor-pointer"
            >
              <option value="relevancia" className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-white">Mais Relevantes</option>
              <option value="recente" className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-white">Mais Recentes</option>
              <option value="menor-preco" className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-white">Menor Preço</option>
              <option value="maior-preco" className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-white">Maior Preço</option>
              <option value="mais-vistos" className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-white">Mais Vistos</option>
            </select>
          </div>
        </div>
      </div>

      {/* Store Filter Active Banner (from PartnerDirectoryPage) */}
      {selectedRevendaId && (
        <div
          data-testid="listings-store-filter-banner"
          className="bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-400/40 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold">
            <Store className="w-4 h-4 text-blue-600 dark:text-[#38bdf8]" />
            <span>
              Exibindo estoque anunciado pela loja:{' '}
              <strong className="text-blue-700 dark:text-[#fde047]">
                {selectedPartnerStore?.nome || selectedRevendaId}
              </strong>
              {selectedPartnerStore
                ? ` (${selectedPartnerStore.cidade}/${selectedPartnerStore.estado})`
                : ''}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {selectedPartnerStore && (
              <button
                type="button"
                onClick={() => {
                  setSelectedRevendaId('');
                  setSelectedState(selectedPartnerStore.estado);
                }}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0b162f] border border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-[#38bdf8] font-bold hover:bg-blue-100 dark:hover:bg-blue-900/40 cursor-pointer"
              >
                Ver todo o estado {selectedPartnerStore.estado}
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedRevendaId('')}
              className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-white/15 text-slate-800 dark:text-slate-200 font-bold hover:bg-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              Mostrar todo o catálogo
            </button>
          </div>
        </div>
      )}

      {/* Quick Saved Searches Manager Drawer */}
      {showSavedSearchesPanel && (
        <section
          data-testid="listings-saved-searches-panel"
          aria-label="Gerenciador rápido de buscas salvas"
          className="bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-3xl p-5 space-y-3 shadow-sm dark:shadow-lg"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-blue-600 dark:text-[#38bdf8]" /> Buscas Salvas ({savedSearches.length})
            </h2>
            <button
              type="button"
              onClick={() => setShowSavedSearchesPanel(false)}
              className="text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Fechar
            </button>
          </div>

          {savedSearches.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Nenhuma busca salva ainda. Ajuste os filtros desejados e clique em “Salvar Busca”.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {savedSearches.map((saved) => {
                const chips = summarizeSavedSearchFilters(saved);
                return (
                  <div
                    key={saved.id}
                    data-testid={`listings-saved-search-${saved.id}`}
                    className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-3.5 flex flex-col justify-between gap-2.5"
                  >
                    <div className="space-y-1.5">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {saved.termo || 'Busca personalizada'}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {chips.length === 0 ? (
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">Catálogo completo</span>
                        ) : (
                          chips.map((chip) => (
                            <span
                              key={chip}
                              className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-[#38bdf8] border border-blue-200 dark:border-blue-500/25"
                            >
                              {chip}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => navigate(buildListingsRouteFromSavedSearch(saved))}
                        className="px-2.5 py-1.5 rounded-lg bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3" /> Aplicar
                      </button>
                      <button
                        type="button"
                        aria-label={`Excluir busca salva ${saved.termo}`}
                        onClick={() => removeSavedSearch(saved.id)}
                        className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 dark:bg-red-500/15 dark:hover:bg-red-500/30 border border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-8">
        {/* Filters Sidebar */}
        <aside className="lg:col-span-3 space-y-6">
          <div className="bg-white dark:bg-[#09132b] p-5 sm:p-6 rounded-3xl shadow-sm dark:shadow-lg border border-slate-200 dark:border-blue-500/30 space-y-5 sticky top-24">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-blue-500/20">
              <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Filter className="w-4 h-4 text-blue-600 dark:text-[#38bdf8]" /> Filtros de Busca
              </h2>
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-[#38bdf8] flex items-center gap-1 font-bold cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Limpar
              </button>
            </div>

            {/* Keyword Search */}
            <div className="space-y-1.5">
              <label htmlFor="filter-keyword" className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                Palavra-chave
              </label>
              <input
                id="filter-keyword"
                type="text"
                placeholder="Ex: Scania, R450, Bitrem..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>

            {/* Category */}
            <div className="space-y-1.5">
              <label htmlFor="filter-category" className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                Categoria
              </label>
              <select
                id="filter-category"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white cursor-pointer"
              >
                <option value="todos">Todas</option>
                {VEHICLE_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Brand */}
            <div className="space-y-1.5">
              <label htmlFor="filter-brand" className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                Marca
              </label>
              <select
                id="filter-brand"
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white cursor-pointer"
              >
                <option value="todos">Todas as Marcas</option>
                {brands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            {/* All 27 Brazilian UFs */}
            <div className="space-y-1.5">
              <label htmlFor="filter-uf" className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                Estado (UF)
              </label>
              <select
                id="filter-uf"
                data-testid="listings-filter-uf"
                value={selectedState}
                onChange={(e) => setSelectedState(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white cursor-pointer"
              >
                <option value="todos">Todos os Estados (27 UFs)</option>
                {ALL_BRAZIL_UFS.map(({ uf, name }) => (
                  <option key={uf} value={uf}>
                    {name} ({uf})
                  </option>
                ))}
              </select>
            </div>

            {/* Year Range */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">Ano de Fabricação</span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  aria-label="Ano mínimo"
                  data-testid="listings-filter-min-year"
                  placeholder="Ano Mín"
                  value={minYear}
                  onChange={(e) => setMinYear(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
                <input
                  type="number"
                  aria-label="Ano máximo"
                  data-testid="listings-filter-max-year"
                  placeholder="Ano Máx"
                  value={maxYear}
                  onChange={(e) => setMaxYear(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>
            </div>

            {/* Traction & Transmission */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <label htmlFor="filter-traction" className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                  Tração
                </label>
                <select
                  id="filter-traction"
                  data-testid="listings-filter-traction"
                  value={selectedTraction}
                  onChange={(e) => setSelectedTraction(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="todos">Todas</option>
                  {tractionOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="filter-transmission" className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                  Câmbio
                </label>
                <select
                  id="filter-transmission"
                  data-testid="listings-filter-transmission"
                  value={selectedTransmission}
                  onChange={(e) => setSelectedTransmission(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="todos">Todos</option>
                  {transmissionOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Price Range */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">Faixa de Preço (R$)</span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  aria-label="Preço mínimo"
                  placeholder="Mín"
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
                <input
                  type="number"
                  aria-label="Preço máximo"
                  placeholder="Máx"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>
            </div>

            {/* Badges Checkboxes */}
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-blue-500/20">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={abaixoFipeOnly}
                  onChange={(e) => setAbaixoFipeOnly(e.target.checked)}
                  className="rounded text-[#1877f2] focus:ring-[#1877f2] w-4 h-4"
                />
                Apenas Abaixo da FIPE
              </label>
              <label
                title="Filtra anúncios com conferência cadastral/editorial na plataforma (não substitui vistoria presencial)."
                className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <input
                  type="checkbox"
                  checked={verificadoOnly}
                  onChange={(e) => setVerificadoOnly(e.target.checked)}
                  className="rounded text-[#1877f2] focus:ring-[#1877f2] w-4 h-4"
                />
                Apenas Cadastros Conferidos
              </label>
            </div>
          </div>
        </aside>

        {/* Listings Grid */}
        <div className="lg:col-span-9">
          {isDeferredFilterPending ? (
            <ListingsGridSkeleton
              count={Math.min(visibleTrucks.length || 8, 8)}
              label="Atualizando resultados da busca..."
            />
          ) : sortedTrucks.length === 0 ? (
            <div className="bg-white dark:bg-[#09132b] p-14 rounded-3xl text-center border border-slate-200 dark:border-blue-500/30 space-y-4">
              <div className="w-16 h-16 bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-[#38bdf8] rounded-full flex items-center justify-center mx-auto border border-blue-200 dark:border-blue-500/30">
                <Search className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Nenhum veículo encontrado</h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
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
              {topAdSlots.length > 0 && (
                <div className="space-y-4">
                  {topAdSlots.slice(0, 2).map((slot) => (
                    <AdSenseBannerSlot
                      key={`top-${slot.id}`}
                      slot={slot}
                      settings={adSenseConfig}
                      occurrenceIndex={1}
                      targeting={adTargetingContext}
                    />
                  ))}
                </div>
              )}
              <div
                data-testid="listings-truck-grid"
                className="cv-auto grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5 xl:gap-6"
              >
                {(() => {
                  let truckCardIndex = 0;
                  return listingsFeedEntries.map((entry) => {
                    if (entry.type === 'ad') {
                      return (
                        <div key={entry.key} className="col-span-full cv-auto cv-auto-ads">
                          <AdSenseBannerSlot
                            slot={entry.slot}
                            settings={adSenseConfig}
                            occurrenceIndex={entry.occurrenceIndex}
                            targeting={adTargetingContext}
                          />
                        </div>
                      );
                    }
                    const truck = entry.item;
                    const isCompared = compareIds.includes(truck.id);
                    const isAboveFold = truckCardIndex < 4;
                    truckCardIndex += 1;
                    return (
                      <TruckCard
                        key={entry.key}
                        truck={truck}
                        priority={isAboveFold}
                        isCompared={isCompared}
                        compareDisabled={compareIds.length >= MAX_COMPARE_TRUCKS}
                        onToggleCompare={handleToggleCompare}
                      />
                    );
                  });
                })()}
              </div>
              {sortedTrucks.length > visibleCount && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                    className="btn-modern-pill bg-slate-100 hover:bg-slate-200 dark:bg-[#0b162f] dark:hover:bg-[#132a5c] text-slate-900 dark:text-white border border-slate-200 dark:border-blue-500/35 px-6 py-3 rounded-2xl text-xs font-extrabold cursor-pointer"
                  >
                    Carregar mais anúncios ({sortedTrucks.length - visibleCount} restantes)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Floating Comparison Bar */}
      {compareTrucks.length > 0 && (
        <div
          data-testid="compare-floating-bar"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-5xl bg-white/95 dark:bg-[#060f24]/98 border border-blue-500/50 dark:border-[#38bdf8]/60 rounded-2xl shadow-[0_12px_40px_rgba(15,23,42,0.22)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.8)] px-4 py-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 backdrop-blur-md"
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-blue-700 dark:text-[#38bdf8] whitespace-nowrap">
              <GitCompareArrows className="w-4 h-4" /> Comparador ({compareTrucks.length}/{MAX_COMPARE_TRUCKS})
            </span>
            {compareTrucks.map((t) => (
              <span
                key={t.id}
                className="inline-flex items-center gap-1.5 bg-slate-100 dark:bg-[#0b1836] border border-slate-200 dark:border-blue-500/35 text-slate-900 dark:text-white text-[11px] font-bold px-2.5 py-1 rounded-lg max-w-[180px]"
              >
                <span className="truncate">{t.titulo}</span>
                <button
                  type="button"
                  aria-label={`Remover ${t.titulo} do comparador`}
                  onClick={() => handleToggleCompare(t.id)}
                  className="text-slate-500 dark:text-slate-400 hover:text-red-500 dark:hover:text-red-400 cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Limpar
            </button>
            <button
              type="button"
              data-testid="compare-open-modal-btn"
              onClick={() => setShowCompareModal(true)}
              className="px-4 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold flex items-center gap-1.5 shadow cursor-pointer"
            >
              <GitCompareArrows className="w-3.5 h-3.5" /> Comparar Agora
            </button>
          </div>
        </div>
      )}

      {showCompareModal && (
        <TruckCompareModal
          trucks={compareTrucks}
          onRemoveTruck={(id) => setCompareIds((prev) => prev.filter((item) => item !== id))}
          onOpenDetail={(id) => navigate(`/caminhoes/${id}`)}
          onClose={() => setShowCompareModal(false)}
        />
      )}
    </div>
  );
};
