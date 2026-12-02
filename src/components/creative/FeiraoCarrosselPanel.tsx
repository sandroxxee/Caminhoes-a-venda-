import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Move,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  LayoutGrid,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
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
  DEFAULT_PHOTO_FRAME_ADJUSTMENT,
  PHOTO_ENHANCEMENT_PRESETS,
  PHOTO_ZOOM_MAX,
  PHOTO_ZOOM_MIN,
  clampPhotoOffset,
  clampPhotoZoom,
  isCustomPhotoAdjustment,
  sanitizePhotoAdjustment,
  type AttentionBadgeId,
  type PhotoEnhancementPreset,
  type PhotoFrameAdjustment,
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
import { yieldToMainThread } from '../../utils/creativeRenderCache';
import { compressTransparentImageFileToDataUrl } from '../../utils/memoryOptimization';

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
type FeiraoInspectorTab = 'caminhoes' | 'estilo' | 'legenda';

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
  const [inspectorTab, setInspectorTab] = useState<FeiraoInspectorTab>('caminhoes');
  const [format, setFormat] = useState<FeiraoFormatId>('status-9-16');
  const [campaignTitle, setCampaignTitle] = useState<string>(FEIRAO_TITLE_PRESETS[0]);
  const [photoEnhancement, setPhotoEnhancement] = useState<PhotoEnhancementPreset>(
    initialEnhancement || 'showroom'
  );
  const [showPrice, setShowPrice] = useState(true);
  const [showQrCode, setShowQrCode] = useState(true);
  const [localLogoDataUrl, setLocalLogoDataUrl] = useState<string | undefined>(brandLogoDataUrl);
  const [adjustmentsByTruckId, setAdjustmentsByTruckId] = useState<
    Record<string, PhotoFrameAdjustment>
  >({});
  const [activeGridCardIdx, setActiveGridCardIdx] = useState<number>(0);
  const [fontsReadyTick, setFontsReadyTick] = useState(0);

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
  const [isExportingGrid, setIsExportingGrid] = useState(false);
  const [isExportingCarousel, setIsExportingCarousel] = useState(false);
  const [carouselProgress, setCarouselProgress] = useState<{ current: number; total: number } | null>(
    null
  );
  const [copiedKey, setCopiedKey] = useState<'image' | 'caption' | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoProgressRef = useRef<number>(videoProgress);
  const panDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    baseOffsetX: number;
    baseOffsetY: number;
    truckId: string;
  } | null>(null);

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
      theme: activeTheme,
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
      adjustmentsByTruckId,
    }),
    [
      format,
      activeTheme,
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
      adjustmentsByTruckId,
    ]
  );

  const editableTrucks = stageMode === 'video' ? selectedTrucks : gridTrucks;
  const activeEditableTruck =
    stageMode === 'video'
      ? videoFrameState.phase === 'truck'
        ? selectedTrucks[videoFrameState.truckIndex] || selectedTrucks[0]
        : selectedTrucks[Math.min(activeGridCardIdx, Math.max(0, selectedTrucks.length - 1))] ||
          selectedTrucks[0]
      : gridTrucks[Math.min(activeGridCardIdx, Math.max(0, gridTrucks.length - 1))] ||
        gridTrucks[0];
  const activeEditableTruckId = activeEditableTruck?.id || '';
  const activeEditableAdj = useMemo(
    () => sanitizePhotoAdjustment(adjustmentsByTruckId[activeEditableTruckId]),
    [adjustmentsByTruckId, activeEditableTruckId]
  );

  const handleUpdateTruckAdjustment = useCallback(
    (truckId: string, patch: Partial<PhotoFrameAdjustment>) => {
      if (!truckId) return;
      setAdjustmentsByTruckId((prev) => ({
        ...prev,
        [truckId]: sanitizePhotoAdjustment({
          ...(prev[truckId] || DEFAULT_PHOTO_FRAME_ADJUSTMENT),
          ...patch,
        }),
      }));
    },
    []
  );

  const handleResetTruckAdjustment = useCallback((truckId: string) => {
    if (!truckId) return;
    setAdjustmentsByTruckId((prev) => {
      const next = { ...prev };
      delete next[truckId];
      return next;
    });
  }, []);

  const handleSelectEditableTruck = (idx: number) => {
    setActiveGridCardIdx(idx);
    if (stageMode === 'video') {
      setIsPlayingVideo(false);
      const totalSegs = Math.max(1, videoFrameState.segmentCount);
      const targetSeg = (includeIntroCover ? 1 : 0) + idx;
      const clampedSeg = Math.max(0, Math.min(totalSegs - 1, targetSeg));
      setVideoProgress(totalSegs <= 1 ? 0 : (clampedSeg + 0.12) / totalSegs);
    }
  };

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

  // Redraw when Google Fonts (Outfit / Plus Jakarta Sans) finish loading
  useEffect(() => {
    if (typeof document === 'undefined' || !document.fonts?.ready) return;
    let active = true;
    document.fonts.ready
      .then(() => {
        if (active) setFontsReadyTick((t) => t + 1);
      })
      .catch(() => {
        // ignore
      });
    return () => {
      active = false;
    };
  }, []);

  // Interactive wheel zoom directly over the Feirão preview canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeEditableTruckId) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const current = sanitizePhotoAdjustment(adjustmentsByTruckId[activeEditableTruckId]);
      const delta = e.deltaY < 0 ? 0.06 : -0.06;
      handleUpdateTruckAdjustment(activeEditableTruckId, {
        zoom: clampPhotoZoom(current.zoom + delta),
      });
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [activeEditableTruckId, adjustmentsByTruckId, handleUpdateTruckAdjustment]);

  useEffect(() => {
    videoProgressRef.current = videoProgress;
  }, [videoProgress]);

  const drawFeiraoStage = useCallback(
    (progressOverride?: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const spec = getFeiraoFormatSpec(gridConfig.format);
      const dpr =
        typeof window !== 'undefined'
          ? Math.min(2, Math.max(1.5, window.devicePixelRatio || 1.5))
          : 1.5;
      const previewScale = stageMode === 'video' && isPlayingVideo ? 1.0 : dpr;
      const w = Math.round(spec.width * previewScale);
      const h = Math.round(spec.height * previewScale);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (stageMode === 'video') {
        ctx.save();
        ctx.scale(previewScale, previewScale);
        drawFeiraoAnimatedVideoFrame(
          ctx,
          spec.width,
          spec.height,
          gridConfig,
          selectedTrucks,
          assets,
          progressOverride ?? videoProgressRef.current,
          timelineOptions
        );
        ctx.restore();
      } else {
        drawFeiraoGridPoster(ctx, gridConfig, gridTrucks, assets, previewScale);
      }
    },
    [
      stageMode,
      isPlayingVideo,
      gridConfig,
      gridTrucks,
      selectedTrucks,
      assets,
      timelineOptions,
    ]
  );

  const drawFeiraoStageRef = useRef(drawFeiraoStage);
  useEffect(() => {
    drawFeiraoStageRef.current = drawFeiraoStage;
  }, [drawFeiraoStage]);

  // Render HiDPI Canvas (either Grade 2x2 or static/scrubbed Video frame)
  useEffect(() => {
    drawFeiraoStage();
  }, [drawFeiraoStage, videoProgress, fontsReadyTick]);

  // Smooth live video playback loop: paints directly to canvas via ref and throttles
  // React state sync to ~12Hz or segment changes instead of 60fps full-component re-renders.
  useEffect(() => {
    if (!isPlayingVideo || stageMode !== 'video' || selectedTrucks.length === 0) return;
    let rafId = 0;
    const durationMs = Math.max(2000, totalVideoDurationSec * 1000);
    const totalSegments = Math.max(
      1,
      selectedTrucks.length + (includeIntroCover ? 1 : 0) + (includeOutroCta ? 1 : 0)
    );
    let lastTime = performance.now();
    let lastReactSync = 0;
    let lastSegmentIdx = Math.min(
      totalSegments - 1,
      Math.floor(videoProgressRef.current * totalSegments)
    );

    const tick = (now: number) => {
      const dt = now - lastTime;
      lastTime = now;
      const next = videoProgressRef.current + dt / durationMs;
      const wrapped = next >= 1 ? next % 1 : next;
      videoProgressRef.current = wrapped;
      drawFeiraoStageRef.current(wrapped);

      const segIdx = Math.min(totalSegments - 1, Math.floor(wrapped * totalSegments));
      if (segIdx !== lastSegmentIdx || now - lastReactSync > 85) {
        lastReactSync = now;
        lastSegmentIdx = segIdx;
        setVideoProgress(wrapped);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    isPlayingVideo,
    stageMode,
    totalVideoDurationSec,
    selectedTrucks.length,
    includeIntroCover,
    includeOutroCta,
  ]);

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

  const handleUploadCustomLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Envie uma imagem PNG, JPG ou WebP para a logo.', 'warning');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      showToast('Logo muito grande. Use um arquivo de até 6 MB.', 'warning');
      return;
    }
    const compressed = await compressTransparentImageFileToDataUrl(file, 720);
    if (!compressed || !compressed.startsWith('data:image/')) {
      showToast('Não foi possível otimizar a logo enviada.', 'warning');
      return;
    }
    setLocalLogoDataUrl(compressed);
    onChangeBrandLogo?.(compressed);
    showToast('Logo da revenda otimizada e aplicada na grade, carrossel e vídeo!', 'success');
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
    if (gridTrucks.length === 0 || isExportingGrid) return;
    setIsExportingGrid(true);
    try {
      await yieldToMainThread();
      const { blob, width, height } = await exportFeiraoGridPngBlob(gridConfig, gridTrucks, assets);
      const filename = buildFeiraoFilename(gridConfig.format, gridTrucks.length);
      triggerDownloadBlob(blob, filename);
      showToast(`Grade Feirão ${width}×${height} baixada (${filename})!`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao exportar grade do Feirão.', 'error');
    } finally {
      setIsExportingGrid(false);
    }
  };

  const handleCopyGridPng = async () => {
    if (gridTrucks.length === 0 || isExportingGrid) return;
    setIsExportingGrid(true);
    try {
      await yieldToMainThread();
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
    } finally {
      setIsExportingGrid(false);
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

        const adj = sanitizePhotoAdjustment(adjustmentsByTruckId[truck.id]);
        const baseConfig = buildDefaultCreativeConfig(truck, {
          brandName,
          fallbackPhone: whatsapp,
          baseUrl,
        });
        const coverUrl = baseConfig.selectedPhotoUrls[0];
        const perTruckConfig = {
          ...baseConfig,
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
          photoZoom: adj.zoom,
          photoOffsetX: adj.offsetX,
          photoOffsetY: adj.offsetY,
          photoAdjustments: coverUrl ? { [coverUrl]: adj } : undefined,
        };

        await yieldToMainThread();
        const perTruckAssets = await preloadCreativeAssets(perTruckConfig);
        const { blob } = await exportCreativePngBlob(perTruckConfig, perTruckAssets);
        const seqPrefix = String(i + 1).padStart(2, '0');
        const baseName = buildCreativeFilename(truck, activeFormat, 'png');
        triggerDownloadBlob(blob, `${seqPrefix}-${baseName}`);
        await yieldToMainThread();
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
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
    >
      {/* LEFT SIDEBAR: Sequential 3-Tab Inspector (1. Caminhões -> 2. Estilo & Vídeo -> 3. Legenda) */}
      <aside className="lg:col-span-5 bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl overflow-hidden divide-y divide-slate-200 dark:divide-blue-500/20">
        <div className="p-3.5">
          <div
            role="tablist"
            aria-label="Etapas do Feirão e Carrossel"
            className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-xl border border-slate-200 dark:border-blue-500/20"
          >
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === 'caminhoes'}
              data-testid="feirao-tab-caminhoes"
              onClick={() => setInspectorTab('caminhoes')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                inspectorTab === 'caminhoes'
                  ? 'bg-white dark:bg-[#13254d] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Grid2x2 className="w-3.5 h-3.5 shrink-0" />
              <span>Caminhões ({selectedTrucks.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === 'estilo'}
              data-testid="feirao-tab-estilo"
              onClick={() => setInspectorTab('estilo')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                inspectorTab === 'estilo'
                  ? 'bg-white dark:bg-[#13254d] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>Estilo & Vídeo</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === 'legenda'}
              data-testid="feirao-tab-legenda"
              onClick={() => setInspectorTab('legenda')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                inspectorTab === 'legenda'
                  ? 'bg-white dark:bg-[#13254d] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Copy className="w-3.5 h-3.5 shrink-0" />
              <span>Legenda</span>
            </button>
          </div>
        </div>

        {/* TAB 1: TRUCK SELECTION & ORDER */}
        {inspectorTab === 'caminhoes' && (
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                Selecionados ({selectedTrucks.length}/{MAX_FEIRAO_VIDEO_TRUCKS})
              </span>
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                Grade: 4 · Vídeo/Lote: todos
              </span>
            </div>

            {/* Smart Stock Presets */}
            <div className="flex flex-wrap gap-1.5">
              {FEIRAO_SMART_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`feirao-preset-${preset.id}`}
                  title={preset.description}
                  onClick={() => handleApplySmartPreset(preset.id)}
                  className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#050c1d] hover:bg-blue-50 dark:hover:bg-blue-500/20 border border-slate-200 dark:border-blue-500/20 text-[10px] font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors whitespace-nowrap"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Ordered Selected Strip */}
            {selectedTrucks.length > 0 && (
              <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                {selectedTrucks.map((truck, idx) => {
                  const thumb = truck.imagens?.[0]?.image_url || '';
                  const inGrid = idx < 4;
                  return (
                    <div
                      key={truck.id}
                      className={`flex items-center justify-between gap-2 p-1.5 rounded-xl border ${
                        inGrid
                          ? 'border-amber-300 dark:border-amber-400/40 bg-amber-50/40 dark:bg-amber-400/10'
                          : 'border-slate-200 dark:border-blue-500/20 bg-slate-50 dark:bg-[#050c1d]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-md text-[10px] font-black flex items-center justify-center shrink-0 tabular-nums ${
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
                            className="w-9 h-7 rounded object-cover shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-[11px] font-extrabold text-slate-900 dark:text-white truncate">
                            {truck.titulo}
                          </div>
                          <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate tabular-nums">
                            {truck.preco > 0 ? formatBRL(truck.preco) : 'Sob consulta'} ·{' '}
                            {inGrid ? 'Grade + Vídeo' : 'Vídeo + Lote'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMoveSelected(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Mover para cima"
                          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3 text-slate-600 dark:text-slate-300" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveSelected(idx, 1)}
                          disabled={idx === selectedTrucks.length - 1}
                          aria-label="Mover para baixo"
                          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3 text-slate-600 dark:text-slate-300" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleTruck(truck.id)}
                          disabled={selectedTrucks.length <= 1}
                          aria-label="Remover veículo"
                          className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-500/20 disabled:opacity-30 cursor-pointer"
                        >
                          <X className="w-3 h-3 text-red-500" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Catalog Search & Selection List */}
            <div className="space-y-2 pt-1 border-t border-slate-200 dark:border-blue-500/20">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por modelo, marca, cidade..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
                {filteredTrucks.map((truck) => {
                  const pos = selectedIds.indexOf(truck.id);
                  const selected = pos !== -1;
                  const thumb = truck.imagens?.[0]?.image_url || '';
                  return (
                    <button
                      key={truck.id}
                      type="button"
                      onClick={() => handleToggleTruck(truck.id)}
                      className={`w-full text-left p-1.5 rounded-xl border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#1877f2] bg-blue-50/70 dark:bg-blue-500/15'
                          : 'border-slate-200 dark:border-blue-500/20 hover:border-slate-300 dark:hover:border-blue-400/40'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {thumb && (
                          <img
                            src={thumb}
                            alt={truck.titulo}
                            referrerPolicy="no-referrer"
                            className="w-10 h-8 rounded-lg object-cover shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-[11px] font-extrabold text-slate-900 dark:text-white truncate">
                            {truck.titulo}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                            {truck.ano_modelo || truck.ano_fabricacao} ·{' '}
                            {truck.preco > 0 ? formatBRL(truck.preco) : 'Sob consulta'} ·{' '}
                            {truck.cidade}/{truck.estado}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-md text-[10px] font-black flex items-center justify-center shrink-0 tabular-nums ${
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
        )}

        {/* TAB 2: CAMPAIGN STYLE, LOGO & ANIMATED VIDEO DIRECTOR */}
        {inspectorTab === 'estilo' && (
          <div className="p-4 space-y-3.5">
            {/* Custom Logo Uploader */}
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-blue-500/20">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={localLogoDataUrl || '/assets/brand-logo-3d-sticker-sm.webp'}
                  alt="Logo ativa no Feirão"
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 object-contain rounded-lg bg-slate-100 dark:bg-white/5 p-1 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {localLogoDataUrl ? 'Logo da Revenda Ativa' : 'Logo Oficial 3D Ativa'}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    Grade, Carrossel e Vídeo
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <label
                  data-testid="feirao-upload-logo-label"
                  className="px-2.5 py-1.5 rounded-lg bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Logo</span>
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

            {/* Campaign Title + Presets */}
            <div className="space-y-1.5">
              <label
                htmlFor="feirao-campaign-title"
                className="text-[11px] font-extrabold text-slate-900 dark:text-white block"
              >
                Título do Feirão
              </label>
              <input
                id="feirao-campaign-title"
                type="text"
                value={campaignTitle}
                onChange={(e) => setCampaignTitle(e.target.value)}
                maxLength={32}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 text-xs font-extrabold text-slate-900 dark:text-white"
              />
              <div className="flex flex-wrap gap-1">
                {FEIRAO_TITLE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCampaignTitle(preset)}
                    className={`px-2 py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer whitespace-nowrap ${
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

            {/* Realce + Toggles */}
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-blue-500/20">
              <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                Realce das Fotos
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {PHOTO_ENHANCEMENT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setPhotoEnhancement(preset.id)}
                    className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                      photoEnhancement === preset.id
                        ? 'bg-amber-400 text-slate-950 border-amber-400'
                        : 'bg-slate-50 dark:bg-[#050c1d] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-blue-500/20'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPrice((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer whitespace-nowrap ${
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
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer whitespace-nowrap ${
                    showQrCode
                      ? 'bg-slate-900 dark:bg-[#1877f2] text-white border-slate-900 dark:border-[#1877f2]'
                      : 'bg-slate-50 dark:bg-[#050c1d] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-blue-500/20'
                  }`}
                >
                  {showQrCode ? '✓ QR Code Estoque' : 'QR Code Oculto'}
                </button>
              </div>
            </div>

            {/* Animated Feirão Video Settings */}
            <div
              data-testid="feirao-video-controls"
              className="pt-3 border-t border-slate-200 dark:border-blue-500/20 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5 text-violet-500" />
                  Configurações do Vídeo Animado
                </span>
                {stageMode !== 'video' && (
                  <button
                    type="button"
                    onClick={() => {
                      setStageMode('video');
                      setVideoProgress(0);
                      setIsPlayingVideo(true);
                    }}
                    className="text-[11px] font-bold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Ver prévia em vídeo
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 text-[11px]">
                <label className="space-y-1">
                  <span className="font-bold text-slate-500 dark:text-slate-400 block">Tempo/Cam.</span>
                  <select
                    value={secondsPerTruck}
                    onChange={(e) => setSecondsPerTruck(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 font-bold text-slate-900 dark:text-white"
                  >
                    <option value={2.5}>2,5s</option>
                    <option value={3.5}>3,5s</option>
                    <option value={4.5}>4,5s</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-500 dark:text-slate-400 block">Transição</span>
                  <select
                    value={transitionType}
                    onChange={(e) => setTransitionType(e.target.value as FeiraoVideoTransitionId)}
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 font-bold text-slate-900 dark:text-white"
                  >
                    <option value="fade">Cinema</option>
                    <option value="slide-left">Parallax</option>
                    <option value="zoom-cut">Showroom</option>
                    <option value="wipe">Ouro</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-500 dark:text-slate-400 block">Qualidade</span>
                  <select
                    value={videoQuality}
                    onChange={(e) => setVideoQuality(e.target.value as FeiraoVideoQualityId)}
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 font-bold text-slate-900 dark:text-white"
                  >
                    <option value="fullhd">1080p</option>
                    <option value="hd">720p</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setIncludeIntroCover((v) => !v)}
                  className={`py-1.5 rounded-lg border font-bold cursor-pointer whitespace-nowrap ${
                    includeIntroCover
                      ? 'bg-slate-900 dark:bg-[#1877f2] text-white border-slate-900 dark:border-[#1877f2]'
                      : 'bg-slate-50 dark:bg-[#050c1d] text-slate-500 border-slate-200 dark:border-blue-500/20'
                  }`}
                >
                  Capa
                </button>
                <button
                  type="button"
                  onClick={() => setIncludeOutroCta((v) => !v)}
                  className={`py-1.5 rounded-lg border font-bold cursor-pointer whitespace-nowrap ${
                    includeOutroCta
                      ? 'bg-slate-900 dark:bg-[#1877f2] text-white border-slate-900 dark:border-[#1877f2]'
                      : 'bg-slate-50 dark:bg-[#050c1d] text-slate-500 border-slate-200 dark:border-blue-500/20'
                  }`}
                >
                  Final CTA
                </button>
                <button
                  type="button"
                  data-testid="feirao-toggle-reflections"
                  onClick={() => setShowReflections((v) => !v)}
                  title="Reflexos de estúdio, brilho no cromo e feixes suaves"
                  className={`py-1.5 rounded-lg border font-bold cursor-pointer whitespace-nowrap ${
                    showReflections
                      ? 'bg-amber-400 text-slate-950 border-amber-400'
                      : 'bg-slate-50 dark:bg-[#050c1d] text-slate-500 border-slate-200 dark:border-blue-500/20'
                  }`}
                >
                  Reflexos
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: READY-TO-PASTE CAPTION */}
        {inspectorTab === 'legenda' && (
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                Legenda do Feirão ({selectedTrucks.length} ofertas)
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                {captionText.length} caracteres
              </span>
            </div>

            <textarea
              readOnly
              rows={11}
              value={captionText}
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 text-xs text-slate-800 dark:text-slate-200 font-medium leading-relaxed resize-none"
            />

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="feirao-btn-copy-caption"
                onClick={() => void handleCopyCaption()}
                className="flex-1 px-3 py-2 rounded-lg bg-slate-900 dark:bg-[#1877f2] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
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
                className="px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-[#4ade80] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" /> WhatsApp
              </a>
            </div>
          </div>
        )}
      </aside>

      {/* RIGHT STICKY STAGE: Stage Mode + Formats -> Always-Visible Live Canvas -> Scrubber & Framing -> Exports */}
      <section className="lg:col-span-7 lg:sticky lg:top-4 space-y-4">
        <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-4 space-y-3">
          {/* Top Row: Stage Mode (Grade PNG vs Vídeo Animado) + Format Selector */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-xl border border-slate-200 dark:border-blue-500/20">
              <button
                type="button"
                data-testid="feirao-stage-grid"
                onClick={() => {
                  setIsPlayingVideo(false);
                  setStageMode('grid');
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  stageMode === 'grid'
                    ? 'bg-slate-900 dark:bg-[#1877f2] text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Grid2x2 className="w-3.5 h-3.5" />
                <span>Grade 4 (PNG)</span>
              </button>
              <button
                type="button"
                data-testid="feirao-stage-video"
                onClick={() => {
                  setStageMode('video');
                  setVideoProgress(0);
                  setIsPlayingVideo(true);
                  setInspectorTab('estilo');
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  stageMode === 'video'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                <span>Vídeo ({selectedTrucks.length} Cam.)</span>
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
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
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

          {/* Live Canvas Preview Stage (Always visible above the fold!) */}
          <div className="rounded-xl bg-slate-100 dark:bg-[#040a1a] border border-slate-200 dark:border-blue-500/20 p-2.5 sm:p-3 flex items-center justify-center relative min-h-[340px]">
            {isLoadingAssets && (
              <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-slate-900/85 text-white text-[11px] font-bold inline-flex items-center gap-1.5 z-10">
                <RefreshCw className="w-3 h-3 animate-spin" /> Carregando fotos...
              </div>
            )}
            <canvas
              ref={canvasRef}
              data-testid="feirao-grid-canvas"
              onPointerDown={(e) => {
                if (editableTrucks.length === 0) return;
                const rect = e.currentTarget.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) return;
                let targetTruck = activeEditableTruck;

                if (stageMode === 'grid' && gridTrucks.length > 0) {
                  const nx = (e.clientX - rect.left) / rect.width;
                  const ny = (e.clientY - rect.top) / rect.height;
                  const isVert = format === 'status-9-16';
                  const count = gridTrucks.length;
                  const cols = count === 1 ? 1 : count === 2 && isVert ? 1 : 2;
                  const rows = Math.max(1, Math.ceil(count / cols));
                  const gridNorm = Math.max(0, Math.min(0.999, (ny - 0.1) / 0.72));
                  const row = Math.min(rows - 1, Math.floor(gridNorm * rows));
                  const col = cols === 1 ? 0 : nx < 0.5 ? 0 : 1;
                  const idx =
                    count === 3 && row === 1 ? 2 : Math.min(count - 1, row * cols + col);
                  setActiveGridCardIdx(idx);
                  targetTruck = gridTrucks[idx] || targetTruck;
                } else if (stageMode === 'video' && isPlayingVideo) {
                  setIsPlayingVideo(false);
                }

                if (!targetTruck) return;
                const adj = sanitizePhotoAdjustment(adjustmentsByTruckId[targetTruck.id]);
                panDragRef.current = {
                  pointerId: e.pointerId,
                  startX: e.clientX,
                  startY: e.clientY,
                  baseOffsetX: adj.offsetX,
                  baseOffsetY: adj.offsetY,
                  truckId: targetTruck.id,
                };
                e.currentTarget.setPointerCapture?.(e.pointerId);
              }}
              onPointerMove={(e) => {
                const drag = panDragRef.current;
                if (!drag || drag.pointerId !== e.pointerId) return;
                const rect = e.currentTarget.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) return;
                const dxNorm = (e.clientX - drag.startX) / rect.width;
                const dyNorm = (e.clientY - drag.startY) / rect.height;
                const sensitivity = stageMode === 'grid' && gridTrucks.length >= 2 ? 1.55 : 0.95;
                handleUpdateTruckAdjustment(drag.truckId, {
                  offsetX: clampPhotoOffset(drag.baseOffsetX + dxNorm * sensitivity),
                  offsetY: clampPhotoOffset(drag.baseOffsetY + dyNorm * sensitivity),
                });
              }}
              onPointerUp={(e) => {
                if (panDragRef.current?.pointerId === e.pointerId) {
                  panDragRef.current = null;
                  e.currentTarget.releasePointerCapture?.(e.pointerId);
                }
              }}
              onPointerCancel={() => {
                panDragRef.current = null;
              }}
              title="Arraste sobre a foto para posicionar ou use a roda do mouse para ajustar o zoom"
              className="rounded-xl shadow-2xl max-w-full h-auto w-auto object-contain antialiased touch-none cursor-grab active:cursor-grabbing ring-1 ring-slate-900/15 dark:ring-white/15"
              style={{
                maxHeight: format === 'status-9-16' ? '470px' : '460px',
              }}
            />
          </div>

          {/* Compact Video Playback Scrubber directly below canvas when Vídeo Animado is active */}
          {stageMode === 'video' && (
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20">
              <div className="flex items-center gap-1 shrink-0">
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
                  onClick={() => setIsPlayingVideo((v) => !v)}
                  className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  {isPlayingVideo ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isPlayingVideo ? 'Pausar' : 'Play'}</span>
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
                className="flex-1 min-w-[110px] accent-violet-600 cursor-pointer"
              />

              <span className="text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                {videoFrameState.counterLabel} · {totalVideoDurationSec.toFixed(1)}s
              </span>
            </div>
          )}

          {/* Interactive Per-Truck Zoom & Reposition Controls Bar */}
          {editableTrucks.length > 0 && activeEditableTruck && (
            <div
              data-testid="feirao-quick-photo-bar"
              className="rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 p-2.5 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  <span className="text-[11px] font-extrabold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 mr-1 whitespace-nowrap shrink-0">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
                    Enquadrar:
                  </span>
                  {editableTrucks.map((truck, idx) => {
                    const isActive = truck.id === activeEditableTruckId;
                    const edited = isCustomPhotoAdjustment(adjustmentsByTruckId[truck.id]);
                    const thumb = truck.imagens?.[0]?.image_url || '';
                    return (
                      <button
                        key={truck.id}
                        type="button"
                        data-testid={`feirao-quick-truck-${idx}`}
                        onClick={() => handleSelectEditableTruck(idx)}
                        className={`shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                          isActive
                            ? 'border-[#1877f2] bg-blue-50 dark:bg-[#1877f2]/25 text-[#1877f2] dark:text-white'
                            : 'border-slate-200 dark:border-blue-500/20 bg-white dark:bg-[#0b162f] text-slate-600 dark:text-slate-300 hover:border-slate-300'
                        }`}
                      >
                        {thumb && (
                          <img
                            src={thumb}
                            alt={truck.titulo}
                            referrerPolicy="no-referrer"
                            className="w-4 h-4 rounded object-cover shrink-0"
                          />
                        )}
                        <span className="tabular-nums">
                          {String(idx + 1).padStart(2, '0')} · {truck.modelo || truck.marca}
                        </span>
                        {edited && (
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {isCustomPhotoAdjustment(activeEditableAdj) && (
                  <button
                    type="button"
                    data-testid="feirao-quick-reset"
                    onClick={() => handleResetTruckAdjustment(activeEditableTruckId)}
                    className="text-[10px] font-extrabold text-[#1877f2] dark:text-[#38bdf8] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" /> Resetar
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 flex-1 min-w-[190px]">
                  <button
                    type="button"
                    data-testid="feirao-quick-zoom-out"
                    aria-label="Diminuir zoom da foto"
                    title="Diminuir zoom (-8%)"
                    onClick={() =>
                      handleUpdateTruckAdjustment(activeEditableTruckId, {
                        zoom: clampPhotoZoom(activeEditableAdj.zoom - 0.08),
                      })
                    }
                    className="p-1 rounded-lg border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="range"
                    data-testid="feirao-quick-zoom-slider"
                    aria-label="Controle de zoom da foto"
                    min={PHOTO_ZOOM_MIN}
                    max={PHOTO_ZOOM_MAX}
                    step={0.02}
                    value={activeEditableAdj.zoom}
                    onChange={(e) =>
                      handleUpdateTruckAdjustment(activeEditableTruckId, {
                        zoom: Number(e.target.value),
                      })
                    }
                    className="flex-1 accent-[#1877f2] cursor-pointer"
                  />
                  <button
                    type="button"
                    data-testid="feirao-quick-zoom-in"
                    aria-label="Aumentar zoom da foto"
                    title="Aproximar zoom (+8%)"
                    onClick={() =>
                      handleUpdateTruckAdjustment(activeEditableTruckId, {
                        zoom: clampPhotoZoom(activeEditableAdj.zoom + 0.08),
                      })
                    }
                    className="p-1 rounded-lg border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-mono font-bold text-slate-700 dark:text-slate-200 tabular-nums w-9 text-right shrink-0">
                    {Math.round(activeEditableAdj.zoom * 100)}%
                  </span>
                </div>

                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 whitespace-nowrap">
                  <Move className="w-3 h-3 text-[#1877f2] dark:text-[#38bdf8]" />
                  Arraste sobre a foto para mover
                </span>
              </div>
            </div>
          )}

          {/* Primary Export Action Buttons */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
            <button
              type="button"
              data-testid="feirao-btn-download-grid"
              onClick={() => void handleDownloadGridPng()}
              disabled={gridTrucks.length === 0 || isLoadingAssets}
              className="px-3 py-2.5 rounded-xl bg-slate-900 dark:bg-[#1877f2] hover:bg-slate-800 dark:hover:bg-[#0f5fc8] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Grade PNG ({gridTrucks.length})</span>
            </button>

            <button
              type="button"
              data-testid="feirao-btn-export-video"
              onClick={() => void handleExportAnimatedFeiraoVideo()}
              disabled={selectedTrucks.length === 0 || isLoadingAssets || isExportingVideo}
              className="px-3 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {isExportingVideo ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>Gravando {videoExportPct}%</span>
                </>
              ) : (
                <>
                  <Film className="w-3.5 h-3.5 shrink-0" />
                  <span>Vídeo ({selectedTrucks.length})</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="feirao-btn-download-carousel"
              onClick={() => void handleExportCarouselSequence()}
              disabled={selectedTrucks.length === 0 || isExportingCarousel}
              className="px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {isExportingCarousel && carouselProgress ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>
                    {carouselProgress.current}/{carouselProgress.total}
                  </span>
                </>
              ) : (
                <>
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span>Carrossel ({selectedTrucks.length})</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="feirao-btn-copy-grid"
              onClick={() => void handleCopyGridPng()}
              disabled={gridTrucks.length === 0 || isLoadingAssets}
              className="px-3 py-2.5 rounded-xl bg-white dark:bg-[#050c1d] hover:bg-slate-50 dark:hover:bg-[#0d1c3d] border border-slate-300 dark:border-blue-500/30 disabled:opacity-50 text-slate-900 dark:text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copiedKey === 'image' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>Copiada!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                  <span>Copiar Grade</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
