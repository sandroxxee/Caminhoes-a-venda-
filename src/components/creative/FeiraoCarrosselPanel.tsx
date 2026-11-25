import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  ExternalLink,
  Film,
  Grid2x2,
  Layers,
  Pause,
  Play,
  RefreshCw,
  Search,
  SkipBack,
  SkipForward,
  Smartphone,
  Sparkles,
  Square,
  LayoutGrid,
  Upload,
  X,
} from 'lucide-react';
import type { TruckItem } from '../../types';
import { formatBRL } from '../../utils/massBroadcast';
import {
  FEIRAO_FORMATS,
  FEIRAO_TITLE_PRESETS,
  buildFeiraoCatalogCaption,
  buildFeiraoFilename,
  drawFeiraoGridPoster,
  exportFeiraoGridPngBlob,
  getFeiraoFormatSpec,
  preloadFeiraoGridAssets,
  type FeiraoFormatId,
  type FeiraoGridConfig,
  type FeiraoGridRenderAssets,
} from '../../creative/feiraoGridRenderer';
import {
  FEIRAO_SMART_PRESETS,
  MAX_FEIRAO_VIDEO_TRUCKS,
  computeFeiraoVideoFrameState,
  computeFeiraoVideoTotalDuration,
  selectTrucksBySmartPreset,
  type FeiraoSmartPresetId,
  type FeiraoVideoQualityId,
  type FeiraoVideoTimelineOptions,
  type FeiraoVideoTransitionId,
} from '../../creative/feiraoIntelligence';
import {
  drawFeiraoAnimatedVideoFrame,
  exportFeiraoAnimatedVideo,
} from '../../creative/feiraoVideoRenderer';
import {
  PHOTO_ENHANCEMENT_PRESETS,
  type AttentionBadgeId,
  type PhotoEnhancementPreset,
  type TruckVisibilityMode,
} from '../../creative/truckVisibilityEnhance';
import {
  buildCreativeFilename,
  buildDefaultCreativeConfig,
  exportCreativePngBlob,
  preloadCreativeAssets,
  reorderPhotoList,
  type CreativeFormatId,
  type CreativeThemeId,
} from '../../utils/socialCreativeStudio';

export interface FeiraoCarrosselPanelProps {
  trucks: TruckItem[];
  brandName: string;
  whatsapp: string;
  catalogUrl: string;
  activeTheme: CreativeThemeId;
  activeFormat: CreativeFormatId;
  accentColor: string;
  brandLogoDataUrl?: string;
  onChangeBrandLogo?: (dataUrl?: string) => void;
  visibilityMode: TruckVisibilityMode;
  photoEnhancement: PhotoEnhancementPreset;
  attentionBadge: AttentionBadgeId;
  showToast: (msg: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
}

type FeiraoStageMode = 'grid' | 'video';

function triggerDownloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

const FORMAT_ICONS: Record<FeiraoFormatId, React.ComponentType<{ className?: string }>> = {
  'status-9-16': Smartphone,
  'feed-4-5': LayoutGrid,
  'grupo-1-1': Square,
};

export const FeiraoCarrosselPanel: React.FC<FeiraoCarrosselPanelProps> = ({
  trucks,
  brandName,
  whatsapp,
  catalogUrl,
  activeTheme,
  activeFormat,
  accentColor,
  brandLogoDataUrl,
  onChangeBrandLogo,
  visibilityMode,
  photoEnhancement: initialEnhancement,
  attentionBadge,
  showToast,
}) => {
  const availableTrucks = useMemo(() => trucks.filter((t) => !t.vendido), [trucks]);

  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    selectTrucksBySmartPreset(availableTrucks, 'top-4', 4).map((t) => t.id)
  );
  const [stageMode, setStageMode] = useState<FeiraoStageMode>('grid');
  const [format, setFormat] = useState<FeiraoFormatId>('status-9-16');
  const [campaignTitle, setCampaignTitle] = useState<string>(FEIRAO_TITLE_PRESETS[0]);
  const [photoEnhancement, setPhotoEnhancement] = useState<PhotoEnhancementPreset>(
    initialEnhancement || 'showroom'
  );
  const [showPrice, setShowPrice] = useState(true);
  const [showQrCode, setShowQrCode] = useState(true);
  const [localLogoDataUrl, setLocalLogoDataUrl] = useState<string | undefined>(brandLogoDataUrl);

  // Animated Feirão Video controls
  const [secondsPerTruck, setSecondsPerTruck] = useState<number>(3.5);
  const [transitionType, setTransitionType] = useState<FeiraoVideoTransitionId>('fade');
  const [videoQuality, setVideoQuality] = useState<FeiraoVideoQualityId>('fullhd');
  const [includeIntroCover, setIncludeIntroCover] = useState<boolean>(true);
  const [includeOutroCta, setIncludeOutroCta] = useState<boolean>(true);
  const [showReflections, setShowReflections] = useState<boolean>(true);
  const [isPlayingVideo, setIsPlayingVideo] = useState<boolean>(false);
  const [videoProgress, setVideoProgress] = useState<number>(0);
  const [isExportingVideo, setIsExportingVideo] = useState<boolean>(false);
  const [videoExportPct, setVideoExportPct] = useState<number>(0);

  const [assets, setAssets] = useState<FeiraoGridRenderAssets>({
    photosByTruckId: {},
    brandLogoImg: null,
    customLogoImg: null,
    qrImage: null,
  });
  const [isLoadingAssets, setIsLoadingAssets] = useState(false);
  const [isExportingCarousel, setIsExportingCarousel] = useState(false);
  const [carouselProgress, setCarouselProgress] = useState<{ current: number; total: number } | null>(
    null
  );
  const [copiedKey, setCopiedKey] = useState<'image' | 'caption' | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Keep synced with external logo changes
  useEffect(() => {
    setLocalLogoDataUrl(brandLogoDataUrl);
  }, [brandLogoDataUrl]);

  // Keep selectedIds valid if catalog changes
  useEffect(() => {
    const validSet = new Set(availableTrucks.map((t) => t.id));
    setSelectedIds((prev) => {
      const kept = prev.filter((id) => validSet.has(id));
      if (kept.length > 0) return kept;
      return selectTrucksBySmartPreset(availableTrucks, 'top-4', 4).map((t) => t.id);
    });
  }, [availableTrucks]);

  const selectedTrucks = useMemo(() => {
    const map = new Map(availableTrucks.map((t) => [t.id, t]));
    return selectedIds
      .map((id) => map.get(id))
      .filter((t): t is TruckItem => Boolean(t));
  }, [availableTrucks, selectedIds]);

  const gridTrucks = useMemo(() => selectedTrucks.slice(0, 4), [selectedTrucks]);

  const filteredTrucks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return availableTrucks;
    return availableTrucks.filter((t) =>
      `${t.titulo} ${t.marca} ${t.modelo} ${t.cidade} ${t.estado} ${t.carroceria || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [availableTrucks, search]);

  const timelineOptions: FeiraoVideoTimelineOptions = useMemo(
    () => ({
      secondsPerTruck,
      includeIntroCover,
      includeOutroCta,
      transitionType,
      showReflections,
    }),
    [secondsPerTruck, includeIntroCover, includeOutroCta, transitionType, showReflections]
  );

  const totalVideoDurationSec = useMemo(
    () => computeFeiraoVideoTotalDuration(Math.max(1, selectedTrucks.length), timelineOptions),
    [selectedTrucks.length, timelineOptions]
  );

  const videoFrameState = useMemo(
    () =>
      computeFeiraoVideoFrameState(
        videoProgress,
        Math.max(1, selectedTrucks.length),
        timelineOptions
      ),
    [videoProgress, selectedTrucks.length, timelineOptions]
  );

  const gridConfig: FeiraoGridConfig = useMemo(
    () => ({
      format,
      campaignTitle,
      campaignSubtitle: `${gridTrucks.length} OFERTA${gridTrucks.length === 1 ? '' : 'S'} EM DESTAQUE`,
      brandName: brandName || 'Caminhões à Venda',
      whatsapp,
      catalogUrl,
      accentColor,
      photoEnhancement,
      showPrice,
      showQrCode,
      brandLogoDataUrl: localLogoDataUrl,
    }),
    [
      format,
      campaignTitle,
      gridTrucks.length,
      brandName,
      whatsapp,
      catalogUrl,
      accentColor,
      photoEnhancement,
      showPrice,
      showQrCode,
      localLogoDataUrl,
    ]
  );

  const captionText = useMemo(
    () =>
      buildFeiraoCatalogCaption(selectedTrucks, {
        campaignTitle,
        brandName,
        whatsapp,
        catalogUrl,
      }),
    [selectedTrucks, campaignTitle, brandName, whatsapp, catalogUrl]
  );

  // Preload photos for ALL selected trucks (up to 12), logo & QR
  const selectedTruckKey = selectedTrucks.map((t) => t.id).join('|');
  useEffect(() => {
    let cancelled = false;
    setIsLoadingAssets(true);
    void preloadFeiraoGridAssets(selectedTrucks, {
      catalogUrl,
      showQrCode,
      brandLogoDataUrl: localLogoDataUrl,
    }).then((loaded) => {
      if (cancelled) return;
      setAssets(loaded);
      setIsLoadingAssets(false);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedTruckKey, catalogUrl, showQrCode, localLogoDataUrl]);

  // Render Canvas (either Grade 2x2 or Animated Video frame)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const spec = getFeiraoFormatSpec(gridConfig.format);
    if (canvas.width !== spec.width || canvas.height !== spec.height) {
      canvas.width = spec.width;
      canvas.height = spec.height;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (stageMode === 'video') {
      drawFeiraoAnimatedVideoFrame(
        ctx,
        spec.width,
        spec.height,
        gridConfig,
        selectedTrucks,
        assets,
        videoProgress,
        timelineOptions
      );
    } else {
      drawFeiraoGridPoster(ctx, gridConfig, gridTrucks, assets);
    }
  }, [stageMode, gridConfig, gridTrucks, selectedTrucks, assets, videoProgress, timelineOptions]);

  // Smooth live video playback loop
  useEffect(() => {
    if (!isPlayingVideo || stageMode !== 'video' || selectedTrucks.length === 0) return;
    let rafId = 0;
    const durationMs = Math.max(2000, totalVideoDurationSec * 1000);
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = now - lastTime;
      lastTime = now;
      setVideoProgress((prev) => {
        const next = prev + dt / durationMs;
        return next >= 1 ? 0 : next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlayingVideo, stageMode, totalVideoDurationSec, selectedTrucks.length]);

  const handleToggleTruck = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev;
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= MAX_FEIRAO_VIDEO_TRUCKS) {
        showToast(
          `Limite de ${MAX_FEIRAO_VIDEO_TRUCKS} caminhões marcados simultaneamente no Feirão.`,
          'warning'
        );
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleMoveSelected = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= selectedIds.length) return;
    setSelectedIds((prev) => reorderPhotoList(prev, index, target));
  };

  const handleApplySmartPreset = (presetId: FeiraoSmartPresetId) => {
    const source = presetId === 'todos-filtrados' ? filteredTrucks : availableTrucks;
    const limit = presetId === 'todos-filtrados' ? MAX_FEIRAO_VIDEO_TRUCKS : 4;
    const picked = selectTrucksBySmartPreset(source, presetId, limit);
    if (picked.length === 0) return;

    setSelectedIds(picked.map((t) => t.id));
    if (presetId === 'abaixo-fipe') setCampaignTitle('OPORTUNIDADES DE HOJE');
    else if (presetId === 'mais-baratos') setCampaignTitle('FEIRÃO DO DIA');
    else if (presetId === 'mais-novos') setCampaignTitle('ESTOCÃO DE PESADOS');
    else if (presetId === 'mix-categorias') setCampaignTitle('OFERTAS DA SEMANA');

    showToast(
      `${picked.length} caminhão${picked.length === 1 ? '' : 'ões'} selecionado${picked.length === 1 ? '' : 's'} automaticamente!`,
      'info'
    );
  };

  const handleUploadCustomLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Envie uma imagem PNG, JPG ou WebP para a logo.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLocalLogoDataUrl(reader.result);
        onChangeBrandLogo?.(reader.result);
        showToast('Logo da revenda carregada na grade, carrossel e vídeo!', 'success');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleResetLogo = () => {
    setLocalLogoDataUrl(undefined);
    onChangeBrandLogo?.(undefined);
    showToast('Logo oficial 3D restaurada.', 'info');
  };

  const handleStepVideoSegment = (delta: -1 | 1) => {
    setIsPlayingVideo(false);
    const totalSegs = Math.max(1, videoFrameState.segmentCount);
    const nextSeg = (videoFrameState.segmentIndex + delta + totalSegs) % totalSegs;
    setVideoProgress(totalSegs <= 1 ? 0 : (nextSeg + 0.12) / totalSegs);
  };

  const handleDownloadGridPng = async () => {
    if (gridTrucks.length === 0) return;
    try {
      const { blob, width, height } = await exportFeiraoGridPngBlob(gridConfig, gridTrucks, assets);
      const filename = buildFeiraoFilename(gridConfig.format, gridTrucks.length);
      triggerDownloadBlob(blob, filename);
      showToast(`Grade Feirão ${width}×${height} baixada (${filename})!`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao exportar grade do Feirão.', 'error');
    }
  };

  const handleCopyGridPng = async () => {
    if (gridTrucks.length === 0) return;
    try {
      const { blob } = await exportFeiraoGridPngBlob(gridConfig, gridTrucks, assets);
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof ClipboardItem !== 'undefined'
      ) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopiedKey('image');
        showToast('Arte Feirão copiada — cole direto nos grupos de WhatsApp!', 'success');
        window.setTimeout(() => setCopiedKey((prev) => (prev === 'image' ? null : prev)), 2200);
        return;
      }
      showToast('Seu navegador não permite copiar imagem direto. Use "Baixar Grade PNG".', 'warning');
    } catch {
      showToast('Não foi possível copiar a imagem. Use "Baixar Grade PNG".', 'warning');
    }
  };

  const handleExportAnimatedFeiraoVideo = async () => {
    if (selectedTrucks.length === 0 || isExportingVideo) return;
    setIsPlayingVideo(false);
    setIsExportingVideo(true);
    setVideoExportPct(0);
    try {
      const result = await exportFeiraoAnimatedVideo(
        gridConfig,
        selectedTrucks,
        assets,
        timelineOptions,
        videoQuality,
        (pct) => setVideoExportPct(pct)
      );
      const filename = `video-feirao-${selectedTrucks.length}-caminhoes-${gridConfig.format}.${result.extension}`;
      triggerDownloadBlob(result.blob, filename);
      showToast(
        `Vídeo Feirão ${result.width}×${result.height} (${result.durationSec}s · ${selectedTrucks.length} caminhões) baixado!`,
        'success'
      );
    } catch (err: any) {
      showToast(err?.message || 'Não foi possível exportar o vídeo do Feirão neste navegador.', 'error');
    } finally {
      setIsExportingVideo(false);
      setVideoExportPct(0);
    }
  };

  const handleExportCarouselSequence = async () => {
    if (selectedTrucks.length === 0 || isExportingCarousel) return;
    setIsExportingCarousel(true);
    setCarouselProgress({ current: 0, total: selectedTrucks.length });
    const baseUrl = catalogUrl.replace(/\/caminhoes.*$/, '');

    try {
      for (let i = 0; i < selectedTrucks.length; i++) {
        const truck = selectedTrucks[i];
        setCarouselProgress({ current: i + 1, total: selectedTrucks.length });

        const perTruckConfig = {
          ...buildDefaultCreativeConfig(truck, {
            brandName,
            fallbackPhone: whatsapp,
            baseUrl,
          }),
          format: activeFormat,
          theme: activeTheme,
          accentColor,
          showPrice,
          showQrCode,
          showSafeZone: false,
          brandLogoDataUrl: localLogoDataUrl,
          visibilityMode,
          photoEnhancement,
          attentionBadge,
        };

        const perTruckAssets = await preloadCreativeAssets(perTruckConfig);
        const { blob } = await exportCreativePngBlob(perTruckConfig, perTruckAssets);
        const seqPrefix = String(i + 1).padStart(2, '0');
        const baseName = buildCreativeFilename(truck, activeFormat, 'png');
        triggerDownloadBlob(blob, `${seqPrefix}-${baseName}`);
        await new Promise((resolve) => window.setTimeout(resolve, 260));
      }

      showToast(
        `Carrossel completo com ${selectedTrucks.length} artes individuais baixado em sequência!`,
        'success'
      );
    } catch (err: any) {
      showToast(err?.message || 'Erro ao gerar sequência de artes do carrossel.', 'error');
    } finally {
      setIsExportingCarousel(false);
      setCarouselProgress(null);
    }
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(captionText);
      setCopiedKey('caption');
      showToast('Legenda do Feirão copiada — pronta para colar no WhatsApp ou Instagram!', 'success');
      window.setTimeout(() => setCopiedKey((prev) => (prev === 'caption' ? null : prev)), 2200);
    } catch {
      showToast('Selecione e copie o texto manualmente.', 'warning');
    }
  };

  const activeSpec = getFeiraoFormatSpec(format);
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(captionText)}`;

  return (
    <div
      data-testid="feirao-carrossel-panel"
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
    >
      {/* LEFT SIDEBAR: Smart Stock Selection, Order, Custom Logo & Visual Settings */}
      <aside className="lg:col-span-5 bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl overflow-hidden divide-y divide-slate-200 dark:divide-blue-500/20">
        {/* 1. Smart Selection & Truck List */}
        <div className="p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <Grid2x2 className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />
              1. Marque os Caminhões ({selectedTrucks.length}/{MAX_FEIRAO_VIDEO_TRUCKS})
            </h2>
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
              Grade: 4 · Vídeo/Lote: todos
            </span>
          </div>

          {/* Smart Stock Presets */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Seleção Inteligente do Estoque
            </span>
            <div className="flex flex-wrap gap-1.5">
              {FEIRAO_SMART_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`feirao-preset-${preset.id}`}
                  title={preset.description}
                  onClick={() => handleApplySmartPreset(preset.id)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#050c1d] hover:bg-blue-50 dark:hover:bg-blue-500/20 border border-slate-200 dark:border-blue-500/20 text-[10px] font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Ordered Selected Strip */}
          {selectedTrucks.length > 0 && (
            <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
              {selectedTrucks.map((truck, idx) => {
                const thumb = truck.imagens?.[0]?.image_url || '';
                const inGrid = idx < 4;
                return (
                  <div
                    key={truck.id}
                    className={`flex items-center justify-between gap-2 p-2 rounded-xl border ${
                      inGrid
                        ? 'border-amber-300 dark:border-amber-400/40 bg-amber-50/40 dark:bg-amber-400/10'
                        : 'border-slate-200 dark:border-blue-500/20 bg-slate-50 dark:bg-[#050c1d]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-lg text-[11px] font-black flex items-center justify-center shrink-0 ${
                          inGrid ? 'bg-amber-400 text-slate-950' : 'bg-[#1877f2] text-white'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      {thumb && (
                        <img
                          src={thumb}
                          alt={truck.titulo}
                          referrerPolicy="no-referrer"
                          className="w-10 h-8 rounded-md object-cover shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {truck.titulo}
                        </div>
                        <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate">
                          {truck.preco > 0 ? formatBRL(truck.preco) : 'Sob consulta'} ·{' '}
                          {inGrid ? 'Grade + Vídeo + Lote' : 'Vídeo + Lote'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMoveSelected(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Mover para cima"
                        className="p-1 rounded hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveSelected(idx, 1)}
                        disabled={idx === selectedTrucks.length - 1}
                        aria-label="Mover para baixo"
                        className="p-1 rounded hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleTruck(truck.id)}
                        disabled={selectedTrucks.length <= 1}
                        aria-label="Remover veículo"
                        className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-500/20 disabled:opacity-30 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5 text-red-500" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Catalog Search & Selection List */}
          <div className="space-y-2 pt-1">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por modelo, marca, cidade ou implemento..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
              {filteredTrucks.map((truck) => {
                const pos = selectedIds.indexOf(truck.id);
                const selected = pos !== -1;
                const thumb = truck.imagens?.[0]?.image_url || '';
                return (
                  <button
                    key={truck.id}
                    type="button"
                    onClick={() => handleToggleTruck(truck.id)}
                    className={`w-full text-left p-2 rounded-xl border flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#1877f2] bg-blue-50/70 dark:bg-blue-500/15'
                        : 'border-slate-200 dark:border-blue-500/20 hover:border-slate-300 dark:hover:border-blue-400/40'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {thumb && (
                        <img
                          src={thumb}
                          alt={truck.titulo}
                          referrerPolicy="no-referrer"
                          className="w-11 h-9 rounded-lg object-cover shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {truck.titulo}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          Ano {truck.ano_modelo || truck.ano_fabricacao} ·{' '}
                          {truck.preco > 0 ? formatBRL(truck.preco) : 'Sob consulta'} ·{' '}
                          {truck.cidade}/{truck.estado}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`w-6 h-6 rounded-lg text-[11px] font-black flex items-center justify-center shrink-0 ${
                        selected
                          ? 'bg-[#1877f2] text-white'
                          : 'bg-slate-100 dark:bg-[#050c1d] text-slate-400'
                      }`}
                    >
                      {selected ? pos + 1 : '+'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 2. Logo Upload, Campaign Title & Visual Controls */}
        <div className="p-5 space-y-4">
          {/* Custom Logo Uploader */}
          <div className="rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={localLogoDataUrl || '/assets/brand-logo-3d-sticker-sm.webp'}
                alt="Logo ativa no Feirão"
                referrerPolicy="no-referrer"
                className="w-9 h-9 object-contain rounded-lg bg-slate-900/5 dark:bg-white/5 p-1 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                  {localLogoDataUrl ? 'Logo da Revenda Ativa' : 'Logo Oficial 3D Ativa'}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  Aplica na Grade, Carrossel e Vídeo
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <label
                data-testid="feirao-upload-logo-label"
                className="px-2.5 py-1.5 rounded-lg bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Carregar Logo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadCustomLogo}
                  className="hidden"
                />
              </label>
              {localLogoDataUrl && (
                <button
                  type="button"
                  onClick={handleResetLogo}
                  title="Voltar para logo oficial 3D"
                  className="p-1.5 rounded-lg border border-slate-300 dark:border-blue-500/30 text-slate-600 dark:text-slate-300 hover:text-red-500 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="feirao-campaign-title"
              className="text-xs font-extrabold text-slate-900 dark:text-white block"
            >
              2. Título do Feirão
            </label>
            <input
              id="feirao-campaign-title"
              type="text"
              value={campaignTitle}
              onChange={(e) => setCampaignTitle(e.target.value)}
              maxLength={32}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 text-xs font-extrabold text-slate-900 dark:text-white"
            />
            <div className="flex flex-wrap gap-1.5">
              {FEIRAO_TITLE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCampaignTitle(preset)}
                  className={`px-2.5 py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer ${
                    campaignTitle.toUpperCase() === preset
                      ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 border-slate-900 dark:border-amber-400'
                      : 'bg-slate-50 dark:bg-[#050c1d] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-blue-500/20'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              Realce &amp; Nitidez das Fotos
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {PHOTO_ENHANCEMENT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setPhotoEnhancement(preset.id)}
                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                    photoEnhancement === preset.id
                      ? 'bg-amber-400 text-slate-950 border-amber-400'
                      : 'bg-slate-50 dark:bg-[#050c1d] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-blue-500/20'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setShowPrice((v) => !v)}
              className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                showPrice
                  ? 'bg-slate-900 dark:bg-[#1877f2] text-white border-slate-900 dark:border-[#1877f2]'
                  : 'bg-slate-50 dark:bg-[#050c1d] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-blue-500/20'
              }`}
            >
              {showPrice ? '✓ Mostrar Preços' : 'Preços Ocultos'}
            </button>
            <button
              type="button"
              onClick={() => setShowQrCode((v) => !v)}
              className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                showQrCode
                  ? 'bg-slate-900 dark:bg-[#1877f2] text-white border-slate-900 dark:border-[#1877f2]'
                  : 'bg-slate-50 dark:bg-[#050c1d] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-blue-500/20'
              }`}
            >
              {showQrCode ? '✓ QR Code Estoque' : 'QR Code Oculto'}
            </button>
          </div>
        </div>
      </aside>

      {/* RIGHT STAGE: Live Grade 2x2 OR Multi-Truck Animated Video + Batch Carousel + Caption */}
      <section className="lg:col-span-7 space-y-5">
        <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-5 space-y-4">
          {/* Top Row: Stage Mode (Grade PNG vs Vídeo Animado) + Format Selector */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-xl border border-slate-200 dark:border-blue-500/20">
              <button
                type="button"
                data-testid="feirao-stage-grid"
                onClick={() => {
                  setIsPlayingVideo(false);
                  setStageMode('grid');
                }}
                className={`px-3 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  stageMode === 'grid'
                    ? 'bg-slate-900 dark:bg-[#1877f2] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Grid2x2 className="w-3.5 h-3.5" />
                <span>Grade 4 Ofertas (PNG)</span>
              </button>
              <button
                type="button"
                data-testid="feirao-stage-video"
                onClick={() => {
                  setStageMode('video');
                  setVideoProgress(0);
                  setIsPlayingVideo(true);
                }}
                className={`px-3 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  stageMode === 'video'
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                <span>Vídeo Animado ({selectedTrucks.length} Caminhões)</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-xl border border-slate-200 dark:border-blue-500/20">
              {FEIRAO_FORMATS.map((fmt) => {
                const Icon = FORMAT_ICONS[fmt.id];
                const active = format === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    data-testid={`feirao-format-${fmt.id}`}
                    onClick={() => setFormat(fmt.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 dark:bg-[#1877f2] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{fmt.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Animated Video Controls Bar (when Vídeo Animado mode is active) */}
          {stageMode === 'video' && (
            <div
              data-testid="feirao-video-controls"
              className="rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 p-3.5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsPlayingVideo((v) => !v)}
                    className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {isPlayingVideo ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{isPlayingVideo ? 'Pausar' : 'Reproduzir'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepVideoSegment(-1)}
                    aria-label="Cena anterior"
                    className="p-1.5 rounded-lg bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepVideoSegment(1)}
                    aria-label="Próxima cena"
                    className="p-1.5 rounded-lg bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 tabular-nums">
                  {videoFrameState.counterLabel} · {totalVideoDurationSec.toFixed(1)}s total ({activeSpec.width}×{activeSpec.height})
                </div>
              </div>

              <input
                type="range"
                min={0}
                max={1}
                step={0.004}
                value={videoProgress}
                onChange={(e) => {
                  setIsPlayingVideo(false);
                  setVideoProgress(Number(e.target.value));
                }}
                aria-label="Linha do tempo do vídeo do Feirão"
                className="w-full accent-violet-600 cursor-pointer"
              />

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <label className="space-y-1">
                  <span className="font-bold text-slate-500 dark:text-slate-400 block">Tempo/Caminhão</span>
                  <select
                    value={secondsPerTruck}
                    onChange={(e) => setSecondsPerTruck(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 font-bold text-slate-900 dark:text-white"
                  >
                    <option value={2.5}>Rápido (2,5s)</option>
                    <option value={3.5}>Ideal (3,5s)</option>
                    <option value={4.5}>Detalhado (4,5s)</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-500 dark:text-slate-400 block">Transição</span>
                  <select
                    value={transitionType}
                    onChange={(e) => setTransitionType(e.target.value as FeiraoVideoTransitionId)}
                    className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 font-bold text-slate-900 dark:text-white"
                  >
                    <option value="fade">Suave Cinema</option>
                    <option value="slide-left">Deslizar Parallax</option>
                    <option value="zoom-cut">Zoom Showroom</option>
                    <option value="wipe">Cortina Ouro</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-500 dark:text-slate-400 block">Qualidade</span>
                  <select
                    value={videoQuality}
                    onChange={(e) => setVideoQuality(e.target.value as FeiraoVideoQualityId)}
                    className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 font-bold text-slate-900 dark:text-white"
                  >
                    <option value="fullhd">Full HD 1080p</option>
                    <option value="hd">HD 720p (leve)</option>
                  </select>
                </label>

                <div className="space-y-1">
                  <span className="font-bold text-slate-500 dark:text-slate-400 block">Cenas &amp; Luz</span>
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() => setIncludeIntroCover((v) => !v)}
                      className={`py-1.5 rounded-lg border font-bold cursor-pointer ${
                        includeIntroCover
                          ? 'bg-slate-900 dark:bg-[#1877f2] text-white border-slate-900 dark:border-[#1877f2]'
                          : 'bg-white dark:bg-[#0b162f] text-slate-500 border-slate-200 dark:border-blue-500/20'
                      }`}
                    >
                      Capa
                    </button>
                    <button
                      type="button"
                      onClick={() => setIncludeOutroCta((v) => !v)}
                      className={`py-1.5 rounded-lg border font-bold cursor-pointer ${
                        includeOutroCta
                          ? 'bg-slate-900 dark:bg-[#1877f2] text-white border-slate-900 dark:border-[#1877f2]'
                          : 'bg-white dark:bg-[#0b162f] text-slate-500 border-slate-200 dark:border-blue-500/20'
                      }`}
                    >
                      Final
                    </button>
                    <button
                      type="button"
                      data-testid="feirao-toggle-reflections"
                      onClick={() => setShowReflections((v) => !v)}
                      title="Reflexos de estúdio, brilho no cromo e feixes suaves"
                      className={`py-1.5 rounded-lg border font-bold cursor-pointer ${
                        showReflections
                          ? 'bg-amber-400 text-slate-950 border-amber-400'
                          : 'bg-white dark:bg-[#0b162f] text-slate-500 border-slate-200 dark:border-blue-500/20'
                      }`}
                    >
                      Reflexos
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Live Canvas Preview Stage */}
          <div className="rounded-2xl bg-slate-100 dark:bg-[#040a1a] border border-slate-200 dark:border-blue-500/20 p-4 flex items-center justify-center relative min-h-[380px]">
            {isLoadingAssets && (
              <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-slate-900/85 text-white text-[11px] font-bold inline-flex items-center gap-1.5 z-10">
                <RefreshCw className="w-3 h-3 animate-spin" /> Carregando fotos...
              </div>
            )}
            <canvas
              ref={canvasRef}
              data-testid="feirao-grid-canvas"
              className="rounded-xl shadow-2xl max-w-full w-auto"
              style={{
                maxHeight: format === 'status-9-16' ? '640px' : '560px',
              }}
            />
          </div>

          {/* Primary Export Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
            <button
              type="button"
              data-testid="feirao-btn-download-grid"
              onClick={() => void handleDownloadGridPng()}
              disabled={gridTrucks.length === 0 || isLoadingAssets}
              className="px-3.5 py-3 rounded-xl bg-slate-900 dark:bg-[#1877f2] hover:bg-slate-800 dark:hover:bg-[#0f5fc8] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Grade PNG ({gridTrucks.length})</span>
            </button>

            <button
              type="button"
              data-testid="feirao-btn-export-video"
              onClick={() => void handleExportAnimatedFeiraoVideo()}
              disabled={selectedTrucks.length === 0 || isLoadingAssets || isExportingVideo}
              className="px-3.5 py-3 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {isExportingVideo ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                  <span>Gravando {videoExportPct}%</span>
                </>
              ) : (
                <>
                  <Film className="w-4 h-4 shrink-0" />
                  <span>Vídeo ({selectedTrucks.length} Cam.)</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="feirao-btn-download-carousel"
              onClick={() => void handleExportCarouselSequence()}
              disabled={selectedTrucks.length === 0 || isExportingCarousel}
              className="px-3.5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {isExportingCarousel && carouselProgress ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                  <span>
                    Arte {carouselProgress.current}/{carouselProgress.total}
                  </span>
                </>
              ) : (
                <>
                  <Layers className="w-4 h-4 shrink-0" />
                  <span>Carrossel ({selectedTrucks.length})</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="feirao-btn-copy-grid"
              onClick={() => void handleCopyGridPng()}
              disabled={gridTrucks.length === 0 || isLoadingAssets}
              className="px-3.5 py-3 rounded-xl bg-white dark:bg-[#050c1d] hover:bg-slate-50 dark:hover:bg-[#0d1c3d] border border-slate-300 dark:border-blue-500/30 disabled:opacity-50 text-slate-900 dark:text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copiedKey === 'image' ? (
                <>
                  <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>Copiada!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 shrink-0" />
                  <span>Copiar Grade</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Ready-to-Paste WhatsApp & Instagram Feirão Caption */}
        <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
              Legenda Pronta do Feirão ({selectedTrucks.length} ofertas para WhatsApp &amp; Instagram)
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="feirao-btn-copy-caption"
                onClick={() => void handleCopyCaption()}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-[#1877f2] text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'caption' ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Copiada!
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copiar Legenda
                  </>
                )}
              </button>
              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-[#4ade80] text-[11px] font-extrabold inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" /> WhatsApp
              </a>
            </div>
          </div>

          <textarea
            readOnly
            rows={7}
            value={captionText}
            className="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 text-xs text-slate-800 dark:text-slate-200 font-medium leading-relaxed resize-none"
          />
        </div>
      </section>
    </div>
  );
};
