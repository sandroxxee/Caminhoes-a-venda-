import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import type { TruckItem } from '../../types';
import { generateCreativeStudioPackWithAi } from '../../services/geminiService';
import {
  CREATIVE_FORMATS,
  type CreativeAiCaptions,
  type CreativeDraggableElementId,
  type CreativeElementTransform,
  type CreativeFormatId,
  type CreativeStudioConfig,
  type CreativeThemeId,
  buildCreativeFilename,
  buildLocalCreativeCaptions,
  computeReelsPlaybackState,
  drawCreativeFrame,
  exportAnimatedReelsVideo,
  exportCreativePngBlob,
  getFormatSpec,
  preloadCreativeAssets,
} from '../../utils/socialCreativeStudio';
import {
  DEFAULT_PHOTO_FRAME_ADJUSTMENT,
  type PhotoFrameAdjustment,
} from '../../creative/truckVisibilityEnhance';
import {
  aiCreativePackCache,
  buildAiPromptCacheKey,
} from '../../utils/creativeRenderCache';
import {
  compressImageFileToDataUrl,
  compressTransparentImageFileToDataUrl,
} from '../../utils/memoryOptimization';
import { triggerDownloadBlob, type CaptionChannel } from './CreativeTypes';
import {
  createInitialCreativeStudioState,
  creativeStudioReducer,
} from './creativeStudioStore';

export function useCreativeStudioController() {
  const { trucks, currentUser, siteSettings, navigate, showToast } = useApp();

  // Prioritize user's own listings if present, otherwise full live catalog
  const studioTrucks = useMemo(() => {
    const owned = currentUser ? trucks.filter((t) => t.user_id === currentUser.id) : [];
    return owned.length > 0
      ? [...owned, ...trucks.filter((t) => t.user_id !== currentUser?.id)]
      : trucks;
  }, [trucks, currentUser]);

  const initialTruckId = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('truckId') || '';
  }, []);

  const originUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://caminhoesavenda.com';

  const defaultBrandName = currentUser?.empresa_nome || 'Caminhões à Venda';
  const fallbackPhone = currentUser?.whatsapp || currentUser?.telefone || siteSettings.phone;

  const [state, dispatch] = useReducer(creativeStudioReducer, undefined, () => {
    const resolvedId =
      initialTruckId && studioTrucks.some((t) => t.id === initialTruckId)
        ? initialTruckId
        : studioTrucks[0]?.id || '';
    const initialTruck = studioTrucks.find((t) => t.id === resolvedId) || studioTrucks[0] || null;
    return createInitialCreativeStudioState({
      initialTruck,
      selectedTruckId: resolvedId,
      brandName: defaultBrandName,
      fallbackPhone,
      baseUrl: originUrl,
    });
  });

  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const miniCanvasRefs = useRef<Partial<Record<CreativeFormatId, HTMLCanvasElement | null>>>({});
  const prevTruckIdRef = useRef<string>(state.selectedTruckId);
  const reelsProgressRef = useRef<number>(state.reelsPreviewProgress);

  useEffect(() => {
    reelsProgressRef.current = state.reelsPreviewProgress;
  }, [state.reelsPreviewProgress]);

  // Keep selected truck synchronized when live catalog finishes loading
  useEffect(() => {
    if (studioTrucks.length === 0) return;
    if (initialTruckId && studioTrucks.some((t) => t.id === initialTruckId)) {
      if (state.selectedTruckId !== initialTruckId) {
        dispatch({ type: 'SELECT_TRUCK', truckId: initialTruckId });
      }
      return;
    }
    if (!state.selectedTruckId || !studioTrucks.some((t) => t.id === state.selectedTruckId)) {
      dispatch({ type: 'SELECT_TRUCK', truckId: studioTrucks[0].id });
    }
  }, [studioTrucks, initialTruckId, state.selectedTruckId]);

  const filteredTrucks = useMemo(() => {
    const q = state.searchQuery.trim().toLowerCase();
    if (!q) return studioTrucks;
    return studioTrucks.filter((t) =>
      `${t.titulo} ${t.marca} ${t.modelo} ${t.cidade} ${t.estado}`.toLowerCase().includes(q)
    );
  }, [studioTrucks, state.searchQuery]);

  useEffect(() => {
    if (
      state.searchQuery.trim() &&
      filteredTrucks.length > 0 &&
      !filteredTrucks.some((t) => t.id === state.selectedTruckId)
    ) {
      dispatch({ type: 'SELECT_TRUCK', truckId: filteredTrucks[0].id });
    }
  }, [state.searchQuery, filteredTrucks, state.selectedTruckId]);

  const activeTruck: TruckItem | null = useMemo(
    () => studioTrucks.find((t) => t.id === state.selectedTruckId) || studioTrucks[0] || null,
    [studioTrucks, state.selectedTruckId]
  );

  // Sync creative config when switching vehicle while preserving active Minimalist Premium identity
  useEffect(() => {
    if (!activeTruck) {
      if (state.config !== null) {
        dispatch({
          type: 'SYNC_TRUCK_CONFIG',
          truck: null,
          brandName: defaultBrandName,
          fallbackPhone,
          baseUrl: originUrl,
        });
      }
      return;
    }
    if (prevTruckIdRef.current === activeTruck.id && state.config) return;
    prevTruckIdRef.current = activeTruck.id;
    dispatch({
      type: 'SYNC_TRUCK_CONFIG',
      truck: activeTruck,
      brandName: defaultBrandName,
      fallbackPhone,
      baseUrl: originUrl,
    });
  }, [activeTruck, defaultBrandName, fallbackPhone, originUrl, state.config]);

  // Preload photos, logo, sticker, and QR image whenever their URLs change
  const photoUrlsKey = state.config?.selectedPhotoUrls.join('|') || '';
  useEffect(() => {
    if (!state.config) return;
    let cancelled = false;
    dispatch({ type: 'SET_ASSETS_LOADING', loading: true });

    preloadCreativeAssets(state.config)
      .then((loaded) => {
        if (!cancelled) {
          dispatch({ type: 'SET_ASSETS', assets: loaded });
        }
      })
      .catch(() => {
        if (!cancelled) {
          dispatch({ type: 'SET_ASSETS_LOADING', loading: false });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    photoUrlsKey,
    state.config?.brandLogoDataUrl,
    state.config?.customBrandIconDataUrl,
    state.config?.customStickerDataUrl,
    state.config?.showQrCode,
    state.config?.listingUrl,
  ]);

  const allTruckPhotos = useMemo(() => {
    const base = (activeTruck?.imagens || [])
      .map((img) => img.image_url)
      .filter((u): u is string => Boolean(u && u.trim()));
    return Array.from(new Set([...state.customPhotos, ...base]));
  }, [activeTruck, state.customPhotos]);

  // Main preview canvas renderer
  const renderMainStage = useCallback(
    (progressOverride?: number) => {
      const canvas = stageCanvasRef.current;
      const cfg = state.config;
      if (!canvas || !cfg) return;

      const spec = getFormatSpec(cfg.format);
      const isReelsMode = cfg.format === 'status-reels' && state.previewMode === 'reels';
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
        const p = progressOverride ?? state.reelsPreviewProgress;
        const playback = computeReelsPlaybackState(
          p,
          cfg,
          Math.max(state.assets.photos.length, cfg.selectedPhotoUrls.length)
        );
        drawCreativeFrame(ctx, w, h, cfg, state.assets, {
          ...playback,
          drawSafeZoneGuide: cfg.showSafeZone,
        });
      } else {
        drawCreativeFrame(
          ctx,
          w,
          h,
          cfg,
          state.assets,
          cfg.showSafeZone && cfg.format === 'status-reels'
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
    [state.config, state.assets, state.previewMode, state.reelsPreviewProgress]
  );

  const renderMainStageRef = useRef(renderMainStage);
  useEffect(() => {
    renderMainStageRef.current = renderMainStage;
  }, [renderMainStage]);

  useEffect(() => {
    renderMainStage();
  }, [renderMainStage]);

  // Re-draw once web fonts finish loading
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

  // Live Reels preview playback loop
  useEffect(() => {
    const cfg = state.config;
    if (
      !state.isPlayingReels ||
      !cfg ||
      cfg.format !== 'status-reels' ||
      state.previewMode !== 'reels'
    ) {
      return;
    }
    let rafId = 0;
    const durationMs = Math.max(1000, cfg.reelsDurationSec * 1000);
    const slideCount = Math.max(
      1,
      cfg.reelsPhotoMode === 'single' ? 1 : cfg.selectedPhotoUrls.length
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
        dispatch({ type: 'SET_REELS_PROGRESS', progress: nextProgress });
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    state.isPlayingReels,
    state.config?.reelsDurationSec,
    state.config?.reelsPhotoMode,
    state.config?.selectedPhotoUrls.length,
    state.config?.format,
    state.previewMode,
  ]);

  // Debounced + idle rendering of the 4-format strip thumbnails
  useEffect(() => {
    const cfg = state.config;
    if (!cfg || state.studioMode !== 'individual' || state.isPlayingReels) return;
    let cancelled = false;
    let idleCancel: (() => void) | null = null;

    const renderMinis = () => {
      if (cancelled) return;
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
        drawCreativeFrame(
          ctx,
          w,
          h,
          { ...cfg, format: fmt.id, showSafeZone: false },
          state.assets
        );
      });
    };

    const scheduleIdleRender = () => {
      const w =
        typeof window !== 'undefined'
          ? (window as Window & {
              requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
              cancelIdleCallback?: (id: number) => void;
            })
          : null;
      if (w?.requestIdleCallback) {
        const id = w.requestIdleCallback(renderMinis, { timeout: 350 });
        idleCancel = () => w.cancelIdleCallback?.(id);
      } else {
        const t = window.setTimeout(renderMinis, 0);
        idleCancel = () => window.clearTimeout(t);
      }
    };

    const debounceTimer = window.setTimeout(scheduleIdleRender, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(debounceTimer);
      idleCancel?.();
    };
  }, [state.config, state.assets, state.studioMode, state.isPlayingReels]);

  const effectiveCaptions = useMemo<CreativeAiCaptions>(() => {
    if (!activeTruck || !state.config) {
      return { whatsapp: '', instagramFeed: '', reelsStatus: '' };
    }
    const base = buildLocalCreativeCaptions(activeTruck, state.config);
    return {
      whatsapp: state.customCaptions.whatsapp ?? base.whatsapp,
      instagramFeed: state.customCaptions.instagramFeed ?? base.instagramFeed,
      reelsStatus: state.customCaptions.reelsStatus ?? base.reelsStatus,
    };
  }, [activeTruck, state.config, state.customCaptions]);

  const reelsPlaybackState = useMemo(() => {
    if (!state.config) return null;
    return computeReelsPlaybackState(
      state.reelsPreviewProgress,
      state.config,
      Math.max(state.assets.photos.length, state.config.selectedPhotoUrls.length)
    );
  }, [state.config, state.reelsPreviewProgress, state.assets.photos.length]);

  // Action handlers backed by the single centralized store
  const handleUpdateConfig = useCallback((patch: Partial<CreativeStudioConfig>) => {
    dispatch({ type: 'PATCH_CONFIG', patch });
  }, []);

  const handleSelectTheme = useCallback((themeId: CreativeThemeId) => {
    dispatch({ type: 'SELECT_THEME', themeId });
  }, []);

  const handleCycleTheme = useCallback((delta: -1 | 1) => {
    dispatch({ type: 'CYCLE_THEME', delta });
  }, []);

  const handleSelectFormat = useCallback((formatId: CreativeFormatId) => {
    dispatch({ type: 'SELECT_FORMAT', formatId });
  }, []);

  const handleTogglePhotoSelection = useCallback(
    (url: string) => {
      const cfg = state.config;
      if (!cfg) return;
      const exists = cfg.selectedPhotoUrls.includes(url);
      if (exists && cfg.selectedPhotoUrls.length <= 1) {
        showToast('Mantenha pelo menos 1 foto selecionada.', 'warning');
        return;
      }
      if (!exists && cfg.selectedPhotoUrls.length >= 24) {
        showToast('Limite de fotos por sequência atingido.', 'warning');
        return;
      }
      dispatch({ type: 'TOGGLE_PHOTO_SELECTION', url });
    },
    [state.config, showToast]
  );

  const handleSetSinglePhotoArtMode = useCallback(() => {
    dispatch({ type: 'SET_SINGLE_PHOTO_MODE', fallbackPhotoUrl: allTruckPhotos[0] });
  }, [allTruckPhotos]);

  const handleSetMultiPhotoArtMode = useCallback(() => {
    if (allTruckPhotos.length < 2) {
      showToast('Este veículo tem apenas 1 foto. Envie +1 foto para ativar o Mosaico.', 'info');
      return;
    }
    dispatch({ type: 'SET_MULTI_PHOTO_MODE', allTruckPhotos });
  }, [allTruckPhotos, showToast]);

  const handleSelectAllPhotos = useCallback(() => {
    dispatch({ type: 'SELECT_ALL_PHOTOS', allTruckPhotos });
  }, [allTruckPhotos]);

  const handleJumpToReelsSlide = useCallback(
    (slideIndex: number) => {
      if (!reelsPlaybackState) return;
      const count = Math.max(1, reelsPlaybackState.slideCount);
      const clamped = Math.max(0, Math.min(count - 1, slideIndex));
      const nextProgress = count === 1 ? 0 : (clamped + 0.08) / count;
      dispatch({ type: 'SET_REELS_PROGRESS', progress: nextProgress, stopPlayback: true });
      renderMainStage(nextProgress);
      if (state.config && clamped < state.config.selectedPhotoUrls.length) {
        dispatch({ type: 'SET_EDITING_PHOTO_INDEX', index: clamped });
      }
    },
    [reelsPlaybackState, renderMainStage, state.config]
  );

  const handleStepReelsSlide = useCallback(
    (delta: -1 | 1) => {
      if (!reelsPlaybackState) return;
      const count = Math.max(1, reelsPlaybackState.slideCount);
      const nextIdx = (reelsPlaybackState.slideIndex + delta + count) % count;
      handleJumpToReelsSlide(nextIdx);
    },
    [reelsPlaybackState, handleJumpToReelsSlide]
  );

  const handleSelectEditingPhoto = useCallback(
    (idx: number) => {
      const cfg = state.config;
      if (!cfg || cfg.selectedPhotoUrls.length === 0) return;
      const clamped = Math.max(0, Math.min(cfg.selectedPhotoUrls.length - 1, idx));
      dispatch({ type: 'SET_EDITING_PHOTO_INDEX', index: clamped });
      if (cfg.format === 'status-reels' && state.previewMode === 'reels') {
        const slideCount = Math.max(
          1,
          reelsPlaybackState?.slideCount || cfg.selectedPhotoUrls.length
        );
        const targetSlide = Math.min(slideCount - 1, clamped);
        const nextProgress = slideCount === 1 ? 0 : (targetSlide + 0.35) / slideCount;
        dispatch({ type: 'SET_REELS_PROGRESS', progress: nextProgress, stopPlayback: true });
        renderMainStage(nextProgress);
      }
    },
    [state.config, state.previewMode, reelsPlaybackState, renderMainStage]
  );

  const handleUpdatePhotoAdjustment = useCallback(
    (photoUrl: string, patch: Partial<PhotoFrameAdjustment>) => {
      dispatch({ type: 'UPDATE_PHOTO_ADJUSTMENT', photoUrl, patch });
    },
    []
  );

  const handleResetPhotoAdjustment = useCallback((photoUrl: string) => {
    dispatch({
      type: 'UPDATE_PHOTO_ADJUSTMENT',
      photoUrl,
      patch: { ...DEFAULT_PHOTO_FRAME_ADJUSTMENT },
    });
  }, []);

  const handleApplyAdjustmentToAll = useCallback(
    (adjustment: PhotoFrameAdjustment) => {
      dispatch({ type: 'APPLY_ADJUSTMENT_TO_ALL', adjustment });
      showToast('Enquadramento aplicado em todas as fotos selecionadas!', 'success');
    },
    [showToast]
  );

  const handleUpdateElementTransform = useCallback(
    (elementId: CreativeDraggableElementId, patch: Partial<CreativeElementTransform>) => {
      dispatch({ type: 'UPDATE_ELEMENT_TRANSFORM', elementId, patch });
    },
    []
  );

  const handleResetElementTransform = useCallback((elementId: CreativeDraggableElementId) => {
    dispatch({ type: 'RESET_ELEMENT_TRANSFORM', elementId });
  }, []);

  const handleResetAllElementTransforms = useCallback(() => {
    dispatch({ type: 'RESET_ALL_ELEMENT_TRANSFORMS' });
  }, []);

  const handleUploadImageFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>, target: 'photo' | 'logo') => {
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

      const compressed =
        target === 'logo'
          ? await compressTransparentImageFileToDataUrl(file, 720)
          : await compressImageFileToDataUrl(file, 1600, 0.88);

      if (!compressed || !compressed.startsWith('data:image/')) {
        showToast('Não foi possível otimizar esta imagem. Tente outro arquivo PNG/JPG.', 'warning');
        return;
      }

      if (target === 'logo') {
        dispatch({ type: 'SET_BRAND_LOGO', dataUrl: compressed });
        showToast('Logo da loja otimizada e aplicada em todos os formatos!', 'success');
      } else {
        dispatch({ type: 'ADD_CUSTOM_PHOTO', dataUrl: compressed });
        showToast('Foto otimizada e adicionada como capa do criativo!', 'success');
      }
    },
    [showToast]
  );

  const handleGenerateWithAi = useCallback(
    async (forceRefresh = false) => {
      const cfg = state.config;
      if (!activeTruck || !cfg || state.isGeneratingAi) return;

      const cacheKey = buildAiPromptCacheKey({
        truckId: activeTruck.id,
        objective: state.objective,
        brandName: cfg.brandName,
        priceText: cfg.priceText,
        whatsapp: cfg.whatsapp,
      });

      if (!forceRefresh) {
        const cached = aiCreativePackCache.get(cacheKey);
        if (cached && cached.headline) {
          dispatch({ type: 'AI_APPLY_PACK', pack: cached });
          showToast(
            'Textos e roteiro restaurados do cache instantâneo (sem nova chamada à API)!',
            'success'
          );
          return;
        }
      }

      dispatch({ type: 'AI_START' });

      const yearText =
        activeTruck.ano_fabricacao && activeTruck.ano_modelo
          ? `${activeTruck.ano_fabricacao}/${activeTruck.ano_modelo}`
          : String(activeTruck.ano_modelo || '');

      const res = await generateCreativeStudioPackWithAi({
        objective: state.objective,
        title: activeTruck.titulo,
        brand: activeTruck.marca,
        model: activeTruck.modelo,
        yearText,
        priceText: cfg.priceText,
        fipeText: cfg.fipeCompareText || undefined,
        kmText:
          activeTruck.quilometragem > 0
            ? `${activeTruck.quilometragem.toLocaleString('pt-BR')} km`
            : undefined,
        traction: activeTruck.tracao || undefined,
        bodyType: activeTruck.carroceria || undefined,
        cityState: `${activeTruck.cidade}/${activeTruck.estado}`,
        description: activeTruck.descricao,
        whatsapp: cfg.whatsapp,
        brandName: cfg.brandName,
        listingUrl: cfg.listingUrl,
      });

      if (res.error || !res.headline) {
        const msg = res.error || 'Não foi possível gerar os textos criativos agora.';
        dispatch({ type: 'AI_ERROR', error: msg });
        showToast(msg, 'error');
        return;
      }

      aiCreativePackCache.set(cacheKey, {
        kicker: res.kicker,
        headline: res.headline,
        subheadline: res.subheadline,
        specChips: res.specChips,
        ctaText: res.ctaText,
        reelsScenes: res.reelsScenes,
        captions: res.captions,
        model: res.model,
      });
      dispatch({ type: 'AI_APPLY_PACK', pack: res });
      showToast(
        res.model === 'motor-local'
          ? 'Textos, roteiro do Reels e legendas gerados automaticamente!'
          : 'Arte, roteiro do Reels e legendas atualizados com sucesso!',
        'success'
      );
    },
    [activeTruck, state.config, state.isGeneratingAi, state.objective, showToast]
  );

  const handleDownloadActivePng = useCallback(async () => {
    if (!activeTruck || !state.config) return;
    try {
      const { blob, width, height } = await exportCreativePngBlob(state.config, state.assets);
      const filename = buildCreativeFilename(activeTruck, state.config.format, 'png');
      triggerDownloadBlob(blob, filename);
      showToast(`Arte ${width}×${height} baixada (${filename})!`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao exportar arte PNG.', 'error');
    }
  }, [activeTruck, state.config, state.assets, showToast]);

  const handleCopyActivePng = useCallback(async () => {
    if (!state.config) return;
    try {
      const { blob } = await exportCreativePngBlob(state.config, state.assets);
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof ClipboardItem !== 'undefined'
      ) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        dispatch({ type: 'SET_COPIED_KEY', key: 'image' });
        showToast('Arte copiada — cole direto no WhatsApp ou Instagram!', 'success');
        window.setTimeout(() => dispatch({ type: 'SET_COPIED_KEY', key: null }), 2200);
        return;
      }
      showToast('Seu navegador não permite copiar PNG direto. Use "Baixar PNG".', 'warning');
    } catch {
      showToast('Não foi possível copiar a imagem. Use "Baixar PNG".', 'warning');
    }
  }, [state.config, state.assets, showToast]);

  const handleExportAllFourKit = useCallback(async () => {
    if (!activeTruck || !state.config || state.isExportingKit) return;
    dispatch({ type: 'SET_EXPORTING_KIT', exporting: true });
    try {
      for (const fmt of CREATIVE_FORMATS) {
        const { blob } = await exportCreativePngBlob(
          { ...state.config, format: fmt.id, showSafeZone: false },
          state.assets
        );
        const filename = buildCreativeFilename(activeTruck, fmt.id, 'png');
        triggerDownloadBlob(blob, filename);
        await new Promise((r) => window.setTimeout(r, 220));
      }
      showToast('Kit completo (9:16, 1:1, 4:5 e 16:9) baixado no mesmo padrão!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao exportar o kit completo.', 'error');
    } finally {
      dispatch({ type: 'SET_EXPORTING_KIT', exporting: false });
    }
  }, [activeTruck, state.config, state.assets, state.isExportingKit, showToast]);

  const handleExportReelsVideo = useCallback(async () => {
    if (!activeTruck || !state.config || state.isExportingVideo) return;
    dispatch({ type: 'SET_EXPORTING_VIDEO', exporting: true, progress: 0 });
    try {
      const result = await exportAnimatedReelsVideo(state.config, state.assets, (pct) => {
        dispatch({ type: 'SET_VIDEO_EXPORT_PROGRESS', progress: pct });
      });
      const filename = buildCreativeFilename(activeTruck, 'status-reels', result.extension);
      triggerDownloadBlob(result.blob, filename);
      showToast(
        `Reels ${result.width}×${result.height} (${result.durationSec}s · .${result.extension.toUpperCase()}) exportado!`,
        'success'
      );
    } catch (err: any) {
      showToast(
        err?.message || 'Não foi possível exportar o vídeo Reels neste navegador.',
        'error'
      );
    } finally {
      dispatch({ type: 'SET_EXPORTING_VIDEO', exporting: false, progress: 0 });
    }
  }, [activeTruck, state.config, state.assets, state.isExportingVideo, showToast]);

  const handleCopyCaption = useCallback(
    async (channel: CaptionChannel) => {
      const text = effectiveCaptions[channel];
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        dispatch({ type: 'SET_COPIED_KEY', key: `caption-${channel}` });
        showToast('Legenda copiada — pronta para colar!', 'success');
        window.setTimeout(() => dispatch({ type: 'SET_COPIED_KEY', key: null }), 2200);
      } catch {
        showToast('Selecione e copie o texto manualmente.', 'warning');
      }
    },
    [effectiveCaptions, showToast]
  );

  const handleTogglePlayReels = useCallback(() => {
    if (state.isPlayingReels) {
      dispatch({
        type: 'SET_REELS_PROGRESS',
        progress: reelsProgressRef.current,
        stopPlayback: true,
      });
      renderMainStageRef.current(reelsProgressRef.current);
    } else {
      dispatch({ type: 'SET_PLAYING_REELS', playing: true });
    }
  }, [state.isPlayingReels]);

  const handleScrubReelsProgress = useCallback(
    (progress: number) => {
      reelsProgressRef.current = progress;
      dispatch({ type: 'SET_REELS_PROGRESS', progress, stopPlayback: true });
      renderMainStage(progress);
    },
    [renderMainStage]
  );

  const handleResetTextsToDefault = useCallback(() => {
    if (!activeTruck) return;
    dispatch({
      type: 'RESET_TEXTS_TO_DEFAULT',
      truck: activeTruck,
      fallbackPhone: siteSettings.phone,
      baseUrl: originUrl,
    });
  }, [activeTruck, siteSettings.phone, originUrl]);

  const isReelsActive =
    state.config?.format === 'status-reels' && state.previewMode === 'reels';
  const activeCanvasPhotoIndex = isReelsActive
    ? reelsPlaybackState?.photoIndex ?? state.editingPhotoIndex
    : state.editingPhotoIndex;
  const activeCanvasPhotoUrl =
    state.config?.selectedPhotoUrls[activeCanvasPhotoIndex] ||
    state.config?.selectedPhotoUrls[0] ||
    '';

  return {
    state,
    dispatch,
    studioTrucks,
    filteredTrucks,
    activeTruck,
    allTruckPhotos,
    originUrl,
    navigate,
    showToast,
    stageCanvasRef,
    miniCanvasRefs,
    effectiveCaptions,
    reelsPlaybackState,
    activeCanvasPhotoIndex,
    activeCanvasPhotoUrl,
    handlers: {
      handleUpdateConfig,
      handleSelectTheme,
      handleCycleTheme,
      handleSelectFormat,
      handleTogglePhotoSelection,
      handleSetSinglePhotoArtMode,
      handleSetMultiPhotoArtMode,
      handleSelectAllPhotos,
      handleJumpToReelsSlide,
      handleStepReelsSlide,
      handleSelectEditingPhoto,
      handleUpdatePhotoAdjustment,
      handleResetPhotoAdjustment,
      handleApplyAdjustmentToAll,
      handleUpdateElementTransform,
      handleResetElementTransform,
      handleResetAllElementTransforms,
      handleUploadImageFile,
      handleGenerateWithAi,
      handleDownloadActivePng,
      handleCopyActivePng,
      handleExportAllFourKit,
      handleExportReelsVideo,
      handleCopyCaption,
      handleTogglePlayReels,
      handleScrubReelsProgress,
      handleResetTextsToDefault,
    },
  };
}
