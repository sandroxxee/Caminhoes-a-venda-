import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Megaphone,
  Sparkles,
  Image as ImageIcon,
  Film,
  ExternalLink,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Truck,
  Link2,
  Play,
  PlusCircle,
} from 'lucide-react';
import type { CategoriaVeiculo, TruckItem } from '../types';
import { formatBRL } from '../utils/massBroadcast';

export type CampaignDestination = 'broadcast' | 'paid_ads';

interface AdvertisingCenterSectionProps {
  trucks: TruckItem[];
  activeCampaignTruckIds: string[];
  onStartCampaign: (truck: TruckItem, destination: CampaignDestination) => void;
  onOpenArtStudio: (truck: TruckItem, photoUrl?: string) => void;
  onOpenVideoStudio: (truck: TruckItem, photoUrl?: string) => void;
  onOpenListing: (truckId: string) => void;
  onOpenPublishListing: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

type QuickFilterMode = 'disponiveis' | 'com_midia' | 'abaixo_fipe' | 'todos';

const CATEGORY_LABELS: Record<CategoriaVeiculo, string> = {
  caminhoes: 'Caminhões',
  carretas: 'Carretas',
  implementos: 'Implementos',
  maquinas: 'Máquinas',
  pecas: 'Peças',
};

const PUB_STATUS_LABELS: Record<string, string> = {
  aprovado: 'Aprovado',
  pendente: 'Pendente',
  rascunho: 'Rascunho',
  reprovado: 'Reprovado',
  arquivado: 'Arquivado',
};

const NEG_STATUS_LABELS: Record<string, string> = {
  disponivel: 'Disponível',
  reservado: 'Reservado',
  em_negociacao: 'Em negociação',
  vendido: 'Vendido',
};

function sanitizeMediaUrl(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,/i.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function isDirectVideoFile(url: string): boolean {
  return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url);
}

function getOrderedPhotos(truck: TruckItem): Array<{ id: string; url: string; principal: boolean }> {
  if (!Array.isArray(truck.imagens)) return [];
  const sorted = [...truck.imagens].sort((a, b) => {
    if (a.principal && !b.principal) return -1;
    if (!a.principal && b.principal) return 1;
    return (a.ordem ?? 999) - (b.ordem ?? 999);
  });

  const valid: Array<{ id: string; url: string; principal: boolean }> = [];
  const seen = new Set<string>();
  for (const img of sorted) {
    const safeUrl = sanitizeMediaUrl(img?.image_url);
    if (safeUrl && !seen.has(safeUrl)) {
      seen.add(safeUrl);
      valid.push({ id: img.id || safeUrl, url: safeUrl, principal: Boolean(img.principal) });
    }
  }
  return valid;
}

function formatMileage(km: number): string {
  if (!Number.isFinite(km) || km <= 0) return 'Novo / 0 km';
  return `${km.toLocaleString('pt-BR')} km`;
}

export const AdvertisingCenterSection: React.FC<AdvertisingCenterSectionProps> = ({
  trucks,
  activeCampaignTruckIds,
  onStartCampaign,
  onOpenArtStudio,
  onOpenVideoStudio,
  onOpenListing,
  onOpenPublishListing,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('todos');
  const [stateFilter, setStateFilter] = useState<string>('todos');
  const [quickFilter, setQuickFilter] = useState<QuickFilterMode>('disponiveis');

  const [focusedTruckId, setFocusedTruckId] = useState<string>(() => trucks[0]?.id || '');
  const [activePhotoIndex, setActivePhotoIndex] = useState<number>(0);
  const [mediaTab, setMediaTab] = useState<'fotos' | 'video'>('fotos');
  const [descriptionExpanded, setDescriptionExpanded] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const availableStates = useMemo(() => {
    const set = new Set<string>();
    for (const t of trucks) {
      if (t.estado) set.add(t.estado.toUpperCase());
    }
    return Array.from(set).sort();
  }, [trucks]);

  const filteredListings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return trucks.filter((t) => {
      if (quickFilter === 'disponiveis') {
        if (t.vendido || t.status_publicacao === 'reprovado' || t.status_publicacao === 'arquivado') {
          return false;
        }
      } else if (quickFilter === 'com_midia') {
        const hasPhotos = getOrderedPhotos(t).length > 0;
        const hasVideo = Boolean(sanitizeMediaUrl(t.video_url));
        if (!hasPhotos && !hasVideo) return false;
      } else if (quickFilter === 'abaixo_fipe') {
        const belowFipe =
          Boolean(t.abaixo_fipe) ||
          (typeof t.preco_fipe === 'number' && t.preco_fipe > 0 && t.preco < t.preco_fipe);
        if (!belowFipe) return false;
      }

      if (categoryFilter !== 'todos' && t.perfil !== categoryFilter) {
        return false;
      }
      if (stateFilter !== 'todos' && t.estado.toUpperCase() !== stateFilter) {
        return false;
      }

      if (q) {
        const haystack = [
          t.id,
          t.titulo,
          t.marca,
          t.modelo,
          t.cidade,
          t.estado,
          t.carroceria,
          t.tracao,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [trucks, searchQuery, categoryFilter, stateFilter, quickFilter]);

  const selectedTruck = useMemo(() => {
    if (filteredListings.length === 0) return null;
    return filteredListings.find((t) => t.id === focusedTruckId) || filteredListings[0];
  }, [filteredListings, focusedTruckId]);

  // Reset media viewer state whenever the focused listing changes
  useEffect(() => {
    setActivePhotoIndex(0);
    setMediaTab('fotos');
    setDescriptionExpanded(false);
    setCopiedLink(false);
  }, [selectedTruck?.id]);

  const selectedPhotos = useMemo(
    () => (selectedTruck ? getOrderedPhotos(selectedTruck) : []),
    [selectedTruck]
  );

  const safeVideoUrl = useMemo(
    () => (selectedTruck ? sanitizeMediaUrl(selectedTruck.video_url) : null),
    [selectedTruck]
  );

  const clampedPhotoIndex =
    selectedPhotos.length > 0 ? Math.min(activePhotoIndex, selectedPhotos.length - 1) : 0;
  const currentPhoto = selectedPhotos[clampedPhotoIndex] || null;

  const originUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://caminhoesavenda.com';

  const originalListingUrl = selectedTruck ? `${originUrl}/caminhoes/${selectedTruck.id}` : '';

  const fipeDiffInfo = useMemo(() => {
    if (!selectedTruck || !selectedTruck.preco_fipe || selectedTruck.preco_fipe <= 0) return null;
    const diff = selectedTruck.preco_fipe - selectedTruck.preco;
    const pct = Math.round((Math.abs(diff) / selectedTruck.preco_fipe) * 100);
    return {
      isBelow: diff > 0,
      diffBrl: Math.abs(diff),
      pct,
    };
  }, [selectedTruck]);

  const specEntries = useMemo(() => {
    if (!selectedTruck) return [];
    const entries: Array<{ label: string; value: string; tabular?: boolean }> = [
      { label: 'Marca / Modelo', value: `${selectedTruck.marca} ${selectedTruck.modelo}`.trim() },
      {
        label: 'Ano Fab. / Mod.',
        value: `${selectedTruck.ano_fabricacao}/${selectedTruck.ano_modelo}`,
        tabular: true,
      },
      { label: 'Quilometragem', value: formatMileage(selectedTruck.quilometragem), tabular: true },
      { label: 'Localização', value: `${selectedTruck.cidade}/${selectedTruck.estado}` },
    ];
    if (selectedTruck.tracao) entries.push({ label: 'Tração', value: selectedTruck.tracao });
    if (selectedTruck.cambio) entries.push({ label: 'Câmbio', value: selectedTruck.cambio });
    if (selectedTruck.combustivel)
      entries.push({ label: 'Combustível', value: selectedTruck.combustivel });
    if (selectedTruck.carroceria)
      entries.push({ label: 'Carroceria', value: selectedTruck.carroceria });
    if (selectedTruck.motor) entries.push({ label: 'Motor', value: selectedTruck.motor });
    if (selectedTruck.cor) entries.push({ label: 'Cor', value: selectedTruck.cor });
    if (selectedTruck.whatsapp || selectedTruck.telefone) {
      entries.push({
        label: 'Contato / WhatsApp',
        value: selectedTruck.telefone || selectedTruck.whatsapp,
        tabular: true,
      });
    }
    return entries;
  }, [selectedTruck]);

  const handleCopyOriginalLink = async () => {
    if (!originalListingUrl) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(originalListingUrl);
      }
      setCopiedLink(true);
      onNotify('Link original do anúncio copiado!', 'success');
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      onNotify('Não foi possível copiar automaticamente. Copie o endereço exibido.', 'warning');
    }
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setCategoryFilter('todos');
    setStateFilter('todos');
    setQuickFilter('todos');
  };

  const markImageBroken = (url: string) => {
    setBrokenImages((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  };

  const isSelectedInActiveCampaign = Boolean(
    selectedTruck && activeCampaignTruckIds.includes(selectedTruck.id)
  );

  return (
    <section
      id="central-inteligente-publicidade"
      aria-label="Central Inteligente de Publicidade — Seleção de Anúncio"
      className="bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 p-5 sm:p-6 space-y-6"
    >
      {/* Section Header & Filter Controls */}
      <div className="space-y-4 pb-5 border-b border-slate-200 dark:border-blue-900/60">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#1877f2] dark:text-[#38bdf8]">
              Central Inteligente de Publicidade
            </p>
            <h2 className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Selecionar Anúncio para Iniciar Campanha
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
              Escolha um anúncio real cadastrado no portal para conferir suas fotos, vídeo, ficha
              técnica e link original antes de iniciar a campanha ou criar criativos.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
            <span>
              Exibindo <strong className="text-slate-900 dark:text-white">{filteredListings.length}</strong> de{' '}
              <strong className="text-slate-900 dark:text-white">{trucks.length}</strong> anúncios reais
            </span>
          </div>
        </div>

        {/* Search, Selects & Segmented Filter Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-5 relative">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="text"
              aria-label="Buscar anúncio por título, marca, modelo, cidade ou ID"
              placeholder="Buscar por título, marca, modelo, cidade ou ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1877f2]"
            />
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filtrar anúncios por categoria"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1877f2]"
            >
              <option value="todos">Todas categorias</option>
              <option value="caminhoes">Caminhões</option>
              <option value="carretas">Carretas</option>
              <option value="implementos">Implementos</option>
              <option value="maquinas">Máquinas</option>
              <option value="pecas">Peças</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filtrar anúncios por estado"
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1877f2]"
            >
              <option value="todos">Todos estados</option>
              {availableStates.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </select>
          </div>

          <div
            role="group"
            aria-label="Filtros rápidos de anúncios"
            className="md:col-span-3 flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#060f24] rounded-xl border border-slate-200 dark:border-blue-500/25 overflow-x-auto"
          >
            {(
              [
                { id: 'disponiveis', label: 'Disponíveis' },
                { id: 'com_midia', label: 'Com mídia' },
                { id: 'abaixo_fipe', label: 'FIPE' },
                { id: 'todos', label: 'Todos' },
              ] as const
            ).map((opt) => {
              const active = quickFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setQuickFilter(opt.id)}
                  className={`flex-1 px-2.5 py-2 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1877f2] ${
                    active
                      ? 'bg-[#1877f2] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Empty State */}
      {trucks.length === 0 ? (
        <div className="py-12 px-6 text-center space-y-3 bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/20">
          <Truck className="w-10 h-10 mx-auto text-slate-400" aria-hidden="true" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Nenhum anúncio cadastrado no portal
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            Publique ou importe um anúncio real no banco de dados para iniciar campanhas publicitárias
            por aqui.
          </p>
          <button
            type="button"
            onClick={onOpenPublishListing}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Publicar Primeiro Anúncio</span>
          </button>
        </div>
      ) : filteredListings.length === 0 ? (
        <div className="py-10 px-6 text-center space-y-3 bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/20">
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            Nenhum anúncio corresponde aos filtros aplicados.
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Ajuste o termo de busca, categoria ou status para visualizar os anúncios disponíveis.
          </p>
          <button
            type="button"
            onClick={handleClearFilters}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
          >
            Limpar filtros
          </button>
        </div>
      ) : (
        /* Master-Detail Workspace: Cards Grid (Left) + Selected Listing Details & Media (Right) */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT: Existing Listings Cards */}
          <div className="xl:col-span-7 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Clique em um anúncio para ver mídia e ficha técnica</span>
              <span className="tabular-nums">{filteredListings.length} anúncio(s)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[760px] overflow-y-auto pr-1">
              {filteredListings.map((truck) => {
                const photos = getOrderedPhotos(truck);
                const coverUrl = photos[0]?.url;
                const coverBroken = !coverUrl || brokenImages[coverUrl];
                const hasVideo = Boolean(sanitizeMediaUrl(truck.video_url));
                const isFocused = selectedTruck?.id === truck.id;
                const inCampaign = activeCampaignTruckIds.includes(truck.id);
                const statusLabel = truck.vendido
                  ? 'Vendido'
                  : NEG_STATUS_LABELS[truck.status_negociacao] || 'Disponível';

                return (
                  <button
                    key={truck.id}
                    type="button"
                    data-testid={`ad-center-card-${truck.id}`}
                    aria-pressed={isFocused}
                    onClick={() => setFocusedTruckId(truck.id)}
                    className={`group text-left rounded-2xl border overflow-hidden transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1877f2] flex flex-col ${
                      isFocused
                        ? 'bg-blue-50/70 dark:bg-[#0f2249] border-[#1877f2] dark:border-[#38bdf8] ring-1 ring-[#1877f2] dark:ring-[#38bdf8]'
                        : 'bg-slate-50/70 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/20 hover:border-slate-300 dark:hover:border-blue-400/45'
                    }`}
                  >
                    {/* Card Media Frame (4:3) */}
                    <div className="relative aspect-[4/3] w-full bg-slate-200 dark:bg-slate-900 overflow-hidden">
                      {!coverBroken && coverUrl ? (
                        <img
                          src={coverUrl}
                          alt={truck.titulo}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() => markImageBroken(coverUrl)}
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-900 dark:to-[#0a1633] text-slate-500 dark:text-slate-400">
                          <Truck className="w-8 h-8" aria-hidden="true" />
                          <span className="text-[11px] font-semibold text-center line-clamp-1">
                            {truck.marca} {truck.modelo}
                          </span>
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/75 via-black/30 to-transparent pointer-events-none" />
                      <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-white">
                        <span className="tabular-nums">
                          {photos.length} {photos.length === 1 ? 'foto' : 'fotos'}
                          {hasVideo ? ' · Vídeo' : ''}
                        </span>
                        {isFocused && (
                          <span className="text-[#fde047] font-bold">Selecionado</span>
                        )}
                      </div>
                    </div>

                    {/* Card Content */}
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          <span>{CATEGORY_LABELS[truck.perfil] || truck.perfil}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {truck.cidade}/{truck.estado}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              truck.vendido
                                ? 'text-red-600 dark:text-red-400 font-semibold'
                                : 'text-emerald-700 dark:text-[#4ade80] font-semibold'
                            }
                          >
                            {statusLabel}
                          </span>
                        </div>

                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                          {truck.titulo}
                        </h3>
                      </div>

                      <div className="pt-2.5 border-t border-slate-200/80 dark:border-blue-900/50 space-y-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-base font-black text-emerald-700 dark:text-[#4ade80] tabular-nums">
                            {formatBRL(truck.preco)}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                            {truck.ano_fabricacao}/{truck.ano_modelo}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          <span>{formatMileage(truck.quilometragem)}</span>
                          {inCampaign && (
                            <span className="font-bold text-[#1877f2] dark:text-[#38bdf8]">
                              Na campanha ativa
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Selected Ad Inspection, Media Gallery & Campaign Starter */}
          {selectedTruck && (
            <aside
              aria-label="Detalhes e mídia do anúncio selecionado"
              data-testid="ad-center-selected-panel"
              className="xl:col-span-5 xl:sticky xl:top-6 bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/25 overflow-hidden"
            >
              {/* Media Viewer Header + Stage */}
              <div className="p-4 sm:p-5 space-y-3 border-b border-slate-200 dark:border-blue-900/60">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Mídia do Anúncio
                  </div>
                  <div className="flex items-center gap-1 p-0.5 bg-slate-200/80 dark:bg-[#0b162f] rounded-lg">
                    <button
                      type="button"
                      onClick={() => setMediaTab('fotos')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                        mediaTab === 'fotos'
                          ? 'bg-white dark:bg-[#1877f2] text-slate-900 dark:text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="tabular-nums">Fotos ({selectedPhotos.length})</span>
                    </button>
                    {safeVideoUrl && (
                      <button
                        type="button"
                        onClick={() => setMediaTab('video')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                          mediaTab === 'video'
                            ? 'bg-white dark:bg-[#1877f2] text-slate-900 dark:text-white'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Film className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Vídeo</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Main Media Display (16:9) */}
                {mediaTab === 'video' && safeVideoUrl ? (
                  <div className="aspect-video w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-200 dark:border-blue-500/20 flex items-center justify-center">
                    {isDirectVideoFile(safeVideoUrl) ? (
                      <video
                        src={safeVideoUrl}
                        controls
                        playsInline
                        className="w-full h-full object-contain bg-black"
                      />
                    ) : (
                      <div className="p-6 text-center space-y-3">
                        <Play className="w-9 h-9 mx-auto text-[#38bdf8]" aria-hidden="true" />
                        <p className="text-xs text-slate-200 font-medium">
                          Vídeo externo vinculado ao anúncio original
                        </p>
                        <a
                          href={safeVideoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-bold transition-colors whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Abrir vídeo original</span>
                        </a>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-900 border border-slate-200 dark:border-blue-500/20">
                      {currentPhoto && !brokenImages[currentPhoto.url] ? (
                        <img
                          src={currentPhoto.url}
                          alt={`${selectedTruck.titulo} — foto ${clampedPhotoIndex + 1}`}
                          referrerPolicy="no-referrer"
                          onError={() => markImageBroken(currentPhoto.url)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-slate-500 dark:text-slate-400">
                          <Truck className="w-10 h-10" aria-hidden="true" />
                          <span className="text-xs font-semibold">
                            Nenhuma foto disponível neste anúncio
                          </span>
                        </div>
                      )}

                      {selectedPhotos.length > 1 && (
                        <>
                          <button
                            type="button"
                            aria-label="Foto anterior"
                            onClick={() =>
                              setActivePhotoIndex((prev) =>
                                prev === 0 ? selectedPhotos.length - 1 : prev - 1
                              )
                            }
                            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg bg-black/60 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Próxima foto"
                            onClick={() =>
                              setActivePhotoIndex((prev) =>
                                prev >= selectedPhotos.length - 1 ? 0 : prev + 1
                              )
                            }
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg bg-black/60 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                          <div className="absolute right-2.5 bottom-2.5 px-2 py-0.5 rounded-md bg-black/70 text-white text-[11px] font-semibold tabular-nums">
                            {clampedPhotoIndex + 1} / {selectedPhotos.length}
                          </div>
                        </>
                      )}
                    </div>

                    {/* Thumbnail Strip */}
                    {selectedPhotos.length > 1 && (
                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {selectedPhotos.map((photo, idx) => {
                          const isCurrent = idx === clampedPhotoIndex;
                          const thumbBroken = brokenImages[photo.url];
                          return (
                            <button
                              key={photo.id}
                              type="button"
                              aria-label={`Selecionar foto ${idx + 1}`}
                              onClick={() => setActivePhotoIndex(idx)}
                              className={`relative w-16 h-12 rounded-lg overflow-hidden shrink-0 border-2 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1877f2] ${
                                isCurrent
                                  ? 'border-[#1877f2] dark:border-[#38bdf8]'
                                  : 'border-transparent opacity-75 hover:opacity-100'
                              }`}
                            >
                              {!thumbBroken ? (
                                <img
                                  src={photo.url}
                                  alt={`Miniatura ${idx + 1} de ${selectedTruck.titulo}`}
                                  referrerPolicy="no-referrer"
                                  onError={() => markImageBroken(photo.url)}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full bg-slate-300 dark:bg-slate-800 flex items-center justify-center">
                                  <ImageIcon className="w-4 h-4 text-slate-500" />
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Listing Details & Specs */}
              <div className="p-4 sm:p-5 space-y-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-mono">ID {selectedTruck.id}</span>
                    <span aria-hidden="true">·</span>
                    <span>{CATEGORY_LABELS[selectedTruck.perfil] || selectedTruck.perfil}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {PUB_STATUS_LABELS[selectedTruck.status_publicacao] ||
                        selectedTruck.status_publicacao}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        selectedTruck.vendido
                          ? 'text-red-600 dark:text-red-400 font-semibold'
                          : 'text-emerald-700 dark:text-[#4ade80] font-semibold'
                      }
                    >
                      {selectedTruck.vendido
                        ? 'Vendido'
                        : NEG_STATUS_LABELS[selectedTruck.status_negociacao] || 'Disponível'}
                    </span>
                  </div>

                  <h3 className="text-lg font-black text-slate-900 dark:text-white leading-snug">
                    {selectedTruck.titulo}
                  </h3>

                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 pt-0.5">
                    <span className="text-2xl font-black text-emerald-700 dark:text-[#4ade80] tabular-nums">
                      {formatBRL(selectedTruck.preco)}
                    </span>
                    {fipeDiffInfo && selectedTruck.preco_fipe && (
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                        FIPE {formatBRL(selectedTruck.preco_fipe)}
                        {fipeDiffInfo.isBelow
                          ? ` (${fipeDiffInfo.pct}% abaixo da tabela)`
                          : ''}
                      </span>
                    )}
                  </div>

                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {selectedTruck.views.toLocaleString('pt-BR')} visualizações ·{' '}
                    {selectedTruck.cliques_whatsapp.toLocaleString('pt-BR')} cliques no WhatsApp
                    {selectedTruck.destaque ? ' · Destaque ativo' : ''}
                    {selectedTruck.verificado ? ' · Anúncio verificado' : ''}
                  </div>
                </div>

                {/* Real Specs Key-Value List */}
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 pt-3 border-t border-slate-200 dark:border-blue-900/60 text-xs">
                  {specEntries.map((entry) => (
                    <div key={entry.label} className="min-w-0">
                      <dt className="text-[11px] text-slate-500 dark:text-slate-400">
                        {entry.label}
                      </dt>
                      <dd
                        className={`font-bold text-slate-900 dark:text-white truncate ${
                          entry.tabular ? 'tabular-nums' : ''
                        }`}
                      >
                        {entry.value}
                      </dd>
                    </div>
                  ))}
                </dl>

                {/* Real Description */}
                {selectedTruck.descricao && selectedTruck.descricao.trim() && (
                  <div className="pt-3 border-t border-slate-200 dark:border-blue-900/60 space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      Descrição original do anúncio
                    </div>
                    <p
                      className={`text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line ${
                        !descriptionExpanded && selectedTruck.descricao.length > 220
                          ? 'line-clamp-3'
                          : ''
                      }`}
                    >
                      {selectedTruck.descricao}
                    </p>
                    {selectedTruck.descricao.length > 220 && (
                      <button
                        type="button"
                        onClick={() => setDescriptionExpanded((prev) => !prev)}
                        className="text-xs font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        {descriptionExpanded ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            <span>Recolher descrição</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            <span>Ler descrição completa</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                )}

                {/* Original Link Bar */}
                <div className="pt-3 border-t border-slate-200 dark:border-blue-900/60 space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    Link original do anúncio
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0 bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-lg px-2.5 py-2 text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      <span className="truncate">{originalListingUrl}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyOriginalLink}
                      className="px-3 py-2 rounded-lg bg-white dark:bg-[#0b162f] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/30 text-xs font-bold text-slate-700 dark:text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      {copiedLink ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-[#4ade80]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedLink ? 'Copiado' : 'Copiar'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenListing(selectedTruck.id)}
                      aria-label="Abrir página original do anúncio"
                      title="Abrir anúncio no portal"
                      className="p-2 rounded-lg bg-white dark:bg-[#0b162f] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/30 text-slate-700 dark:text-white shrink-0 cursor-pointer"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Primary & Quick Campaign Actions */}
                <div className="pt-4 border-t border-slate-200 dark:border-blue-900/60 space-y-2.5">
                  <button
                    type="button"
                    data-testid="ad-center-start-campaign-btn"
                    onClick={() => onStartCampaign(selectedTruck, 'broadcast')}
                    className="w-full px-4 py-3 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Megaphone className="w-4 h-4 shrink-0" />
                    <span>
                      {isSelectedInActiveCampaign
                        ? 'Continuar Campanha com este Anúncio'
                        : 'Iniciar Campanha com este Anúncio'}
                    </span>
                  </button>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      data-testid="ad-center-paid-ads-btn"
                      onClick={() => onStartCampaign(selectedTruck, 'paid_ads')}
                      className="px-3 py-2.5 rounded-xl bg-white dark:bg-[#0b162f] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/30 text-slate-800 dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
                      <span>Campanha IA</span>
                    </button>

                    <button
                      type="button"
                      data-testid="ad-center-art-studio-btn"
                      onClick={() => onOpenArtStudio(selectedTruck, currentPhoto?.url)}
                      className="px-3 py-2.5 rounded-xl bg-white dark:bg-[#0b162f] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/30 text-slate-800 dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-[#4ade80] shrink-0" />
                      <span>Criar Arte</span>
                    </button>

                    <button
                      type="button"
                      data-testid="ad-center-video-studio-btn"
                      onClick={() => onOpenVideoStudio(selectedTruck, currentPhoto?.url)}
                      className="px-3 py-2.5 rounded-xl bg-white dark:bg-[#0b162f] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/30 text-slate-800 dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Film className="w-3.5 h-3.5 text-amber-600 dark:text-[#facc15] shrink-0" />
                      <span>Criar Vídeo</span>
                    </button>
                  </div>
                </div>
              </div>
            </aside>
          )}
        </div>
      )}
    </section>
  );
};
