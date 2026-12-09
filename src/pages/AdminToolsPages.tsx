import React, { useState, useMemo, useDeferredValue, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import {
  ArrowLeft,
  Star,
  ShieldCheck,
  Trash2,
  CheckCircle,
  XCircle,
  Search,
  Eye,
  Phone,
  Save,
  UserCheck,
  UserX,
  Megaphone,
  FileText,
  Landmark,
  Edit3,
  BookmarkCheck,
  Database,
  Plus,
  RefreshCw,
  Crown,
  Filter,
  X,
} from 'lucide-react';
import { computePlatformMetrics, getTopPerformingTrucks } from '../utils/adminMetrics';
import { generateTruckListingPdf, generateCatalogListingsPdf } from '../utils/pdfDocuments';
import { OptimizedImage } from '../components/OptimizedImage';
import { EditTruckModal } from '../components/EditTruckModal';
import { AdminAppearanceEditor } from '../components/AdminAppearanceEditor';
import { AdminWhiteLabelKitCard } from '../components/AdminWhiteLabelKitCard';
import { getEffectiveNegotiationStatus } from '../utils/truckEdit';
import { TruckItem, UserRole, CategoriaVeiculo } from '../types';
import {
  DynamicSiteIcon,
  Icon3DCaminhoes,
  Icon3DUsers,
  Icon3DChart,
  Icon3DAppearance,
  Icon3DLock,
} from '../components/Icons3D';
import { resolveCategoryIconKey } from '../utils/siteIconEngine';
import { VEHICLE_CATEGORIES } from '../data/vehicleCatalog';
import {
  computeCategoryInventoryCounts,
  getCategoryDisplayLabel,
} from '../utils/panelCategoryFilter';

const AdminBackHeader: React.FC<{
  title: string;
  subtitle: string;
  icon: React.ReactNode;
}> = ({ title, subtitle, icon }) => {
  const { navigate } = useApp();
  return (
    <div className="flex justify-between items-center bg-white dark:bg-[#0b162f] p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-blue-500/25">
      <div className="flex items-center gap-4">
        <div className="w-14 h-14 flex items-center justify-center shrink-0">
          {icon}
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white text-crisp">{title}</h1>
          <p className="text-[13px] text-slate-600 dark:text-slate-300 font-medium">{subtitle}</p>
        </div>
      </div>
    </div>
  );
};

/* --------------------------------------------------------------------------
   1. /admin/anuncios — Full Catalog & Destaque/Verification Manager
   -------------------------------------------------------------------------- */
const ADMIN_ANUNCIOS_PAGE_SIZE = 20;
const adminBrlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});
const formatAdminPrice = (val: number) => adminBrlFormatter.format(val);

export const AdminAnunciosPage: React.FC = () => {
  const {
    trucks,
    siteSettings,
    supabaseCatalogMeta,
    refreshSupabaseCatalog,
    updateTruck,
    markReserved,
    markSold,
    approveTruck,
    rejectTruck,
    deleteTruck,
    navigate,
    showToast,
  } = useApp();
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState('todos');
  const [categoryFilter, setCategoryFilter] = useState<'todos' | CategoriaVeiculo>('todos');
  const [highlightPulseKey, setHighlightPulseKey] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(ADMIN_ANUNCIOS_PAGE_SIZE);
  const [exportingPdf, setExportingPdf] = useState<string | null>(null);
  const [editingTruck, setEditingTruck] = useState<TruckItem | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [syncingDb, setSyncingDb] = useState(false);

  const handleCategorySelect = (category: 'todos' | CategoriaVeiculo) => {
    setCategoryFilter(category);
    setHighlightPulseKey(`${category}-${Date.now()}`);
  };

  useEffect(() => {
    if (!highlightPulseKey) return;
    const timer = setTimeout(() => {
      setHighlightPulseKey(null);
    }, 750);
    return () => clearTimeout(timer);
  }, [highlightPulseKey]);

  useEffect(() => {
    setVisibleCount(ADMIN_ANUNCIOS_PAGE_SIZE);
  }, [deferredSearch, statusFilter, categoryFilter]);

  const categoryCounts = useMemo(() => {
    return computeCategoryInventoryCounts(trucks);
  }, [trucks]);

  const activeCategoryMeta = useMemo(() => {
    if (categoryFilter === 'todos') return null;
    return VEHICLE_CATEGORIES.find((c) => c.id === categoryFilter) || null;
  }, [categoryFilter]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return trucks.filter((t) => {
      if (categoryFilter !== 'todos' && t.perfil !== categoryFilter) return false;
      const negStatus = getEffectiveNegotiationStatus(t);
      if (statusFilter === 'aprovado' && t.status_publicacao !== 'aprovado') return false;
      if (statusFilter === 'pendente' && t.status_publicacao !== 'pendente') return false;
      if (statusFilter === 'reprovado' && t.status_publicacao !== 'reprovado') return false;
      if (statusFilter === 'reservado' && negStatus !== 'reservado') return false;
      if (statusFilter === 'vendido' && !t.vendido) return false;
      if (q) {
        return `${t.titulo} ${t.marca} ${t.cidade} ${t.estado}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [trucks, statusFilter, categoryFilter, deferredSearch]);

  const statusCounts = useMemo(() => {
    let aprovado = 0;
    let pendente = 0;
    let reprovado = 0;
    let reservado = 0;
    let vendido = 0;
    for (const t of trucks) {
      if (t.status_publicacao === 'aprovado') aprovado += 1;
      if (t.status_publicacao === 'pendente') pendente += 1;
      if (t.status_publicacao === 'reprovado') reprovado += 1;
      if (getEffectiveNegotiationStatus(t) === 'reservado') reservado += 1;
      if (t.vendido) vendido += 1;
    }
    return {
      todos: trucks.length,
      aprovado,
      pendente,
      reprovado,
      reservado,
      vendido,
    };
  }, [trucks]);

  const visibleTrucks = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );

  return (
    <div className="site-container py-8 space-y-6">
      <AdminBackHeader
        title="Todos os Anúncios do Portal"
        subtitle="Gerencie criação, edição, destaques, selo de cadastro conferido, status e exclusão de anúncios"
        icon={<Icon3DCaminhoes className="w-14 h-14" />}
      />

      {/* Primary Database Persistence Status Strip (Supabase primary + local server fallback) */}
      <div
        data-testid="admin-listings-db-status"
        className="bg-white dark:bg-[#0b162f] px-5 py-3.5 rounded-2xl border border-slate-200 dark:border-blue-500/25 flex flex-col md:flex-row md:items-center justify-between gap-3"
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              supabaseCatalogMeta.configured
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-blue-500/15 text-[#1877f2] dark:text-[#38bdf8]'
            }`}
          >
            <Database className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-black text-slate-900 dark:text-white">
                {supabaseCatalogMeta.configured
                  ? `Supabase Conectado (${supabaseCatalogMeta.listingsTable || 'anuncios'})`
                  : 'Banco Local do Servidor (Pronto para Supabase)'}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                  supabaseCatalogMeta.configured
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                }`}
              >
                {supabaseCatalogMeta.configured ? 'NUVEM ATIVA' : 'PERSISTÊNCIA LOCAL'}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug mt-0.5">
              {supabaseCatalogMeta.configured
                ? `Criar, editar e excluir gravam direto no Supabase (${trucks.length} anúncio(s) carregado(s)), sem depender de APIs de terceiros.`
                : 'Criar, editar e excluir são salvos no servidor local agora e passam automaticamente para o Supabase assim que SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY forem configurados.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 justify-end">
          <button
            type="button"
            data-testid="admin-sync-listings-btn"
            disabled={syncingDb || supabaseCatalogMeta.loading}
            onClick={async () => {
              setSyncingDb(true);
              try {
                await refreshSupabaseCatalog({ forceRefresh: true });
              } finally {
                setSyncingDb(false);
              }
            }}
            className="px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border border-slate-200 dark:border-blue-500/30 bg-slate-50 dark:bg-[#060f24] hover:bg-blue-50 dark:hover:bg-blue-950/60 text-slate-700 dark:text-slate-200 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingDb || supabaseCatalogMeta.loading ? 'animate-spin' : ''}`} />
            {syncingDb || supabaseCatalogMeta.loading ? 'Sincronizando...' : 'Sincronizar'}
          </button>
          <button
            type="button"
            data-testid="admin-new-listing-btn"
            onClick={() => navigate('/anunciar')}
            className="px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 bg-[#1877f2] hover:bg-[#0f5fc8] text-white transition cursor-pointer whitespace-nowrap shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" /> Novo Anúncio
          </button>
        </div>
      </div>

      {/* Quick 1-click status filters */}
      <div
        data-testid="admin-anuncios-quick-filters"
        className="flex flex-wrap items-center gap-2"
      >
        {(
          [
            { key: 'todos', label: 'Todos', count: statusCounts.todos },
            { key: 'pendente', label: 'Pendentes', count: statusCounts.pendente },
            { key: 'aprovado', label: 'Publicados', count: statusCounts.aprovado },
            { key: 'reservado', label: 'Reservados', count: statusCounts.reservado },
            { key: 'vendido', label: 'Vendidos', count: statusCounts.vendido },
            { key: 'reprovado', label: 'Reprovados', count: statusCounts.reprovado },
          ] as const
        ).map((tab) => {
          const isActive = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              data-testid={`admin-anuncios-filter-${tab.key}`}
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer border ${
                isActive
                  ? 'bg-[#1877f2] text-white border-[#1877f2] shadow-sm'
                  : 'bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-[#1877f2]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : tab.key === 'pendente' && tab.count > 0
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-slate-100 dark:bg-blue-950/70 text-slate-600 dark:text-slate-300'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Quick 1-click category filters with micro-animations & highlight */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filtrar por categoria principal">
          <button
            type="button"
            role="tab"
            aria-selected={categoryFilter === 'todos'}
            onClick={() => handleCategorySelect('todos')}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer border ${
              categoryFilter === 'todos'
                ? 'bg-[#1877f2] text-white border-[#1877f2] shadow-sm category-filter-btn-active'
                : 'bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-[#1877f2]'
            }`}
          >
            <span>Todas as Categorias</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums ${
                categoryFilter === 'todos'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 dark:bg-blue-950/70 text-slate-600 dark:text-slate-300'
              }`}
            >
              {categoryCounts.todos}
            </span>
          </button>
          {VEHICLE_CATEGORIES.map((cat) => {
            const isSelected = categoryFilter === cat.id;
            const count = categoryCounts[cat.id] || 0;
            const iconKey = resolveCategoryIconKey(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`admin-category-filter-${cat.id}`}
                onClick={() => handleCategorySelect(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer border ${
                  isSelected
                    ? 'bg-[#1877f2] text-white border-[#1877f2] shadow-sm category-filter-btn-active'
                    : 'bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-[#1877f2]'
                }`}
              >
                <span className="w-4 h-4 flex items-center justify-center shrink-0">
                  <DynamicSiteIcon iconKey={iconKey} preset="compact" className="w-4 h-4 object-contain" />
                </span>
                <span>{cat.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : count > 0
                      ? 'bg-blue-100 dark:bg-blue-500/30 text-[#1d4ed8] dark:text-[#38bdf8]'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        {activeCategoryMeta && (
          <div
            data-testid="admin-active-category-strip"
            className="flex items-center justify-between gap-3 px-3.5 py-1.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-500/30 text-xs text-[#1d4ed8] dark:text-[#38bdf8] category-badge-pop"
          >
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 flex items-center justify-center shrink-0">
                <DynamicSiteIcon iconKey={resolveCategoryIconKey(activeCategoryMeta.id)} preset="compact" className="w-4 h-4 object-contain" />
              </span>
              <span className="font-extrabold">
                Exibindo apenas {activeCategoryMeta.label} ({filtered.length} anúncio{filtered.length === 1 ? '' : 's'})
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleCategorySelect('todos')}
              className="text-[11px] font-bold underline hover:no-underline cursor-pointer"
            >
              Limpar
            </button>
          </div>
        )}
      </div>

      <div className="bg-white dark:bg-[#0b162f] p-4 rounded-2xl border border-slate-200 dark:border-blue-500/25 flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Filtrar por título, marca ou cidade..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full sm:w-auto bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
          >
            <option value="todos">Todos os Status ({trucks.length})</option>
            <option value="aprovado">Publicados / Ativos</option>
            <option value="reservado">Reservados</option>
            <option value="vendido">Vendidos (Removidos do Site)</option>
            <option value="pendente">Pendentes</option>
            <option value="reprovado">Reprovados</option>
          </select>
          <button
            type="button"
            disabled={filtered.length === 0 || exportingPdf === 'catalog'}
            onClick={async () => {
              if (filtered.length === 0) return;
              setExportingPdf('catalog');
              try {
                await generateCatalogListingsPdf(filtered, siteSettings, 'Vitrine de Veículos Disponíveis');
                showToast(`Vitrine PDF gerada com ${filtered.length} anúncio(s)!`, 'success');
              } catch {
                showToast('Não foi possível gerar a vitrine em PDF.', 'error');
              } finally {
                setExportingPdf(null);
              }
            }}
            className="w-full sm:w-auto bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-50 text-white px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" /> {exportingPdf === 'catalog' ? 'Gerando PDF...' : `Vitrine PDF (${filtered.length})`}
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/divulgacao')}
            className="w-full sm:w-auto bg-[#16a34a] hover:bg-[#15803d] text-white px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <Megaphone className="w-3.5 h-3.5" /> Central de Divulgação
          </button>
        </div>
      </div>

      <div key={highlightPulseKey || `${categoryFilter}-${statusFilter}`} className="space-y-4">
        {visibleTrucks.map((truck, idx) => {
          const img = truck.imagens?.[0]?.image_url || '/src/assets/images/truck_actros_white_1794670547112.jpg';
          const isTopRow = idx < 3;
          return (
            <div
              key={truck.id}
              style={{ animationDelay: `${Math.min(idx, 8) * 35}ms` }}
              className={`${
                isTopRow ? 'card-perf' : 'cv-auto cv-auto-row truck-row-perf'
              } category-filter-item-enter ${
                highlightPulseKey ? 'category-highlight-pulse-active' : ''
              } bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 transition-all`}
            >
              <div className="flex items-center gap-4">
                <OptimizedImage
                  src={img}
                  alt={truck.titulo}
                  variant="thumb"
                  priority={isTopRow}
                  nativeLazy
                  useCvAuto={!isTopRow}
                  wrapperClassName="w-24 h-18 rounded-2xl shrink-0"
                  className="w-full h-full object-cover"
                />
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="bg-slate-100 dark:bg-blue-500/15 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-blue-500/30 text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                      <DynamicSiteIcon iconKey={resolveCategoryIconKey(truck.perfil)} preset="compact" className="w-3.5 h-3.5 object-contain inline-block" />
                      <span>{getCategoryDisplayLabel(truck.perfil)}</span>
                    </span>
                    <span className={truck.status_publicacao === 'aprovado' ? 'text-emerald-600 dark:text-emerald-400' : truck.status_publicacao === 'pendente' ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}>
                      {truck.status_publicacao.toUpperCase()}
                    </span>
                    {getEffectiveNegotiationStatus(truck) === 'reservado' && (
                      <span
                        data-testid={`admin-badge-reservado-${truck.id}`}
                        className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black"
                      >
                        RESERVADO
                      </span>
                    )}
                    {getEffectiveNegotiationStatus(truck) === 'vendido' && (
                      <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-black">
                        VENDIDO
                      </span>
                    )}
                    {getEffectiveNegotiationStatus(truck) === 'em_negociacao' && (
                      <span className="px-2 py-0.5 rounded-full bg-sky-500 text-slate-950 text-[10px] font-black">
                        EM NEGOCIAÇÃO
                      </span>
                    )}
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-600 dark:text-slate-300">{truck.cidade}/{truck.estado}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-emerald-700 dark:text-[#facc15] font-black tabular-nums">{formatAdminPrice(truck.preco)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/caminhoes/${truck.id}`)}
                    className="text-sm font-black text-slate-900 dark:text-white hover:text-[#1877f2] dark:hover:text-[#38bdf8] text-left cursor-pointer"
                  >
                    {truck.titulo}
                  </button>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-3 tabular-nums">
                    <span><Eye className="w-3 h-3 inline mr-1" />{truck.views} views</span>
                    <span><Phone className="w-3 h-3 inline mr-1" />{truck.cliques_whatsapp} WhatsApp</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
                <button
                  type="button"
                  disabled={exportingPdf === truck.id}
                  onClick={async () => {
                    setExportingPdf(truck.id);
                    try {
                      await generateTruckListingPdf(truck, siteSettings);
                      showToast(`Ficha PDF de "${truck.titulo}" baixada!`, 'success');
                    } catch {
                      showToast('Erro ao gerar PDF do anúncio.', 'error');
                    } finally {
                      setExportingPdf(null);
                    }
                  }}
                  aria-label={`Baixar PDF de ${truck.titulo}`}
                  className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border bg-blue-50 hover:bg-[#1877f2] text-[#1877f2] hover:text-white border-blue-200 dark:bg-[#0f2454] dark:hover:bg-[#1877f2] dark:text-white dark:border-blue-400/40 transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" /> {exportingPdf === truck.id ? 'Gerando...' : 'PDF'}
                </button>

                <button
                  type="button"
                  data-testid={`admin-edit-truck-${truck.id}`}
                  onClick={() => setEditingTruck(truck)}
                  aria-label={`Editar ${truck.titulo}`}
                  className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border bg-sky-50 hover:bg-sky-100 text-[#1877f2] border-sky-200 dark:bg-[#060f24] dark:hover:bg-blue-600/25 dark:text-[#38bdf8] dark:border-blue-400/40 transition cursor-pointer whitespace-nowrap"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Editar
                </button>

                <button
                  type="button"
                  data-testid={`admin-reserve-truck-${truck.id}`}
                  onClick={() => markReserved(truck.id, !truck.reservado)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer whitespace-nowrap ${
                    truck.reservado
                      ? 'bg-amber-500 text-slate-950 border-amber-400 hover:bg-amber-400'
                      : 'bg-slate-50 dark:bg-[#060f24] text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-500/40 hover:bg-amber-50 dark:hover:bg-amber-500/15'
                  }`}
                >
                  <BookmarkCheck className="w-3.5 h-3.5" /> {truck.reservado ? 'Disponível' : 'Reservado'}
                </button>

                <button
                  type="button"
                  data-testid={`admin-sold-truck-${truck.id}`}
                  onClick={() => markSold(truck.id, !truck.vendido)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer whitespace-nowrap ${
                    truck.vendido
                      ? 'bg-red-600 text-white border-red-500 hover:bg-red-500'
                      : 'bg-slate-50 dark:bg-[#060f24] text-red-700 dark:text-red-400 border-red-300 dark:border-red-500/40 hover:bg-red-50 dark:hover:bg-red-500/15'
                  }`}
                >
                  <CheckCircle className="w-3.5 h-3.5" /> {truck.vendido ? 'Disponível' : 'Marcar Vendido'}
                </button>

                <button
                  type="button"
                  onClick={() => navigate(`/admin/carta-avaliacao?truckId=${truck.id}`)}
                  aria-label={`Gerar carta bancária de ${truck.titulo}`}
                  className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border bg-amber-50 hover:bg-amber-500 text-amber-800 hover:text-slate-950 border-amber-300 dark:bg-amber-500/15 dark:hover:bg-amber-500 dark:text-amber-300 dark:hover:text-slate-950 dark:border-amber-400/40 transition cursor-pointer whitespace-nowrap"
                >
                  <Landmark className="w-3.5 h-3.5" /> Carta Banco
                </button>

                <button
                  type="button"
                  onClick={() => updateTruck(truck.id, { destaque: !truck.destaque })}
                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                    truck.destaque
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-slate-50 dark:bg-[#060f24] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-blue-500/25'
                  }`}
                >
                  <Star className="w-3.5 h-3.5" /> {truck.destaque ? 'Em Destaque' : 'Destacar'}
                </button>

                <button
                  type="button"
                  onClick={() => updateTruck(truck.id, { verificado: !truck.verificado })}
                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                    truck.verificado
                      ? 'bg-[#1877f2] text-white border-blue-400'
                      : 'bg-slate-50 dark:bg-[#060f24] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-blue-500/25'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> {truck.verificado ? 'Cadastro Conferido' : 'Conferir Cadastro'}
                </button>

                {truck.status_publicacao !== 'aprovado' && (
                  <button
                    type="button"
                    onClick={() => approveTruck(truck.id)}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle className="w-3.5 h-3.5" /> Aprovar
                  </button>
                )}

                {truck.status_publicacao !== 'reprovado' && (
                  <button
                    type="button"
                    onClick={() => rejectTruck(truck.id, 'Reprovado pela administração')}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-700 hover:bg-slate-600 text-white flex items-center gap-1 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Reprovar
                  </button>
                )}

                {pendingDeleteId === truck.id ? (
                  <div className="flex items-center gap-1.5 bg-red-500/10 border border-red-500/35 rounded-xl px-2 py-1">
                    <button
                      type="button"
                      data-testid={`admin-confirm-delete-${truck.id}`}
                      onClick={() => {
                        deleteTruck(truck.id);
                        setPendingDeleteId(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
                    >
                      Confirmar exclusão
                    </button>
                    <button
                      type="button"
                      data-testid={`admin-cancel-delete-${truck.id}`}
                      onClick={() => setPendingDeleteId(null)}
                      className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-testid={`admin-delete-truck-${truck.id}`}
                    onClick={() => setPendingDeleteId(truck.id)}
                    aria-label={`Excluir ${truck.titulo}`}
                    className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/30 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {visibleTrucks.length < filtered.length && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + ADMIN_ANUNCIOS_PAGE_SIZE)}
            className="px-6 py-2.5 rounded-xl bg-white dark:bg-[#0b162f] hover:bg-blue-50 dark:hover:bg-blue-950/60 border border-slate-300 dark:border-blue-500/35 text-xs font-extrabold text-[#1877f2] dark:text-[#38bdf8] cursor-pointer transition-colors"
          >
            Carregar mais anúncios ({visibleTrucks.length} de {filtered.length})
          </button>
        </div>
      )}

      {editingTruck && (
        <EditTruckModal
          truck={editingTruck}
          allowAdminFlags
          onSave={updateTruck}
          onClose={() => setEditingTruck(null)}
        />
      )}
    </div>
  );
};

/* --------------------------------------------------------------------------
   2. /admin/usuarios — User & Role Management
   -------------------------------------------------------------------------- */
export const AdminUsuariosPage: React.FC = () => {
  const { users, toggleUserActive, updateUserRole, vipUserIds, toggleUserVip } = useApp();
  const [search, setSearch] = useState('');

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      `${u.nome} ${u.email} ${u.telefone} ${u.role}`.toLowerCase().includes(q)
    );
  }, [users, search]);

  return (
    <div className="site-container py-8 space-y-6">
      <AdminBackHeader
        title="Gestão de Usuários e Permissões"
        subtitle="Gerencie perfis de acesso (Comprador, Vendedor, Revenda, Admin), selo VIP e bloqueios"
        icon={<Icon3DUsers className="w-14 h-14" />}
      />

      <div className="bg-white dark:bg-[#0b162f] p-4 rounded-2xl border border-slate-200 dark:border-blue-500/25 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            data-testid="admin-usuarios-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar usuário por nome, e-mail ou cargo..."
            className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
          />
        </div>
        <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
          <span>{filteredUsers.length} conta(s)</span>
          <span>·</span>
          <span className="text-amber-600 dark:text-amber-300 inline-flex items-center gap-1">
            <Crown className="w-3.5 h-3.5" /> {vipUserIds.length} VIP
          </span>
        </div>
      </div>

      <div className="bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm overflow-hidden">
        {filteredUsers.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Nenhum usuário encontrado para "{search}".
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-blue-900/50">
            {filteredUsers.map((u) => {
              const isVip = vipUserIds.includes(u.id);
              return (
                <div key={u.id} className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-black text-slate-900 dark:text-white">{u.nome}</h3>
                      <span className={`text-[11px] font-bold ${u.ativo ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                        {u.ativo ? '· Ativo' : '· Bloqueado'}
                      </span>
                      {isVip && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-700 dark:text-amber-300 text-[10px] font-black inline-flex items-center gap-1">
                          <Crown className="w-3 h-3" /> VIP
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {u.email} · {u.telefone} · Último acesso: {u.ultimo_acesso || 'Recente'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      data-testid={`admin-user-vip-btn-${u.id}`}
                      onClick={() => toggleUserVip(u.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition border ${
                        isVip
                          ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border-amber-400/40'
                          : 'bg-slate-50 dark:bg-[#060f24] hover:border-amber-400 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25'
                      }`}
                    >
                      <Crown className="w-3.5 h-3.5" />
                      <span>{isVip ? 'Remover VIP' : 'Dar VIP'}</span>
                    </button>

                    <select
                      value={u.role}
                      onChange={(e) => updateUserRole(u.id, e.target.value as UserRole)}
                      aria-label={`Permissão de ${u.nome}`}
                      className="bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
                    >
                      <option value="comprador">Comprador</option>
                      <option value="vendedor">Vendedor</option>
                      <option value="revenda">Revenda</option>
                      <option value="admin">Admin</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => toggleUserActive(u.id)}
                      className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                        u.ativo
                          ? 'bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      }`}
                    >
                      {u.ativo ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                      <span>{u.ativo ? 'Bloquear' : 'Reativar'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

/* --------------------------------------------------------------------------
   3. /admin/metricas — Real Platform Metrics
   -------------------------------------------------------------------------- */
export const AdminMetricasPage: React.FC = () => {
  const { trucks, partners, navigate } = useApp();
  const metrics = computePlatformMetrics(trucks, partners);
  const topTrucks = getTopPerformingTrucks(trucks, 5);

  const formatPrice = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(val);

  return (
    <div className="site-container py-8 space-y-8">
      <AdminBackHeader
        title="Métricas Reais da Plataforma"
        subtitle="Indicadores calculados em tempo real a partir dos anúncios cadastrados, visualizações e cliques no WhatsApp"
        icon={<Icon3DChart className="w-14 h-14" />}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-1.5">
          <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold">Visualizações Totais</span>
          <div className="text-3xl font-black text-slate-900 dark:text-white tabular-nums">{metrics.totalViews.toLocaleString('pt-BR')}</div>
          <span className="text-xs text-emerald-600 dark:text-[#4ade80] font-semibold">Acessos às páginas de detalhes</span>
        </div>

        <div className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-1.5">
          <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold">Cliques no WhatsApp</span>
          <div className="text-3xl font-black text-emerald-600 dark:text-[#25d366] tabular-nums">{metrics.totalWhatsappClicks}</div>
          <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">Cliques no botão de contato</span>
        </div>

        <div className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-1.5">
          <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold">Taxa de Cliques</span>
          <div className="text-3xl font-black text-[#1877f2] dark:text-[#38bdf8] tabular-nums">{metrics.whatsappConversionRate}%</div>
          <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">Views → WhatsApp</span>
        </div>

        <div className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-1.5">
          <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold">Estoque Anunciado</span>
          <div className="text-2xl font-black text-amber-600 dark:text-[#facc15] tabular-nums">{formatPrice(metrics.inventoryValue)}</div>
          <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">{metrics.publishedCount} veículos anunciados ativos</span>
        </div>
      </div>

      <div className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-4">
        <h2 className="text-base font-black text-slate-900 dark:text-white">Top 5 Anúncios por Engajamento</h2>
        <div className="divide-y divide-slate-200 dark:divide-blue-900/50">
          {topTrucks.map((t, index) => (
            <div key={t.id} className="py-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-lg bg-blue-100 text-[#1877f2] dark:bg-blue-950 dark:text-[#38bdf8] font-black text-xs flex items-center justify-center tabular-nums">
                  #{index + 1}
                </span>
                <div>
                  <button
                    type="button"
                    onClick={() => navigate(`/caminhoes/${t.id}`)}
                    className="text-sm font-bold text-slate-900 dark:text-white hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer text-left"
                  >
                    {t.titulo}
                  </button>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    {t.cidade}/{t.estado} · {formatPrice(t.preco)}
                  </div>
                </div>
              </div>
              <div className="text-right text-xs tabular-nums">
                <div className="font-bold text-slate-900 dark:text-white">{t.views.toLocaleString('pt-BR')} views</div>
                <div className="text-emerald-600 dark:text-[#25d366] font-bold">{t.cliques_whatsapp} cliques WhatsApp</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* --------------------------------------------------------------------------
   4. /admin/aparencia — Live Site Appearance, Cover & Installable Icon Packs
   -------------------------------------------------------------------------- */
export const AdminAparenciaPage: React.FC = () => {
  return (
    <div className="site-container py-8 space-y-6">
      <AdminBackHeader
        title="Editor de Aparência, Capa & Pacotes de Ícones"
        subtitle="Troque a foto de capa da Home, instale novos pacotes de ícones, personalize ícones individuais e exporte o Kit White-Label"
        icon={<Icon3DAppearance className="w-14 h-14" />}
      />

      <AdminWhiteLabelKitCard />

      <AdminAppearanceEditor />
    </div>
  );
};

/* --------------------------------------------------------------------------
   5. /admin/seguranca — Audit Logs & Security Controls
   -------------------------------------------------------------------------- */
export const AdminSegurancaPage: React.FC = () => {
  const { auditLogs } = useApp();

  return (
    <div className="site-container py-8 space-y-6">
      <AdminBackHeader
        title="Segurança & Logs de Auditoria"
        subtitle="Histórico de ações administrativas, aprovações, permissões e edições do sistema"
        icon={<Icon3DLock className="w-14 h-14" />}
      />

      <div className="bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-blue-900/50 flex items-center justify-between">
          <h2 className="text-sm font-black text-slate-900 dark:text-white">Eventos Recentes ({auditLogs.length})</h2>
          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">API Server-Side Protegida</span>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-blue-900/50 max-h-[520px] overflow-y-auto">
          {auditLogs.map(log => (
            <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5">
                <span className="font-mono font-bold text-[#1877f2] dark:text-[#38bdf8]">{log.acao}</span>
                <p className="text-slate-700 dark:text-slate-300">{log.detalhes}</p>
              </div>
              <div className="text-slate-500 dark:text-slate-400 tabular-nums shrink-0 text-[11px]">
                {new Date(log.created_at).toLocaleString('pt-BR')} · {log.user_id}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
