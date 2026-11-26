import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { Palette, Film, Type as TypeIcon, MessageCircle, ImageIcon } from 'lucide-react';
import type { TruckItem } from '../types';
import { generateCreativeStudioPackWithAi } from '../services/geminiService';
import {
  CREATIVE_FORMATS,
  CREATIVE_THEMES,
  type CreativeFormatId,
  type CreativeThemeId,
  type CreativeObjectiveId,
  type CreativeStudioConfig,
  type CreativeAiCaptions,
  type CreativeRenderAssets,
  type CreativeDraggableElementId,
  type CreativeElementTransform,
  getFormatSpec,
  getThemeSpec,
  buildDefaultCreativeConfig,
  buildLocalCreativeCaptions,
  buildCreativeFilename,
  preloadCreativeAssets,
  reorderPhotoList,
  computeReelsPlaybackState,
  drawCreativeFrame,
  exportCreativePngBlob,
  exportAnimatedReelsVideo,
  getPhotoAdjustment,
  withUpdatedPhotoAdjustment,
} from '../utils/socialCreativeStudio';
import {
  DEFAULT_PHOTO_FRAME_ADJUSTMENT,
  sanitizePhotoAdjustment,
  type PhotoFrameAdjustment,
} from '../creative/truckVisibilityEnhance';
import { FeiraoCarrosselPanel } from '../components/creative/FeiraoCarrosselPanel';
import {
  triggerDownloadBlob,
  type PreviewMode,
  type StudioWorkspaceMode,
  type InspectorTab,
} from '../components/creative/CreativeTypes';
import { CreativeHeaderBar } from '../components/creative/CreativeHeaderBar';
import { CreativeVehicleStep } from '../components/creative/CreativeVehicleStep';
import { CreativeVisualTab } from '../components/creative/CreativeVisualTab';
import { CreativeReelsTab } from '../components/creative/CreativeReelsTab';
import { CreativeTextosTab } from '../components/creative/CreativeTextosTab';
import { CreativeLegendasTab, type CaptionChannel } from '../components/creative/CreativeLegendasTab';
import { CreativeStageCanvas } from '../components/creative/CreativeStageCanvas';
import { CreativeFormatStrip } from '../components/creative/CreativeFormatStrip';

export const PanelCreativeStudioPage: React.FC = () => {
  const { trucks, currentUser, siteSettings, navigate, showToast } = useApp();

  // Prioritize user's own listings if present, otherwise full live catalog
  const studioTrucks = useMemo(() => {
    const owned = currentUser ? trucks.filter((t) => t.user_id === currentUser.id) : [];
    return owned.length > 0 ? [...owned, ...trucks.filter((t) => t.user_id !== currentUser?.id)] : trucks;
  }, [trucks, currentUser]);

  // Read optional ?truckId=... from URL
  const initialTruckId = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return params.get('truckId') || '';
  }, []);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTruckId, setSelectedTruckId] = useState<string>(() => {
    if (initialTruckId && studioTrucks.some((t) => t.id === initialTruckId)) {
      return initialTruckId;
    }
    return studioTrucks[0]?.id || '';
  });

  // Sync selection when live Supabase trucks finish loading
  useEffect(() => {
    if (studioTrucks.length === 0) return;
    if (initialTruckId && studioTrucks.some((t) => t.id === initialTruckId)) {
      setSelectedTruckId((prev) => (prev === initialTruckId ? prev : initialTruckId));
      return;
    }
    if (!selectedTruckId || !studioTrucks.some((t) => t.id === selectedTruckId)) {
      setSelectedTruckId(studioTrucks[0].id);
    }
  }, [studioTrucks, initialTruckId, selectedTruckId]);

  const filteredTrucks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return studioTrucks;
    return studioTrucks.filter((t) =>
      `${t.titulo} ${t.marca} ${t.modelo} ${t.cidade} ${t.estado}`.toLowerCase().includes(q)
    );
  }, [studioTrucks, searchQuery]);

  useEffect(() => {
    if (searchQuery.trim() && filteredTrucks.length > 0 && !filteredTrucks.some((t) => t.id === selectedTruckId)) {
      setSelectedTruckId(filteredTrucks[0].id);
    }
  }, [searchQuery, filteredTrucks, selectedTruckId]);

  const activeTruck: TruckItem | null = useMemo(
    () => studioTrucks.find((t) => t.id === selectedTruckId) || studioTrucks[0] || null,
    [studioTrucks, selectedTruckId]
  );

  const originUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://caminhoesavenda.com';

  const defaultBrandName = currentUser?.empresa_nome || 'Caminhões à Venda';

  const [studioMode, setStudioMode] = useState<StudioWorkspaceMode>('individual');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('visual');
  const [captionChannel, setCaptionChannel] = useState<CaptionChannel>('whatsapp');
  const [previewMode, setPreviewMode] = useState<PreviewMode>('static');
  const [objective, setObjective] = useState<CreativeObjectiveId>('venda-rapida');

  const [config, setConfig] = useState<CreativeStudioConfig | null>(() =>
    activeTruck
      ? buildDefaultCreativeConfig(activeTruck, {
          brandName: defaultBrandName,
          fallbackPhone: currentUser?.whatsapp || currentUser?.telefone || siteSettings.phone,
          baseUrl: originUrl,
        })
      : null
  );

  const [customCaptions, setCustomCaptions] = useState<Partial<CreativeAiCaptions>>({});
  const [aiGeneratedModel, setAiGeneratedModel] = useState<string | null>(null);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [assets, setAssets] = useState<CreativeRenderAssets>({
    photos: [],
    logo: null,
    defaultBrandLogo: null,
    qrImage: null,
  });
  const [isLoadingAssets, setIsLoadingAssets] = useState(false);
  const [isPlayingReels, setIsPlayingReels] = useState(false);
  const [reelsPreviewProgress, setReelsPreviewProgress] = useState(0);
  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [videoExportProgress, setVideoExportProgress] = useState(0);
  const [isExportingKit, setIsExportingKit] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [customPhotos, setCustomPhotos] = useState<string[]>([]);
  const [editingPhotoIndex, setEditingPhotoIndex] = useState<number>(0);
  const [draggedPhotoIdx, setDraggedPhotoIdx] = useState<number | null>(null);
  const [dragOverPhotoIdx, setDragOverPhotoIdx] = useState<number | null>(null);
  const [dragTargetMode, setDragTargetMode] = useState<'auto' | CreativeDraggableElementId>('auto');
  const [selectedCanvasElement, setSelectedCanvasElement] =
    useState<CreativeDraggableElementId>('hero3dText');
  const [showAllCanvasTextEditors, setShowAllCanvasTextEditors] = useState<boolean>(true);

  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const miniCanvasRefs = useRef<Partial<Record<CreativeFormatId, HTMLCanvasElement | null>>>({});
  const prevTruckIdRef = useRef<string>('');

  // Reset creative text & photo selection when switching truck while preserving visual identity
  useEffect(() => {
    if (!activeTruck) {
      setConfig(null);
      return;
    }
    if (prevTruckIdRef.current === activeTruck.id && config) return;
    prevTruckIdRef.current = activeTruck.id;

    const fresh = buildDefaultCreativeConfig(activeTruck, {
      brandName: config?.brandName || defaultBrandName,
      fallbackPhone: currentUser?.whatsapp || currentUser?.telefone || siteSettings.phone,
      baseUrl: originUrl,
      objective,
    });

    setConfig((prev) =>
      prev
        ? {
            ...fresh,
            format: prev.format,
            theme: prev.theme,
            accentColor: prev.accentColor,
            brandName: prev.brandName || fresh.brandName,
            brandLogoDataUrl: prev.brandLogoDataUrl,
            showPrice: prev.showPrice,
            showQrCode: prev.showQrCode,
            showSafeZone: prev.showSafeZone,
            reelsDurationSec: prev.reelsDurationSec,
            reelsPhotoMode:
              prev.reelsPhotoMode === 'single'
                ? 'single'
                : fresh.selectedPhotoUrls.length >= 2
                  ? 'multi'
                  : 'single',
            reelsTransition: prev.reelsTransition,
            reelsMotion: prev.reelsMotion,
            reelsTextAnim: prev.reelsTextAnim,
            reelsQuality: prev.reelsQuality || 'fullhd',
            reelsShowReflections: prev.reelsShowReflections,
            reelsShowSceneCaption: prev.reelsShowSceneCaption,
            reelsShowPhotoCounter: prev.reelsShowPhotoCounter,
          }
        : fresh
    );
    setCustomCaptions({});
    setAiGeneratedModel(null);
    setAiError(null);
    setCustomPhotos([]);
    setEditingPhotoIndex(0);
    setIsPlayingReels(false);
    setReelsPreviewProgress(0);
  }, [activeTruck, defaultBrandName, currentUser?.whatsapp, currentUser?.telefone, siteSettings.phone, originUrl, objective]);

  useEffect(() => {
    const count = config?.selectedPhotoUrls.length || 0;
    if (count > 0 && editingPhotoIndex >= count) {
      setEditingPhotoIndex(count - 1);
    }
  }, [config?.selectedPhotoUrls.length, editingPhotoIndex]);

  // Preload assets whenever URLs or QR visibility changes
  const photoUrlsKey = config?.selectedPhotoUrls.join('|') || '';
  useEffect(() => {
    if (!config) return;
    let cancelled = false;
    setIsLoadingAssets(true);

    preloadCreativeAssets(config)
      .then((loaded) => {
        if (!cancelled) {
          setAssets(loaded);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingAssets(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    photoUrlsKey,
    config?.brandLogoDataUrl,
    config?.customBrandIconDataUrl,
    config?.customStickerDataUrl,
    config?.showQrCode,
    config?.listingUrl,
  ]);

  const allTruckPhotos = useMemo(() => {
    const base = (activeTruck?.imagens || [])
      .map((img) => img.image_url)
      .filter((u): u is string => Boolean(u && u.trim()));
    return Array.from(new Set([...customPhotos, ...base]));
  }, [activeTruck, customPhotos]);

  // Render main preview canvas (static OR current Reels frame)
  const renderMainStage = useCallback(
    (progressOverride?: number) => {
      const canvas = stageCanvasRef.current;
      if (!canvas || !config) return;
      const spec = getFormatSpec(config.format);

      const isReelsMode = config.format === 'status-reels' && previewMode === 'reels';
      const dpr =
        typeof window !== 'undefined'
          ? Math.min(2, Math.max(1.5, window.devicePixelRatio || 1.5))
          : 1.5;
      const previewScale = isReelsMode ? 1.0 : dpr;
      const w = Math.round(spec.width * previewScale);
      const h = Math.round(spec.height * previewScale);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (isReelsMode) {
        const p = progressOverride ?? reelsPreviewProgress;
        const playback = computeReelsPlaybackState(
          p,
          config,
          Math.max(assets.photos.length, config.selectedPhotoUrls.length)
        );
        drawCreativeFrame(ctx, w, h, config, assets, {
          ...playback,
          drawSafeZoneGuide: config.showSafeZone,
        });
      } else {
        drawCreativeFrame(
          ctx,
          w,
          h,
          config,
          assets,
          config.showSafeZone && config.format === 'status-reels'
            ? {
                progress: 0,
                slideIndex: 0,
                slideProgress: 0,
                drawSafeZoneGuide: true,
              }
            : undefined
        );
      }
    },
    [config, assets, previewMode, reelsPreviewProgress]
  );

  const renderMainStageRef = useRef(renderMainStage);
  useEffect(() => {
    renderMainStageRef.current = renderMainStage;
  }, [renderMainStage]);

  const reelsProgressRef = useRef(reelsPreviewProgress);
  useEffect(() => {
    reelsProgressRef.current = reelsPreviewProgress;
  }, [reelsPreviewProgress]);

  // Re-draw main stage whenever dependencies or fonts change
  useEffect(() => {
    renderMainStage();
  }, [renderMainStage]);

  useEffect(() => {
    if (typeof document === 'undefined' || !document.fonts?.ready) return;
    let active = true;
    document.fonts.ready
      .then(() => {
        if (active) renderMainStageRef.current();
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Live 30fps animation loop when playing Reels preview
  useEffect(() => {
    if (!isPlayingReels || !config || config.format !== 'status-reels' || previewMode !== 'reels') {
      return;
    }
    let rafId = 0;
    const durationMs = Math.max(1000, config.reelsDurationSec * 1000);
    const slideCount = Math.max(
      1,
      config.reelsPhotoMode === 'single' ? 1 : config.selectedPhotoUrls.length
    );
    const startOffset = reelsProgressRef.current * durationMs;
    const startedAt = performance.now() - startOffset;
    let lastReactSync = 0;
    let lastSyncedSlideIdx = Math.min(
      slideCount - 1,
      Math.floor(reelsProgressRef.current * slideCount)
    );

    const tick = (now: number) => {
      const elapsed = (now - startedAt) % durationMs;
      const nextProgress = elapsed / durationMs;
      reelsProgressRef.current = nextProgress;
      renderMainStageRef.current(nextProgress);
      const currentSlideIdx = Math.min(slideCount - 1, Math.floor(nextProgress * slideCount));
      if (currentSlideIdx !== lastSyncedSlideIdx || now - lastReactSync > 50) {
        lastReactSync = now;
        lastSyncedSlideIdx = currentSlideIdx;
        setReelsPreviewProgress(nextProgress);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    isPlayingReels,
    config?.reelsDurationSec,
    config?.reelsPhotoMode,
    config?.selectedPhotoUrls.length,
    config?.format,
    previewMode,
  ]);

  // Render all 4 mini-previews for format comparison strip
  useEffect(() => {
    if (!config) return;
    const renderMinis = () => {
      CREATIVE_FORMATS.forEach((fmt) => {
        const mini = miniCanvasRefs.current[fmt.id];
        if (!mini) return;
        const thumbScale = fmt.id === 'status-reels' ? 0.24 : 0.28;
        const w = Math.round(fmt.width * thumbScale);
        const h = Math.round(fmt.height * thumbScale);
        if (mini.width !== w || mini.height !== h) {
          mini.width = w;
          mini.height = h;
        }
        const ctx = mini.getContext('2d');
        if (!ctx) return;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        drawCreativeFrame(ctx, w, h, { ...config, format: fmt.id, showSafeZone: false }, assets);
      });
    };

    renderMinis();
    let active = true;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready
        .then(() => {
          if (active) renderMinis();
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [config, assets]);

  // Captions
  const effectiveCaptions = useMemo<CreativeAiCaptions>(() => {
    if (!activeTruck || !config) {
      return { whatsapp: '', instagramFeed: '', reelsStatus: '' };
    }
    const base = buildLocalCreativeCaptions(activeTruck, config);
    return {
      whatsapp: customCaptions.whatsapp ?? base.whatsapp,
      instagramFeed: customCaptions.instagramFeed ?? base.instagramFeed,
      reelsStatus: customCaptions.reelsStatus ?? base.reelsStatus,
    };
  }, [activeTruck, config, customCaptions]);

  // Live Reels playback metadata
  const reelsPlaybackState = useMemo(() => {
    if (!config) return null;
    return computeReelsPlaybackState(
      reelsPreviewProgress,
      config,
      Math.max(assets.photos.length, config.selectedPhotoUrls.length)
    );
  }, [config, reelsPreviewProgress, assets.photos.length]);

  const handleUpdateConfig = useCallback((patch: Partial<CreativeStudioConfig>) => {
    setConfig((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const syncCoverFramingFields = (nextConfig: CreativeStudioConfig): CreativeStudioConfig => {
    const coverUrl = nextConfig.selectedPhotoUrls[0];
    const coverAdj = getPhotoAdjustment(nextConfig, coverUrl, 0);
    return {
      ...nextConfig,
      photoZoom: coverAdj.zoom,
      photoOffsetX: coverAdj.offsetX,
      photoOffsetY: coverAdj.offsetY,
    };
  };

  const handleTogglePhotoSelection = (url: string) => {
    if (!config) return;
    setConfig((prev) => {
      if (!prev) return prev;
      const exists = prev.selectedPhotoUrls.includes(url);
      if (exists) {
        if (prev.selectedPhotoUrls.length <= 1) {
          showToast('Mantenha pelo menos 1 foto selecionada.', 'warning');
          return prev;
        }
        const nextUrls = prev.selectedPhotoUrls.filter((u) => u !== url);
        return {
          ...prev,
          selectedPhotoUrls: nextUrls,
          reelsPhotoMode: nextUrls.length <= 1 ? 'single' : prev.reelsPhotoMode,
        };
      }
      if (prev.selectedPhotoUrls.length >= 24) {
        showToast('Limite de fotos por sequência atingido.', 'warning');
        return prev;
      }
      const next = [...prev.selectedPhotoUrls, url];
      return {
        ...prev,
        selectedPhotoUrls: next,
        reelsPhotoMode: next.length >= 2 ? 'multi' : prev.reelsPhotoMode,
      };
    });
  };

  const handlePromoteHeroPhoto = (url: string) => {
    if (!config) return;
    setEditingPhotoIndex(0);
    setConfig((prev) => {
      if (!prev) return prev;
      const without = prev.selectedPhotoUrls.filter((u) => u !== url);
      return syncCoverFramingFields({
        ...prev,
        selectedPhotoUrls: [url, ...without].slice(0, 24),
      });
    });
  };

  const handleMovePhotoOrder = (index: number, delta: -1 | 1) => {
    setConfig((prev) => {
      if (!prev) return prev;
      const targetIndex = index + delta;
      if (targetIndex < 0 || targetIndex >= prev.selectedPhotoUrls.length) return prev;
      return syncCoverFramingFields({
        ...prev,
        selectedPhotoUrls: reorderPhotoList(prev.selectedPhotoUrls, index, targetIndex),
      });
    });
  };

  const handleReorderPhotosDragDrop = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    setConfig((prev) => {
      if (!prev) return prev;
      return syncCoverFramingFields({
        ...prev,
        selectedPhotoUrls: reorderPhotoList(prev.selectedPhotoUrls, fromIndex, toIndex),
      });
    });
  };

  const handleSetSinglePhotoArtMode = () => {
    setIsPlayingReels(false);
    setReelsPreviewProgress(0);
    setConfig((prev) => {
      if (!prev) return prev;
      const hero = prev.selectedPhotoUrls[0] || allTruckPhotos[0];
      return {
        ...prev,
        showMosaic: false,
        reelsPhotoMode: 'single',
        selectedPhotoUrls: hero ? [hero] : prev.selectedPhotoUrls,
      };
    });
  };

  const handleSetMultiPhotoArtMode = () => {
    if (allTruckPhotos.length < 2) {
      showToast('Este veículo tem apenas 1 foto. Envie +1 foto para ativar o Mosaico.', 'info');
      return;
    }
    setIsPlayingReels(false);
    setReelsPreviewProgress(0);
    setConfig((prev) => {
      if (!prev) return prev;
      const current = prev.selectedPhotoUrls;
      const expanded =
        current.length >= 2
          ? current
          : Array.from(new Set([...current, ...allTruckPhotos])).slice(0, 4);
      return {
        ...prev,
        showMosaic: expanded.length >= 2,
        reelsPhotoMode: expanded.length >= 2 ? 'multi' : 'single',
        selectedPhotoUrls: expanded,
      };
    });
  };

  const handleSelectSinglePhoto = (url: string) => {
    setIsPlayingReels(false);
    setReelsPreviewProgress(0);
    setConfig((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        showMosaic: false,
        reelsPhotoMode: 'single',
        selectedPhotoUrls: [url],
      };
    });
  };

  const handleSelectAllPhotos = () => {
    if (allTruckPhotos.length === 0) return;
    const all = allTruckPhotos.slice(0, 24);
    setConfig((prev) =>
      prev
        ? {
            ...prev,
            showMosaic: all.length >= 2,
            selectedPhotoUrls: all,
            reelsPhotoMode: all.length >= 2 ? 'multi' : 'single',
          }
        : prev
    );
  };

  const handleJumpToReelsSlide = (slideIndex: number) => {
    if (!reelsPlaybackState) return;
    const count = Math.max(1, reelsPlaybackState.slideCount);
    const clamped = Math.max(0, Math.min(count - 1, slideIndex));
    const nextProgress = count === 1 ? 0 : (clamped + 0.08) / count;
    setIsPlayingReels(false);
    setReelsPreviewProgress(nextProgress);
    renderMainStage(nextProgress);
    if (config && clamped < config.selectedPhotoUrls.length) {
      setEditingPhotoIndex(clamped);
    }
  };

  const handleStepReelsSlide = (delta: -1 | 1) => {
    if (!reelsPlaybackState) return;
    const count = Math.max(1, reelsPlaybackState.slideCount);
    const nextIdx = (reelsPlaybackState.slideIndex + delta + count) % count;
    handleJumpToReelsSlide(nextIdx);
  };

  const handleSelectEditingPhoto = (idx: number) => {
    if (!config || config.selectedPhotoUrls.length === 0) return;
    const clamped = Math.max(0, Math.min(config.selectedPhotoUrls.length - 1, idx));
    setEditingPhotoIndex(clamped);
    if (config.format === 'status-reels' && previewMode === 'reels') {
      const slideCount = Math.max(1, reelsPlaybackState?.slideCount || config.selectedPhotoUrls.length);
      const targetSlide = Math.min(slideCount - 1, clamped);
      const nextProgress = slideCount === 1 ? 0 : (targetSlide + 0.35) / slideCount;
      setIsPlayingReels(false);
      setReelsPreviewProgress(nextProgress);
      renderMainStage(nextProgress);
    }
  };

  const handleUpdatePhotoAdjustment = useCallback(
    (photoUrl: string, patch: Partial<PhotoFrameAdjustment>) => {
      setConfig((prev) => (prev ? withUpdatedPhotoAdjustment(prev, photoUrl, patch) : prev));
    },
    []
  );

  const handleUpdateElementTransform = useCallback(
    (elementId: CreativeDraggableElementId, patch: Partial<CreativeElementTransform>) => {
      setConfig((prev) => {
        if (!prev) return prev;
        const current = prev.elementTransforms?.[elementId] || { dx: 0, dy: 0, scale: 1 };
        const nextTransform: CreativeElementTransform = {
          dx: Math.max(-0.85, Math.min(0.85, patch.dx ?? current.dx)),
          dy: Math.max(-0.85, Math.min(0.85, patch.dy ?? current.dy)),
          scale: Math.max(0.4, Math.min(2.4, patch.scale ?? current.scale)),
        };
        return {
          ...prev,
          selectedElementId: elementId,
          elementTransforms: {
            ...(prev.elementTransforms || {}),
            [elementId]: nextTransform,
          },
        };
      });
    },
    []
  );

  const handleResetElementTransform = useCallback((elementId: CreativeDraggableElementId) => {
    setConfig((prev) => {
      if (!prev) return prev;
      const nextMap = { ...(prev.elementTransforms || {}) };
      delete nextMap[elementId];
      return {
        ...prev,
        elementTransforms: nextMap,
      };
    });
  }, []);

  const handleResetAllElementTransforms = useCallback(() => {
    setConfig((prev) =>
      prev
        ? {
            ...prev,
            elementTransforms: {},
            selectedElementId: null,
          }
        : prev
    );
  }, []);

  const handleResetPhotoAdjustment = (photoUrl: string) => {
    handleUpdatePhotoAdjustment(photoUrl, { ...DEFAULT_PHOTO_FRAME_ADJUSTMENT });
  };

  const handleApplyAdjustmentToAll = (adj: PhotoFrameAdjustment) => {
    const clean = sanitizePhotoAdjustment(adj);
    setConfig((prev) => {
      if (!prev) return prev;
      const nextMap: Record<string, PhotoFrameAdjustment> = { ...(prev.photoAdjustments || {}) };
      prev.selectedPhotoUrls.forEach((url) => {
        nextMap[url] = { ...clean };
      });
      return {
        ...prev,
        photoAdjustments: nextMap,
        photoZoom: clean.zoom,
        photoOffsetX: clean.offsetX,
        photoOffsetY: clean.offsetY,
      };
    });
    showToast('Enquadramento aplicado em todas as fotos selecionadas!', 'success');
  };

  const handleUploadImageFile = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'photo' | 'logo'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Envie um arquivo de imagem PNG, JPG ou WebP.', 'warning');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      showToast('Imagem muito grande. Use um arquivo de até 6 MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl.startsWith('data:image/')) return;
      if (target === 'logo') {
        setConfig((prev) => (prev ? { ...prev, brandLogoDataUrl: dataUrl } : prev));
        showToast('Logo da loja aplicada em todos os formatos!', 'success');
      } else {
        setCustomPhotos((prev) => [dataUrl, ...prev]);
        setConfig((prev) =>
          prev
            ? {
                ...prev,
                selectedPhotoUrls: [dataUrl, ...prev.selectedPhotoUrls].slice(0, 24),
              }
            : prev
        );
        showToast('Foto adicionada como capa do criativo!', 'success');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateWithAi = async () => {
    if (!activeTruck || !config || isGeneratingAi) return;
    setAiError(null);
    setIsGeneratingAi(true);

    const yearText =
      activeTruck.ano_fabricacao && activeTruck.ano_modelo
        ? `${activeTruck.ano_fabricacao}/${activeTruck.ano_modelo}`
        : String(activeTruck.ano_modelo || '');

    const res = await generateCreativeStudioPackWithAi({
      objective,
      title: activeTruck.titulo,
      brand: activeTruck.marca,
      model: activeTruck.modelo,
      yearText,
      priceText: config.priceText,
      fipeText: config.fipeCompareText || undefined,
      kmText:
        activeTruck.quilometragem > 0
          ? `${activeTruck.quilometragem.toLocaleString('pt-BR')} km`
          : undefined,
      traction: activeTruck.tracao || undefined,
      bodyType: activeTruck.carroceria || undefined,
      cityState: `${activeTruck.cidade}/${activeTruck.estado}`,
      description: activeTruck.descricao,
      whatsapp: config.whatsapp,
      brandName: config.brandName,
      listingUrl: config.listingUrl,
    });

    setIsGeneratingAi(false);

    if (res.error || !res.headline) {
      const msg = res.error || 'Não foi possível gerar os textos criativos com IA agora.';
      setAiError(msg);
      showToast(msg, 'error');
      return;
    }

    setConfig((prev) =>
      prev
        ? {
            ...prev,
            kicker: res.kicker || prev.kicker,
            headline: res.headline || prev.headline,
            subheadline: res.subheadline || prev.subheadline,
            specItems:
              res.specChips && res.specChips.length > 0 ? res.specChips : prev.specItems,
            ctaText: res.ctaText || prev.ctaText,
            reelsScenes:
              res.reelsScenes && res.reelsScenes.length > 0
                ? res.reelsScenes
                : prev.reelsScenes,
          }
        : prev
    );

    if (res.captions) {
      setCustomCaptions({
        whatsapp: res.captions.whatsapp || undefined,
        instagramFeed: res.captions.instagramFeed || undefined,
        reelsStatus: res.captions.reelsStatus || undefined,
      });
    }
    setAiGeneratedModel(res.model || 'motor-local');
    showToast(
      res.model === 'motor-local'
        ? 'Textos, roteiro do Reels e legendas gerados automaticamente!'
        : 'Arte, roteiro do Reels e legendas atualizados com sucesso!',
      'success'
    );
  };

  const handleDownloadActivePng = async () => {
    if (!activeTruck || !config) return;
    try {
      const { blob, width, height } = await exportCreativePngBlob(config, assets);
      const filename = buildCreativeFilename(activeTruck, config.format, 'png');
      triggerDownloadBlob(blob, filename);
      showToast(`Arte ${width}×${height} baixada (${filename})!`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao exportar arte PNG.', 'error');
    }
  };

  const handleCopyActivePng = async () => {
    if (!config) return;
    try {
      const { blob } = await exportCreativePngBlob(config, assets);
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof ClipboardItem !== 'undefined'
      ) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopiedKey('image');
        showToast('Arte copiada — cole direto no WhatsApp ou Instagram!', 'success');
        window.setTimeout(() => setCopiedKey((prev) => (prev === 'image' ? null : prev)), 2200);
        return;
      }
      showToast('Seu navegador não permite copiar PNG direto. Use "Baixar PNG".', 'warning');
    } catch {
      showToast('Não foi possível copiar a imagem. Use "Baixar PNG".', 'warning');
    }
  };

  const handleExportAllFourKit = async () => {
    if (!activeTruck || !config || isExportingKit) return;
    setIsExportingKit(true);
    try {
      for (const fmt of CREATIVE_FORMATS) {
        const { blob } = await exportCreativePngBlob(
          { ...config, format: fmt.id, showSafeZone: false },
          assets
        );
        const filename = buildCreativeFilename(activeTruck, fmt.id, 'png');
        triggerDownloadBlob(blob, filename);
        await new Promise((r) => window.setTimeout(r, 220));
      }
      showToast('Kit completo (9:16, 1:1, 4:5 e 16:9) baixado no mesmo padrão!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao exportar o kit completo.', 'error');
    } finally {
      setIsExportingKit(false);
    }
  };

  const handleExportReelsVideo = async () => {
    if (!activeTruck || !config || isExportingVideo) return;
    setIsPlayingReels(false);
    setIsExportingVideo(true);
    setVideoExportProgress(0);

    try {
      const result = await exportAnimatedReelsVideo(config, assets, (pct) => {
        setVideoExportProgress(pct);
      });
      const filename = buildCreativeFilename(activeTruck, 'status-reels', result.extension);
      triggerDownloadBlob(result.blob, filename);
      showToast(
        `Reels ${result.width}×${result.height} (${result.durationSec}s · .${result.extension.toUpperCase()}) exportado!`,
        'success'
      );
    } catch (err: any) {
      showToast(err?.message || 'Não foi possível exportar o vídeo Reels neste navegador.', 'error');
    } finally {
      setIsExportingVideo(false);
      setVideoExportProgress(0);
    }
  };

  const handleCopyCaption = async (channel: CaptionChannel) => {
    const text = effectiveCaptions[channel];
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(`caption-${channel}`);
      showToast('Legenda copiada — pronta para colar!', 'success');
      window.setTimeout(
        () => setCopiedKey((prev) => (prev === `caption-${channel}` ? null : prev)),
        2200
      );
    } catch {
      showToast('Selecione e copie o texto manualmente.', 'warning');
    }
  };

  const handleSelectTheme = (themeId: CreativeThemeId) => {
    const nextTheme = getThemeSpec(themeId);
    setConfig((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        theme: nextTheme.id,
        accentColor: nextTheme.defaultAccent,
        reelsPhotoMode: prev.selectedPhotoUrls.length >= 2 ? 'multi' : prev.reelsPhotoMode,
      };
    });
  };

  const handleCycleTheme = (delta: -1 | 1) => {
    if (!config) return;
    const currentIdx = CREATIVE_THEMES.findIndex((t) => t.id === config.theme);
    const validIdx = currentIdx >= 0 ? currentIdx : 0;
    const nextIdx = (validIdx + delta + CREATIVE_THEMES.length) % CREATIVE_THEMES.length;
    handleSelectTheme(CREATIVE_THEMES[nextIdx].id);
  };

  if (!activeTruck || !config) {
    return (
      <div className="site-container py-10">
        <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-10 text-center space-y-4 max-w-xl mx-auto">
          <ImageIcon className="w-10 h-10 text-slate-400 mx-auto" />
          <h1 className="text-xl font-black text-slate-900 dark:text-white">
            Nenhum anúncio disponível no estúdio
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Cadastre um anúncio ou sincronize seu catálogo para gerar artes de Status, Instagram e Reels.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/anunciar')}
              className="px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold cursor-pointer"
            >
              Publicar Primeiro Anúncio
            </button>
            <button
              type="button"
              onClick={() => navigate('/painel')}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              Voltar ao Painel
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isReelsActive = config.format === 'status-reels' && previewMode === 'reels';
  const activeCanvasPhotoIndex = isReelsActive
    ? reelsPlaybackState?.photoIndex ?? editingPhotoIndex
    : editingPhotoIndex;
  const activeCanvasPhotoUrl =
    config.selectedPhotoUrls[activeCanvasPhotoIndex] || config.selectedPhotoUrls[0] || '';

  return (
    <div className="site-container py-2.5 sm:py-3.5 space-y-3" data-testid="panel-creative-studio-page">
      {/* Top Header Bar */}
      <CreativeHeaderBar
        studioMode={studioMode}
        onSetStudioMode={(mode) => {
          setIsPlayingReels(false);
          setStudioMode(mode);
        }}
        isGeneratingAi={isGeneratingAi}
        onGenerateWithAi={() => void handleGenerateWithAi()}
        aiGeneratedModel={aiGeneratedModel}
        isExportingKit={isExportingKit}
        isLoadingAssets={isLoadingAssets}
        onExportAllFourKit={() => void handleExportAllFourKit()}
        aiError={aiError}
        onClearAiError={() => setAiError(null)}
        availableTrucksCount={studioTrucks.filter((t) => !t.vendido).length}
        onNavigateBack={() => navigate('/painel')}
      />

      {studioMode === 'feirao' ? (
        <FeiraoCarrosselPanel
          trucks={studioTrucks}
          brandName={config.brandName}
          whatsapp={config.whatsapp}
          catalogUrl={`${originUrl}/caminhoes`}
          activeTheme={config.theme}
          activeFormat={config.format}
          accentColor={config.accentColor}
          brandLogoDataUrl={config.brandLogoDataUrl}
          onChangeBrandLogo={(dataUrl) => handleUpdateConfig({ brandLogoDataUrl: dataUrl })}
          visibilityMode={config.visibilityMode || 'equilibrado'}
          photoEnhancement={config.photoEnhancement || 'showroom'}
          attentionBadge={config.attentionBadge || 'none'}
          showToast={showToast}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-start">
          {/* LEFT RAIL: Step 1 Vehicle + Step 2 Inspector */}
          <aside className="lg:col-span-5 bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl divide-y divide-slate-200 dark:divide-blue-500/20">
            {/* Step 1: Vehicle and photos */}
            <CreativeVehicleStep
              studioTrucks={studioTrucks}
              filteredTrucks={filteredTrucks}
              activeTruck={activeTruck}
              searchQuery={searchQuery}
              config={config}
              allTruckPhotos={allTruckPhotos}
              onSearchChange={setSearchQuery}
              onSelectTruck={setSelectedTruckId}
              onUploadImageFile={handleUploadImageFile}
              onSetSinglePhotoMode={handleSetSinglePhotoArtMode}
              onSetMultiPhotoMode={handleSetMultiPhotoArtMode}
              onSelectAllPhotos={handleSelectAllPhotos}
              onRestoreBrandLogo={() => handleUpdateConfig({ brandLogoDataUrl: undefined })}
              onSelectSinglePhoto={handleSelectSinglePhoto}
              onTogglePhotoSelection={handleTogglePhotoSelection}
              onPromoteHeroPhoto={handlePromoteHeroPhoto}
            />

            {/* Step 2: 4-Tab Inspector */}
            <div className="p-3 sm:p-3.5 space-y-2.5">
              <div
                role="tablist"
                aria-label="Etapas de edição do criativo"
                className="grid grid-cols-4 gap-1 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-xl border border-slate-200 dark:border-blue-500/20"
              >
                {(
                  [
                    { id: 'visual', label: 'Visual', icon: Palette },
                    { id: 'reels', label: 'Reels', icon: Film },
                    { id: 'textos', label: 'Textos', icon: TypeIcon },
                    { id: 'legendas', label: 'Legendas', icon: MessageCircle },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = inspectorTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      data-testid={`studio-inspector-tab-${tab.id}`}
                      aria-selected={active}
                      onClick={() => {
                        setInspectorTab(tab.id);
                        if (tab.id === 'reels') {
                          setConfig((prev) =>
                            prev && prev.format !== 'status-reels'
                              ? { ...prev, format: 'status-reels' }
                              : prev
                          );
                          setPreviewMode('reels');
                        }
                      }}
                      className={`py-1.5 px-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-white dark:bg-[#13254d] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {inspectorTab === 'visual' && (
                <CreativeVisualTab
                  config={config}
                  showAllCanvasTextEditors={showAllCanvasTextEditors}
                  onSelectTheme={handleSelectTheme}
                  onUpdateConfig={handleUpdateConfig}
                  onSetSinglePhotoArtMode={handleSetSinglePhotoArtMode}
                  onSetMultiPhotoArtMode={handleSetMultiPhotoArtMode}
                  onToggleShowAllCanvasTextEditors={() =>
                    setShowAllCanvasTextEditors((prev) => !prev)
                  }
                  onSelectCanvasElement={setSelectedCanvasElement}
                />
              )}

              {inspectorTab === 'reels' && (
                <CreativeReelsTab
                  config={config}
                  allTruckPhotos={allTruckPhotos}
                  reelsPlaybackState={reelsPlaybackState}
                  draggedPhotoIdx={draggedPhotoIdx}
                  dragOverPhotoIdx={dragOverPhotoIdx}
                  onUpdateConfig={handleUpdateConfig}
                  onSetPreviewMode={setPreviewMode}
                  onResetReelsProgress={() => setReelsPreviewProgress(0)}
                  onStartPlayReels={() => setIsPlayingReels(true)}
                  onJumpToReelsSlide={handleJumpToReelsSlide}
                  onMovePhotoOrder={handleMovePhotoOrder}
                  onTogglePhotoSelection={handleTogglePhotoSelection}
                  onSelectSinglePhoto={handleSelectSinglePhoto}
                  onReorderPhotosDragDrop={handleReorderPhotosDragDrop}
                  onSetDraggedPhotoIdx={setDraggedPhotoIdx}
                  onSetDragOverPhotoIdx={setDragOverPhotoIdx}
                  onSwitchToTextosTab={() => setInspectorTab('textos')}
                />
              )}

              {inspectorTab === 'textos' && (
                <CreativeTextosTab
                  config={config}
                  objective={objective}
                  isGeneratingAi={isGeneratingAi}
                  onUpdateConfig={handleUpdateConfig}
                  onSetObjective={setObjective}
                  onGenerateWithAi={handleGenerateWithAi}
                  onResetToDefaults={() => {
                    const reset = buildDefaultCreativeConfig(activeTruck, {
                      brandName: config.brandName,
                      fallbackPhone: siteSettings.phone,
                      baseUrl: originUrl,
                      objective,
                    });
                    handleUpdateConfig({
                      kicker: reset.kicker,
                      headline: reset.headline,
                      subheadline: reset.subheadline,
                      specItems: reset.specItems,
                      ctaText: reset.ctaText,
                      reelsScenes: reset.reelsScenes,
                    });
                    setCustomCaptions({});
                    setAiGeneratedModel(null);
                  }}
                />
              )}

              {inspectorTab === 'legendas' && (
                <CreativeLegendasTab
                  captionChannel={captionChannel}
                  effectiveCaptions={effectiveCaptions}
                  copiedKey={copiedKey}
                  onSelectChannel={setCaptionChannel}
                  onUpdateCustomCaption={(channel, text) =>
                    setCustomCaptions((prev) => ({ ...prev, [channel]: text }))
                  }
                  onCopyCaption={handleCopyCaption}
                />
              )}
            </div>
          </aside>

          {/* RIGHT RAIL: Sticky Canvas Stage + Format Strip */}
          <section className="lg:col-span-7 lg:sticky lg:top-4 space-y-4">
            <CreativeStageCanvas
              canvasRef={stageCanvasRef}
              config={config}
              previewMode={previewMode}
              isLoadingAssets={isLoadingAssets}
              isPlayingReels={isPlayingReels}
              reelsPreviewProgress={reelsPreviewProgress}
              reelsPlaybackState={reelsPlaybackState}
              dragTargetMode={dragTargetMode}
              selectedCanvasElement={selectedCanvasElement}
              activeCanvasPhotoUrl={activeCanvasPhotoUrl}
              activeCanvasPhotoIndex={activeCanvasPhotoIndex}
              isExportingVideo={isExportingVideo}
              videoExportProgress={videoExportProgress}
              copiedKey={copiedKey}
              onSelectFormat={(fmtId) => {
                setIsPlayingReels(false);
                if (fmtId !== 'status-reels') setPreviewMode('static');
                handleUpdateConfig({ format: fmtId });
              }}
              onSetPreviewMode={setPreviewMode}
              onCycleTheme={handleCycleTheme}
              onToggleSafeZone={() =>
                handleUpdateConfig({ showSafeZone: !config.showSafeZone })
              }
              onSelectCanvasElement={(elId) => {
                setSelectedCanvasElement(elId);
                handleUpdateConfig({ selectedElementId: elId });
              }}
              onSetDragTargetMode={setDragTargetMode}
              onUpdateElementTransform={handleUpdateElementTransform}
              onResetElementTransform={handleResetElementTransform}
              onResetAllElementTransforms={handleResetAllElementTransforms}
              onSelectEditingPhoto={handleSelectEditingPhoto}
              onUpdatePhotoAdjustment={handleUpdatePhotoAdjustment}
              onResetPhotoAdjustment={handleResetPhotoAdjustment}
              onApplyAdjustmentToAll={handleApplyAdjustmentToAll}
              onStepReelsSlide={handleStepReelsSlide}
              onTogglePlayReels={() =>
                setIsPlayingReels((prev) => {
                  if (prev) {
                    setReelsPreviewProgress(reelsProgressRef.current);
                    renderMainStageRef.current(reelsProgressRef.current);
                  }
                  return !prev;
                })
              }
              onScrubReelsProgress={(prog) => {
                setIsPlayingReels(false);
                reelsProgressRef.current = prog;
                setReelsPreviewProgress(prog);
                renderMainStage(prog);
              }}
              onDownloadActivePng={() => void handleDownloadActivePng()}
              onCopyActivePng={() => void handleCopyActivePng()}
              onExportReelsVideo={() => void handleExportReelsVideo()}
            />

            <CreativeFormatStrip
              config={config}
              miniCanvasRefs={miniCanvasRefs}
              onSelectFormat={(fmtId) => {
                setIsPlayingReels(false);
                if (fmtId !== 'status-reels') setPreviewMode('static');
                handleUpdateConfig({ format: fmtId });
              }}
            />
          </section>
        </div>
      )}
    </div>
  );
};
