import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { OptimizedImage } from '../components/OptimizedImage';
import { SalesReceiptModal } from '../components/SalesReceiptModal';
import { SalesContractModal } from '../components/SalesContractModal';
import { FinancingSimulatorModal } from '../components/FinancingSimulatorModal';
import { EditTruckModal } from '../components/EditTruckModal';
import { TruckDatasheetModal } from '../components/TruckDatasheetModal';
import { CommercialInspectionModal } from '../components/CommercialInspectionModal';
import { CoverPhotoQualityPreview } from '../components/CoverPhotoQualityPreview';
import { TruckPhotoCompressorModal } from '../components/TruckPhotoCompressorModal';
import { DynamicSiteIcon } from '../components/Icons3D';
import { resolveCategoryIconKey } from '../utils/siteIconEngine';
import { VEHICLE_CATEGORIES } from '../data/vehicleCatalog';
import {
  computeCategoryInventoryCounts,
  getCategoryDisplayLabel,
} from '../utils/panelCategoryFilter';
import { promoteTruckCoverImage } from '../utils/coverPhotoQuality';
import type { CategoriaVeiculo, TruckItem } from '../types';
import {
  canAccessAdsManagementPanel,
  buildLoginRedirectUrl,
} from '../utils/accessControl';
import { getEffectiveNegotiationStatus, getMissingTruckSpecs } from '../utils/truckEdit';
import { buildTruckListingPath } from '../utils/smartShare';
import { getNextRepublishInfo } from '../utils/listingQualityAndDuplicate';
import {
  fetchMyIntelligenceApi,
  confirmListingAvailabilityApi,
  type MyIntelligenceResponse,
} from '../services/intelligenceService';
import {
  Truck,
  PlusCircle,
  Trash2,
  Eye,
  Phone,
  FileCheck2,
  FileSignature,
  FileText,
  Calculator,
  Edit3,
  BookmarkCheck,
  ClipboardCheck,
  Filter,
  X,
  Camera,
  CheckCircle2,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';

export const PanelAnunciosPage: React.FC = () => {
  const {
    currentUser,
    userRole,
    trucks,
    partners,
    siteSettings,
    showToast,
    updateTruck,
    deleteTruck,
    markSold,
    markReserved,
    navigate,
  } = useApp();
  const [filterStatus, setFilterStatus] = useState<string>('todos');
  const [filterCategory, setFilterCategory] = useState<'todos' | CategoriaVeiculo>('todos');
  const [highlightPulseKey, setHighlightPulseKey] = useState<string | null>(null);

  const [receiptTruck, setReceiptTruck] = useState<TruckItem | null>(null);
  const [contractTruck, setContractTruck] = useState<TruckItem | null>(null);
  const [financingTruck, setFinancingTruck] = useState<TruckItem | null>(null);
  const [editingTruck, setEditingTruck] = useState<TruckItem | null>(null);
  const [datasheetTruck, setDatasheetTruck] = useState<TruckItem | null>(null);
  const [inspectionTruck, setInspectionTruck] = useState<TruckItem | null>(null);
  const [showCoverQualityPreview, setShowCoverQualityPreview] = useState(true);
  const [inspectedCoverTruckId, setInspectedCoverTruckId] = useState<string | null>(null);
  const [showPhotoCompressor, setShowPhotoCompressor] = useState(false);
  const [myIntelligence, setMyIntelligence] = useState<MyIntelligenceResponse | null>(null);
  const [confirmingListingId, setConfirmingListingId] = useState<string | null>(null);

  const hasAdsAccess = canAccessAdsManagementPanel(currentUser, userRole);

  useEffect(() => {
    if (!hasAdsAccess) {
      navigate(buildLoginRedirectUrl('/painel/anuncios', 'unauthenticated'));
      return;
    }
    let active = true;
    void fetchMyIntelligenceApi().then((res) => {
      if (active && res.ok) {
        setMyIntelligence(res);
      }
    });
    return () => {
      active = false;
    };
  }, [hasAdsAccess, navigate, trucks.length]);

  const handleCategorySelect = (category: 'todos' | CategoriaVeiculo) => {
    setFilterCategory(category);
    setHighlightPulseKey(`${category}-${Date.now()}`);
  };

  useEffect(() => {
    if (!highlightPulseKey) return;
    const timer = setTimeout(() => {
      setHighlightPulseKey(null);
    }, 750);
    return () => clearTimeout(timer);
  }, [highlightPulseKey]);

  const canIssueSalesDocuments = Boolean(currentUser);

  const myTrucks = useMemo(
    () => trucks.filter((t) => currentUser && t.user_id === currentUser.id),
    [trucks, currentUser]
  );

  const categoryCounts = useMemo(() => {
    return computeCategoryInventoryCounts(myTrucks);
  }, [myTrucks]);

  const filtered = useMemo(() => {
    return myTrucks.filter((t) => {
      if (filterCategory !== 'todos' && t.perfil !== filterCategory) {
        return false;
      }
      const negStatus = getEffectiveNegotiationStatus(t);
      if (filterStatus === 'ativos') return t.status_publicacao === 'aprovado' && !t.vendido;
      if (filterStatus === 'reservados') return negStatus === 'reservado';
      if (filterStatus === 'pendentes') return t.status_publicacao === 'pendente';
      if (filterStatus === 'reprovados') return t.status_publicacao === 'reprovado';
      if (filterStatus === 'vendidos') return t.vendido;
      return true;
    });
  }, [myTrucks, filterCategory, filterStatus]);

  const activeCategoryMeta = useMemo(() => {
    if (filterCategory === 'todos') return null;
    return VEHICLE_CATEGORIES.find((c) => c.id === filterCategory) || null;
  }, [filterCategory]);

  const getCategoryLabel = (perfil?: string) => {
    return getCategoryDisplayLabel(perfil);
  };

  if (!hasAdsAccess) {
    return null;
  }

  const handleInspectCoverPhoto = (truckId: string) => {
    setInspectedCoverTruckId(truckId);
    setShowCoverQualityPreview(true);
    if (typeof document !== 'undefined') {
      document
        .getElementById('cover-photo-quality-preview')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handlePromoteCoverPhoto = (truck: TruckItem, imageId: string) => {
    const reordered = promoteTruckCoverImage(truck.imagens || [], imageId);
    if (reordered.length === 0) return;
    updateTruck(truck.id, { imagens: reordered });
    showToast('Foto definida como capa principal do anúncio.', 'success');
  };

  const handleConfirmAvailability = async (truckId: string) => {
    setConfirmingListingId(truckId);
    const res = await confirmListingAvailabilityApi(truckId);
    setConfirmingListingId(null);
    if (!res.ok) {
      showToast(res.error || 'Não foi possível confirmar a disponibilidade.', 'error');
      return;
    }
    if (res.listing) {
      updateTruck(truckId, {
        confirmado_em: res.listing.confirmado_em,
        aviso_confirmacao_enviado_em: undefined,
        prioridade_reduzida: false,
        suspenso: false,
        suspenso_motivo: undefined,
      });
    }
    const refreshed = await fetchMyIntelligenceApi();
    if (refreshed.ok) setMyIntelligence(refreshed);
    showToast(
      res.message || 'Disponibilidade confirmada! Anúncio mantido com prioridade normal.',
      'success'
    );
  };

  const formatPrice = (val: number) => {
    if (!Number.isFinite(val) || val <= 0) {
      return 'Valor a consultar';
    }
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
    }).format(val);
  };

  return (
    <div className="site-container py-5 space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white dark:bg-[#0b162f] p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-blue-500/25">
        <div className="space-y-0.5">
          <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white leading-tight">Meus Anúncios</h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Gerencie seus veículos, confira a qualidade das capas, emita documentos PDF e simule financiamentos
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
          >
            <option value="todos">Todos os Status</option>
            <option value="ativos">Ativos / Publicados</option>
            <option value="reservados">Reservados</option>
            <option value="pendentes">Pendentes de Moderação</option>
            <option value="reprovados">Reprovados (Precisa Ajuste)</option>
            <option value="vendidos">Vendidos</option>
          </select>
          <button
            type="button"
            onClick={() => navigate('/anunciar')}
            className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-3.5 py-2 rounded-xl text-xs font-bold transition inline-flex items-center gap-1.5 shadow cursor-pointer whitespace-nowrap"
          >
            <PlusCircle className="w-3.5 h-3.5 shrink-0" />
            <span>Novo Anúncio</span>
          </button>
        </div>
      </div>

      {myIntelligence?.planBenefits && (
        <div
          data-testid="panel-anuncios-plan-benefits"
          className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700 dark:text-slate-200">
            <span className="inline-flex items-center gap-1.5 font-black text-[#1d4ed8] dark:text-[#38bdf8]">
              <ShieldCheck className="w-4 h-4" />
              Plano ativo: {myIntelligence.planBenefits.planName}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums font-semibold">
              {myIntelligence.planBenefits.activeCount} de {myIntelligence.planBenefits.listingLimit >= 9999 ? 'ilimitados' : myIntelligence.planBenefits.listingLimit} anúncio(s) ativo(s)
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold">
              {myIntelligence.planBenefits.autoDestaque
                ? 'Destaque automático e renovação 7d inclusos'
                : 'Renovação automática a cada 7 dias inclusa'}
            </span>
          </div>
          {!myIntelligence.planBenefits.autoDestaque && (
            <button
              type="button"
              onClick={() => navigate('/planos')}
              className="text-xs font-extrabold text-[#1877f2] dark:text-[#38bdf8] hover:underline cursor-pointer self-start sm:self-auto"
            >
              Ver planos com destaque →
            </button>
          )}
        </div>
      )}

      {/* Interactive Category Filter Bar with Micro-Animations & Highlight */}
      <div className="bg-white dark:bg-[#0b162f] p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Categorias Principais
            </h2>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-blue-500/20 text-slate-700 dark:text-blue-300 tabular-nums">
              {myTrucks.length} no estoque
            </span>
          </div>
          {activeCategoryMeta && (
            <button
              type="button"
              onClick={() => handleCategorySelect('todos')}
              className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer transition"
            >
              <X className="w-3.5 h-3.5" />
              <span>Ver todas as categorias</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filtrar por categoria principal">
          <button
            type="button"
            role="tab"
            aria-selected={filterCategory === 'todos'}
            onClick={() => handleCategorySelect('todos')}
            className={`px-3.5 py-2 rounded-2xl text-xs font-black border transition-all cursor-pointer inline-flex items-center gap-2 ${
              filterCategory === 'todos'
                ? 'bg-[#1877f2] text-white border-[#1877f2] shadow-sm category-filter-btn-active'
                : 'bg-slate-50 dark:bg-[#060f24] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/50 hover:bg-slate-100 dark:hover:bg-[#0c1a3b]'
            }`}
          >
            <span>Todos</span>
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                filterCategory === 'todos'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200/80 dark:bg-blue-500/25 text-slate-700 dark:text-blue-300'
              }`}
            >
              {categoryCounts.todos}
            </span>
          </button>

          {VEHICLE_CATEGORIES.map((cat) => {
            const isSelected = filterCategory === cat.id;
            const count = categoryCounts[cat.id] || 0;
            const iconKey = resolveCategoryIconKey(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`panel-anuncios-filter-${cat.id}`}
                onClick={() => handleCategorySelect(cat.id)}
                className={`px-3.5 py-2 rounded-2xl text-xs font-black border transition-all cursor-pointer inline-flex items-center gap-2 ${
                  isSelected
                    ? 'bg-[#1877f2] text-white border-[#1877f2] shadow-sm category-filter-btn-active'
                    : 'bg-slate-50 dark:bg-[#060f24] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400/50 hover:bg-slate-100 dark:hover:bg-[#0c1a3b]'
                }`}
              >
                <span className="w-4 h-4 flex items-center justify-center shrink-0">
                  <DynamicSiteIcon iconKey={iconKey} preset="compact" className="w-4 h-4 object-contain" />
                </span>
                <span>{cat.label}</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : count > 0
                      ? 'bg-blue-100 dark:bg-blue-500/30 text-[#1d4ed8] dark:text-[#38bdf8]'
                      : 'bg-slate-200/60 dark:bg-slate-800 text-slate-400 dark:text-slate-500'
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
            data-testid="panel-anuncios-active-strip"
            className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-500/30 text-xs text-[#1d4ed8] dark:text-[#38bdf8] category-badge-pop"
          >
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 flex items-center justify-center shrink-0">
                <DynamicSiteIcon iconKey={resolveCategoryIconKey(activeCategoryMeta.id)} preset="compact" className="w-4 h-4 object-contain" />
              </span>
              <span className="font-extrabold">
                Filtro ativo: {activeCategoryMeta.label} ({filtered.length} veículo{filtered.length === 1 ? '' : 's'} exibido{filtered.length === 1 ? '' : 's'})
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

      {filtered.length > 0 && (
        <CoverPhotoQualityPreview
          trucks={filtered}
          selectedTruckId={inspectedCoverTruckId}
          onSelectTruck={(id) => setInspectedCoverTruckId(id)}
          onEditTruck={(truck) => setEditingTruck(truck)}
          onPromoteCover={handlePromoteCoverPhoto}
          onOpenCompressor={() => setShowPhotoCompressor(true)}
          isExpanded={showCoverQualityPreview}
          onToggleExpand={() => setShowCoverQualityPreview((prev) => !prev)}
        />
      )}

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#0b162f] p-16 rounded-3xl text-center border border-slate-200 dark:border-blue-500/25 space-y-4 shadow-sm">
          <Truck className="w-12 h-12 text-slate-400 mx-auto" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Nenhum anúncio encontrado</h3>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Você ainda não possui anúncios nesta categoria.
          </p>
          <button
            type="button"
            onClick={() => navigate('/anunciar')}
            className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow cursor-pointer"
          >
            Criar Primeiro Anúncio
          </button>
        </div>
      ) : (
        <div key={highlightPulseKey || `${filterCategory}-${filterStatus}`} className="grid grid-cols-1 gap-3">
          {filtered.map((truck, idx) => {
            const img =
              truck.imagens?.[0]?.image_url ||
              '/src/assets/images/truck_actros_white_1794670547112.jpg';
            const isTopRow = idx < 3;
            return (
              <div
                key={truck.id}
                style={{ animationDelay: `${Math.min(idx, 8) * 40}ms` }}
                className={`${
                  isTopRow ? 'card-perf' : 'cv-auto cv-auto-row truck-row-perf'
                } category-filter-item-enter ${
                  highlightPulseKey ? 'category-highlight-pulse-active' : ''
                } bg-white dark:bg-[#0b162f] p-4 rounded-2xl border border-slate-200 dark:border-blue-500/25 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3.5 transition-all`}
              >
                <div className="flex items-center gap-3 w-full lg:w-auto min-w-0">
                  <OptimizedImage
                    src={img}
                    alt={truck.titulo}
                    variant="thumb"
                    priority={isTopRow}
                    nativeLazy
                    useCvAuto={!isTopRow}
                    wrapperClassName="w-24 h-18 rounded-xl shrink-0"
                    className="w-full h-full object-cover"
                  />
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="bg-slate-100 dark:bg-blue-500/15 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-blue-500/30 text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                        <DynamicSiteIcon iconKey={resolveCategoryIconKey(truck.perfil)} preset="compact" className="w-3.5 h-3.5 object-contain inline-block" />
                        <span>{getCategoryLabel(truck.perfil)}</span>
                      </span>
                      {truck.status_publicacao === 'aprovado' && !truck.vendido && (
                        <span className="bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-[#4ade80] border border-emerald-200 dark:border-emerald-500/30 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                          Publicado
                        </span>
                      )}
                      {truck.status_publicacao === 'pendente' && (
                        <span className="bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-[#facc15] border border-amber-200 dark:border-amber-500/30 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                          Em Moderação
                        </span>
                      )}
                      {truck.status_publicacao === 'reprovado' && (
                        <span className="bg-red-100 dark:bg-red-500/20 text-red-800 dark:text-red-300 border border-red-300 dark:border-red-500/40 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                          Reprovado · Ajuste necessário
                        </span>
                      )}
                      {getEffectiveNegotiationStatus(truck) === 'reservado' && (
                        <span
                          data-testid={`panel-anuncio-badge-reservado-${truck.id}`}
                          className="bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-[#fde047] border border-amber-300 dark:border-amber-400/50 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full"
                        >
                          Reservado
                        </span>
                      )}
                      {getEffectiveNegotiationStatus(truck) === 'em_negociacao' && (
                        <span className="bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-400/45 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                          Em Negociação
                        </span>
                      )}
                      {truck.vendido && (
                        <span className="bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/30 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                          Vendido
                        </span>
                      )}
                    </div>
                    <h3
                      className="text-sm font-bold text-slate-900 dark:text-white cursor-pointer hover:text-[#1877f2] dark:hover:text-[#38bdf8] transition truncate"
                      onClick={() => navigate(buildTruckListingPath(truck))}
                    >
                      {truck.titulo}
                    </h3>
                    <div className="text-xs font-black text-emerald-700 dark:text-[#4ade80] tabular-nums">
                      {formatPrice(truck.preco)}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-3 tabular-nums">
                      <span>
                        <Eye className="w-3 h-3 inline mr-1" />
                        {truck.views} views
                      </span>
                      <span>
                        <Phone className="w-3 h-3 inline mr-1" />
                        {truck.cliques_whatsapp} WhatsApp
                      </span>
                      {truck.destaque && (
                        <span className="font-bold text-amber-700 dark:text-amber-300">
                          · Em destaque na vitrine
                        </span>
                      )}
                      {(() => {
                        const itemIntel = myIntelligence?.items?.[truck.id];
                        const bump = itemIntel?.renewalInfo || getNextRepublishInfo(truck);
                        if (!bump.eligible) return null;
                        return (
                          <span
                            data-testid={`panel-anuncio-bump-info-${truck.id}`}
                            className="text-slate-500 dark:text-slate-400"
                          >
                            · Topo automático: {bump.daysSinceLastBump === 0 ? 'hoje' : `há ${bump.daysSinceLastBump} dia(s)`} · próximo em {bump.daysUntilNextBump} dia(s)
                          </span>
                        );
                      })()}
                    </div>
                    {(() => {
                      const itemIntel = myIntelligence?.items?.[truck.id];
                      if (!itemIntel) return null;
                      const q = itemIntel.quality;
                      const p = itemIntel.priceAnalysis;
                      return (
                        <div
                          data-testid={`panel-anuncio-intelligence-${truck.id}`}
                          className="mt-1.5 p-2.5 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200/80 dark:border-blue-500/20 text-[11px] space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span
                              className={`font-extrabold tabular-nums ${
                                q.score >= 90
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : q.score >= 75
                                    ? 'text-blue-700 dark:text-sky-300'
                                    : q.score >= 50
                                      ? 'text-amber-700 dark:text-amber-300'
                                      : 'text-red-700 dark:text-red-400'
                              }`}
                            >
                              Qualidade: {q.score}/100 ({q.bandLabel})
                            </span>
                            <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 font-semibold">
                              <TrendingUp className="w-3 h-3 text-[#1877f2] shrink-0" />
                              {p.classificationLabel} · {p.originLabel}
                            </span>
                          </div>
                          {q.suggestions.length > 0 && !truck.vendido && (
                            <p className="text-slate-600 dark:text-slate-300">
                              <strong className="text-slate-800 dark:text-slate-100">Assistente de melhoria:</strong>{' '}
                              {q.suggestions.slice(0, 2).join(' ')}
                            </p>
                          )}
                          {(itemIntel.needsAvailabilityConfirmation || truck.suspenso || truck.prioridade_reduzida) && !truck.vendido && (
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-blue-500/15">
                              <span className="text-amber-800 dark:text-amber-300 font-bold">
                                {truck.suspenso
                                  ? truck.suspenso_motivo || 'Anúncio suspenso aguardando confirmação.'
                                  : itemIntel.monitoringReasons.join(' ') || 'Confirme se este veículo continua disponível.'}
                              </span>
                              <button
                                type="button"
                                data-testid={`panel-anuncio-confirm-availability-${truck.id}`}
                                disabled={confirmingListingId === truck.id}
                                onClick={() => void handleConfirmAvailability(truck.id)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>
                                  {confirmingListingId === truck.id ? 'Confirmando...' : 'Confirmar disponibilidade'}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                    {truck.status_publicacao === 'reprovado' && (
                      <div
                        data-testid={`panel-anuncio-rejected-box-${truck.id}`}
                        className="mt-1.5 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/35 text-[11px] text-red-900 dark:text-red-200 space-y-2"
                      >
                        <p className="font-extrabold">
                          Checklist pendente para aprovação automática:
                        </p>
                        {Array.isArray(truck.motivos_reprovacao) && truck.motivos_reprovacao.length > 0 ? (
                          <ul className="list-disc pl-4 space-y-0.5 font-semibold">
                            {truck.motivos_reprovacao.map((reason, rIdx) => (
                              <li key={rIdx}>{reason}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="font-semibold">
                            {truck.motivo_reprovacao || 'Ajuste fotos e detalhes do anúncio e reenvie para nova avaliação.'}
                          </p>
                        )}
                        <div className="flex flex-wrap gap-2 pt-0.5">
                          <button
                            type="button"
                            data-testid={`panel-anuncio-fix-resubmit-${truck.id}`}
                            onClick={() => setEditingTruck(truck)}
                            className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-extrabold cursor-pointer"
                          >
                            Corrigir e reenviar
                          </button>
                        </div>
                      </div>
                    )}
                    {(() => {
                      const missingSpecs = getMissingTruckSpecs(truck);
                      if (missingSpecs.length === 0 || truck.vendido) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => setEditingTruck(truck)}
                          className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border border-amber-300 dark:border-amber-400/40 text-[11px] font-bold text-amber-900 dark:text-[#fde047] text-left cursor-pointer transition"
                        >
                          <Edit3 className="w-3 h-3 shrink-0" />
                          <span>
                            Falta informar: {missingSpecs.map((s) => s.label).join(', ')} (Clique para adicionar)
                          </span>
                        </button>
                      );
                    })()}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 w-full lg:w-auto justify-start lg:justify-end flex-wrap">

                  <button
                    type="button"
                    data-testid={`panel-anuncio-capa-${truck.id}`}
                    onClick={() => handleInspectCoverPhoto(truck.id)}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 border border-sky-200 dark:border-sky-400/40 text-sky-800 dark:text-sky-200 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    <Camera className="w-3.5 h-3.5 shrink-0" />
                    <span>Ver Capa</span>
                  </button>

                  <button
                    type="button"
                    data-testid={`panel-anuncio-ficha-pdf-${truck.id}`}
                    onClick={() => setDatasheetTruck(truck)}
                    className="px-3 py-2 rounded-xl text-xs font-extrabold bg-indigo-50 dark:bg-indigo-500/20 hover:bg-indigo-100 dark:hover:bg-indigo-500/30 border border-indigo-200 dark:border-indigo-400/40 text-indigo-700 dark:text-indigo-200 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Ficha PDF</span>
                  </button>

                  {canIssueSalesDocuments && (
                    <button
                      type="button"
                      data-testid={`panel-anuncio-laudo-inspecao-${truck.id}`}
                      onClick={() => setInspectionTruck(truck)}
                      className="px-3 py-2 rounded-xl text-xs font-extrabold bg-teal-50 dark:bg-teal-500/20 hover:bg-teal-100 dark:hover:bg-teal-500/30 border border-teal-200 dark:border-teal-400/40 text-teal-800 dark:text-teal-200 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      <span>Dossiê Visual</span>
                    </button>
                  )}

                  {canIssueSalesDocuments && (
                    <>
                      <button
                        type="button"
                        onClick={() => setReceiptTruck(truck)}
                        className="px-3 py-2 rounded-xl text-xs font-bold bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-100 dark:hover:bg-emerald-600/30 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-200 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>Recibo</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setContractTruck(truck)}
                        className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-200 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                      >
                        <FileSignature className="w-3.5 h-3.5" />
                        <span>Contrato</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setFinancingTruck(truck)}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-blue-50 dark:bg-blue-600/20 hover:bg-blue-100 dark:hover:bg-blue-600/30 border border-blue-200 dark:border-blue-500/35 text-blue-700 dark:text-sky-200 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    <Calculator className="w-3.5 h-3.5" />
                    <span>Financiar</span>
                  </button>

                  <button
                    type="button"
                    data-testid={`panel-edit-truck-${truck.id}`}
                    onClick={() => setEditingTruck(truck)}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-[#060f24] hover:bg-blue-50 dark:hover:bg-blue-600/25 border border-slate-300 dark:border-blue-500/35 text-[#1877f2] dark:text-[#38bdf8] inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>

                  <button
                    type="button"
                    data-testid={`panel-reserve-truck-${truck.id}`}
                    onClick={() => markReserved(truck.id, !truck.reservado)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                      truck.reservado
                        ? 'bg-amber-500 text-slate-950 border-amber-400 hover:bg-amber-400'
                        : 'bg-amber-50 dark:bg-[#060f24] border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-[#fde047] hover:bg-amber-100 dark:hover:bg-amber-500/15'
                    }`}
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>{truck.reservado ? 'Cancelar reserva' : 'Reservado'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => markSold(truck.id, !truck.vendido)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer whitespace-nowrap ${
                      truck.vendido
                        ? 'bg-slate-50 dark:bg-[#060f24] border-slate-300 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                        : 'bg-emerald-50 dark:bg-[#060f24] border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-[#4ade80] hover:bg-emerald-100 dark:hover:bg-emerald-600/15'
                    }`}
                  >
                    {truck.vendido ? 'Reabrir anúncio' : 'Marcar Vendido'}
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate(`/caminhoes/${truck.id}`)}
                    className="p-2.5 bg-slate-50 dark:bg-[#060f24] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/25 rounded-xl text-slate-700 dark:text-slate-200 transition cursor-pointer"
                    title="Ver no site"
                    aria-label={`Ver ${truck.titulo} no site`}
                  >
                    <Eye className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteTruck(truck.id)}
                    className="p-2.5 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 rounded-xl transition cursor-pointer"
                    title="Excluir"
                    aria-label={`Excluir ${truck.titulo}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {canIssueSalesDocuments && receiptTruck && (
        <SalesReceiptModal
          truck={receiptTruck}
          siteSettings={siteSettings}
          defaultSellerName={currentUser?.nome}
          onClose={() => setReceiptTruck(null)}
          onSuccess={(filename) =>
            showToast(`Recibo de Compra e Venda (${filename}) baixado em PDF!`, 'success')
          }
          onError={(msg) => showToast(msg, 'error')}
        />
      )}

      {canIssueSalesDocuments && contractTruck && (
        <SalesContractModal
          truck={contractTruck}
          siteSettings={siteSettings}
          defaultSellerName={currentUser?.nome}
          onClose={() => setContractTruck(null)}
          onSavedLocally={(contract) =>
            showToast(`Contrato ${contract.numeroContrato} salvo localmente!`, 'success')
          }
          onSuccess={(filename) =>
            showToast(`Contrato de Compra e Venda (${filename}) baixado em PDF!`, 'success')
          }
          onError={(msg) => showToast(msg, 'error')}
        />
      )}

      {financingTruck && (
        <FinancingSimulatorModal
          trucks={myTrucks.length > 0 ? myTrucks : trucks}
          initialTruckId={financingTruck.id}
          sitePhone={siteSettings.phone}
          onClose={() => setFinancingTruck(null)}
          onOpenContract={
            canIssueSalesDocuments
              ? (truck) => {
                  setFinancingTruck(null);
                  setContractTruck(truck);
                }
              : undefined
          }
          onNotify={(msg, type = 'info') => showToast(msg, type)}
        />
      )}

      {editingTruck && (
        <EditTruckModal
          truck={editingTruck}
          allowAdminFlags={false}
          onSave={(id, updates) => {
            const payload =
              editingTruck.status_publicacao === 'reprovado'
                ? ({ ...updates, resubmit_for_review: true } as Partial<TruckItem>)
                : updates;
            updateTruck(id, payload);
          }}
          onClose={() => setEditingTruck(null)}
        />
      )}

      {datasheetTruck && (
        <TruckDatasheetModal
          truck={datasheetTruck}
          siteSettings={siteSettings}
          partnerStore={
            datasheetTruck.revenda_id
              ? partners.find((p) => p.id === datasheetTruck.revenda_id) || null
              : null
          }
          sellerProfile={currentUser}
          onClose={() => setDatasheetTruck(null)}
          onSuccess={(filename) => {
            showToast(`Ficha Técnica (${filename}) baixada em PDF!`, 'success');
          }}
          onError={(msg) => showToast(msg, 'error')}
        />
      )}

      {canIssueSalesDocuments && inspectionTruck && (
        <CommercialInspectionModal
          truck={inspectionTruck}
          currentUser={currentUser}
          userRole={userRole}
          sellerProfile={currentUser}
          isVipPro={userRole === 'revenda'}
          onClose={() => setInspectionTruck(null)}
          onNotify={(msg, type = 'info') => showToast(msg, type)}
        />
      )}

      {showPhotoCompressor && (
        <TruckPhotoCompressorModal
          onClose={() => setShowPhotoCompressor(false)}
          onNotify={(msg, type = 'info') => showToast(msg, type)}
        />
      )}
    </div>
  );
};
