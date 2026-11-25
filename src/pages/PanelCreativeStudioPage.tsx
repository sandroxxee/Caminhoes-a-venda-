import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import {
  ArrowLeft,
  Sparkles,
  Download,
  Copy,
  Check,
  Play,
  Pause,
  Film,
  Image as ImageIcon,
  Layers,
  Palette,
  Type as TypeIcon,
  MessageCircle,
  Smartphone,
  Square,
  RectangleVertical,
  Monitor,
  Upload,
  Star,
  Search,
  RefreshCw,
  AlertTriangle,
  ExternalLink,
  ShieldCheck,
  RotateCcw,
  X,
  ChevronLeft,
  ChevronRight,
  SkipBack,
  SkipForward,
  Plus,
  Images,
  SlidersHorizontal,
  GripVertical,
  Grid2x2,
} from 'lucide-react';
import type { TruckItem } from '../types';
import { formatBRL } from '../utils/massBroadcast';
import { buildWhatsAppShareUrl } from '../utils/smartShare';
import { generateCreativeStudioPackWithAi } from '../services/geminiService';
import {
  CREATIVE_FORMATS,
  CREATIVE_THEMES,
  CREATIVE_ACCENT_SWATCHES,
  CREATIVE_OBJECTIVES,
  MAX_CREATIVE_PHOTOS,
  REELS_TRANSITIONS,
  REELS_MOTIONS,
  REELS_TEXT_ANIMS,
  REELS_QUALITIES,
  REELS_DURATIONS,
  type CreativeFormatId,
  type CreativeThemeId,
  type CreativeObjectiveId,
  type CreativeStudioConfig,
  type CreativeAiCaptions,
  type CreativeRenderAssets,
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
} from '../utils/socialCreativeStudio';
import { TruckVisibilityControls } from '../components/creative/TruckVisibilityControls';
import { FeiraoCarrosselPanel } from '../components/creative/FeiraoCarrosselPanel';

type InspectorTab = 'visual' | 'textos' | 'legendas';
type CaptionChannel = 'whatsapp' | 'instagramFeed' | 'reelsStatus';
type PreviewMode = 'static' | 'reels';
type StudioWorkspaceMode = 'individual' | 'feirao';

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

const FORMAT_ICONS: Record<CreativeFormatId, React.ComponentType<{ className?: string }>> = {
  'status-reels': Smartphone,
  'insta-square': Square,
  'insta-portrait': RectangleVertical,
  'whatsapp-wide': Monitor,
};

const ThemeMiniPreviewSwatch: React.FC<{ themeId: CreativeThemeId; accent: string }> = ({
  themeId,
  accent,
}) => {
  if (themeId === 'concessionaria-ouro') {
    return (
      <span className="w-10 h-11 rounded-lg border border-blue-400/35 shrink-0 flex flex-col justify-between p-1 overflow-hidden bg-gradient-to-b from-[#072058] via-[#0c3f9e] to-[#04122d]">
        <span className="w-full h-1.5 rounded-full bg-white/85 block" />
        <span className="grid grid-cols-3 gap-0.5">
          <span className="h-2 rounded-[2px] bg-sky-300/75 border border-amber-400/90" />
          <span className="h-2 rounded-[2px] bg-sky-300/60 border border-amber-400/90" />
          <span className="h-2 rounded-[2px] bg-sky-300/75 border border-amber-400/90" />
        </span>
        <span className="space-y-0.5">
          <span className="w-full h-1.5 rounded-[2px] block" style={{ backgroundColor: accent }} />
          <span className="w-full h-1.5 rounded-full bg-[#22c55e] block" />
        </span>
      </span>
    );
  }

  if (themeId === 'showroom-obsidian') {
    return (
      <span className="w-10 h-11 rounded-lg border border-amber-300/45 shrink-0 flex flex-col justify-between p-1 overflow-hidden bg-gradient-to-b from-[#070b14] to-[#0d1424]">
        <span className="w-full h-3.5 rounded-[3px] border border-amber-300/40 bg-slate-800/90 block" />
        <span className="grid grid-cols-2 gap-0.5">
          <span className="h-1.5 rounded-[2px] bg-white/75" />
          <span className="h-1.5 rounded-[2px] bg-amber-300/50" />
          <span className="h-1.5 rounded-[2px] bg-white/30" />
          <span className="h-1.5 rounded-[2px] bg-amber-300/35" />
        </span>
        <span className="w-full h-1.5 rounded-[2px] border border-amber-400/60 bg-slate-900 flex items-center px-0.5">
          <span className="w-2/3 h-0.5 rounded-full" style={{ backgroundColor: accent }} />
        </span>
      </span>
    );
  }

  if (themeId === 'oferta-whatsapp') {
    return (
      <span className="w-10 h-11 rounded-lg border border-emerald-400/45 shrink-0 flex flex-col justify-between p-1 overflow-hidden bg-gradient-to-br from-[#081736] via-[#102b5e] to-[#061128]">
        <span className="flex items-center justify-between gap-0.5">
          <span className="w-3/5 h-1.5 rounded-[2px] bg-amber-400 -skew-x-12 block" />
          <span className="w-1/4 h-1.5 rounded-[2px] bg-emerald-400 block" />
        </span>
        <span className="w-full h-3 rounded-[2px] bg-slate-700/90 border border-white/20 block" />
        <span className="space-y-0.5">
          <span
            className="w-full h-2 rounded-[2px] -skew-x-6 block"
            style={{ backgroundColor: accent }}
          />
          <span className="w-full h-1 rounded-full bg-white/90 block" />
        </span>
      </span>
    );
  }

  if (themeId === 'vitrine-clara') {
    return (
      <span className="w-10 h-11 rounded-lg border border-slate-300 shrink-0 flex flex-col justify-between p-1 overflow-hidden bg-[#f8fafc]">
        <span className="flex items-center justify-between">
          <span className="w-1/2 h-1 rounded-full bg-slate-900 block" />
          <span className="w-2 h-1 rounded-full block" style={{ backgroundColor: accent }} />
        </span>
        <span className="w-full h-4 rounded-[3px] bg-slate-200 border border-slate-300 block" />
        <span className="w-full h-2.5 rounded-[3px] bg-[#0f172a] flex items-center justify-between px-0.5">
          <span className="w-3/5 h-1 rounded-full bg-white/90 block" />
          <span className="w-1.5 h-1.5 rounded-[1px] bg-emerald-400 block" />
        </span>
      </span>
    );
  }

  if (themeId === 'cinema-full') {
    return (
      <span className="w-10 h-11 rounded-lg border border-sky-400/40 shrink-0 flex flex-col justify-between p-1 overflow-hidden bg-gradient-to-b from-[#1e293b] via-[#0f172a] to-[#020617]">
        <span className="flex items-start justify-between">
          <span className="w-1/2 h-1 rounded-full bg-white/80 block" />
          <span className="flex flex-col gap-0.5">
            <span className="w-2 h-1.5 rounded-[1px] bg-sky-300/70 border border-white/50 block" />
            <span className="w-2 h-1.5 rounded-[1px] bg-sky-300/50 border border-white/40 block" />
          </span>
        </span>
        <span className="space-y-0.5">
          <span className="w-full h-1.5 rounded-[2px] bg-white/20 border border-white/25 block" />
          <span className="w-3/4 h-1.5 rounded-full block" style={{ backgroundColor: accent }} />
        </span>
      </span>
    );
  }

  // catalogo-mosaico
  return (
    <span className="w-10 h-11 rounded-lg border border-orange-400/45 shrink-0 flex flex-col justify-between p-1 overflow-hidden bg-gradient-to-b from-[#0b1326] to-[#13203d]">
      <span className="grid grid-cols-3 gap-0.5 h-5">
        <span className="col-span-2 h-full rounded-[2px] bg-slate-600/90 border border-orange-400/80 block" />
        <span className="flex flex-col gap-0.5">
          <span className="flex-1 rounded-[1px] bg-slate-500/80 border border-white/30 block" />
          <span className="flex-1 rounded-[1px] bg-slate-500/80 border border-white/30 block" />
          <span className="flex-1 rounded-[1px] bg-slate-500/80 border border-white/30 block" />
        </span>
      </span>
      <span className="space-y-0.5">
        <span className="w-full h-1 rounded-full bg-white/75 block" />
        <span className="flex gap-0.5">
          <span className="w-1/2 h-1.5 rounded-[2px] block" style={{ backgroundColor: accent }} />
          <span className="w-1/2 h-1.5 rounded-[2px] bg-emerald-500 block" />
        </span>
      </span>
    </span>
  );
};

export const PanelCreativeStudioPage: React.FC = () => {
  const { trucks, currentUser, siteSettings, navigate, showToast } = useApp();

  // Prioritize user's own listings if present, otherwise full live catalog (e.g. Supabase inventory)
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
  const [draggedPhotoIdx, setDraggedPhotoIdx] = useState<number | null>(null);
  const [dragOverPhotoIdx, setDragOverPhotoIdx] = useState<number | null>(null);

  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const miniCanvasRefs = useRef<Partial<Record<CreativeFormatId, HTMLCanvasElement | null>>>({});
  const prevTruckIdRef = useRef<string>('');

  // Reset creative text & photo selection when switching to a different truck while preserving visual identity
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
    setIsPlayingReels(false);
    setReelsPreviewProgress(0);
  }, [activeTruck, defaultBrandName, currentUser?.whatsapp, currentUser?.telefone, siteSettings.phone, originUrl, objective]);

  // Preload photos, logo & QR code whenever URLs or QR visibility change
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
  }, [photoUrlsKey, config?.brandLogoDataUrl, config?.showQrCode, config?.listingUrl]);

  // All available photos for the active truck (Supabase photos + optional user uploads)
  const allTruckPhotos = useMemo(() => {
    const base = (activeTruck?.imagens || [])
      .map((img) => img.image_url)
      .filter((u): u is string => Boolean(u && u.trim()));
    return Array.from(new Set([...customPhotos, ...base]));
  }, [activeTruck, customPhotos]);

  // Render main preview canvas (static OR current Reels playback frame)
  const renderMainStage = useCallback(
    (progressOverride?: number) => {
      const canvas = stageCanvasRef.current;
      if (!canvas || !config) return;
      const spec = getFormatSpec(config.format);

      // Render preview at crisp crisp-retina 0.65x scale for smooth 60fps editing
      const previewScale = spec.id === 'status-reels' ? 0.5 : 0.6;
      const w = Math.round(spec.width * previewScale);
      const h = Math.round(spec.height * previewScale);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const isReelsMode = config.format === 'status-reels' && previewMode === 'reels';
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

  // Re-draw main stage whenever config, assets, or preview mode change
  useEffect(() => {
    renderMainStage();
  }, [renderMainStage]);

  // Live 30fps animation loop when playing Reels preview
  useEffect(() => {
    if (!isPlayingReels || !config || config.format !== 'status-reels' || previewMode !== 'reels') {
      return;
    }
    let rafId = 0;
    const durationMs = config.reelsDurationSec * 1000;
    const startOffset = reelsPreviewProgress * durationMs;
    const startedAt = performance.now() - startOffset;

    const tick = (now: number) => {
      const elapsed = (now - startedAt) % durationMs;
      const nextProgress = elapsed / durationMs;
      setReelsPreviewProgress(nextProgress);
      renderMainStage(nextProgress);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlayingReels, config?.reelsDurationSec, config?.format, previewMode, renderMainStage]);

  // Render all 4 cohesive mini-previews ("Mesmo Padrão em Todos os Formatos")
  useEffect(() => {
    if (!config) return;
    CREATIVE_FORMATS.forEach((fmt) => {
      const mini = miniCanvasRefs.current[fmt.id];
      if (!mini) return;
      const thumbScale = fmt.id === 'status-reels' ? 0.16 : 0.2;
      const w = Math.round(fmt.width * thumbScale);
      const h = Math.round(fmt.height * thumbScale);
      if (mini.width !== w || mini.height !== h) {
        mini.width = w;
        mini.height = h;
      }
      const ctx = mini.getContext('2d');
      if (!ctx) return;
      drawCreativeFrame(ctx, w, h, { ...config, format: fmt.id, showSafeZone: false }, assets);
    });
  }, [config, assets]);

  // Local + AI captions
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

  // Live Reels playback metadata for storyboard highlight & scrubber
  const reelsPlaybackState = useMemo(() => {
    if (!config) return null;
    return computeReelsPlaybackState(
      reelsPreviewProgress,
      config,
      Math.max(assets.photos.length, config.selectedPhotoUrls.length)
    );
  }, [config, reelsPreviewProgress, assets.photos.length]);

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
      if (prev.selectedPhotoUrls.length >= MAX_CREATIVE_PHOTOS) {
        showToast(`Limite de até ${MAX_CREATIVE_PHOTOS} fotos por sequência atingido.`, 'warning');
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
    setConfig((prev) => {
      if (!prev) return prev;
      const without = prev.selectedPhotoUrls.filter((u) => u !== url);
      return {
        ...prev,
        selectedPhotoUrls: [url, ...without].slice(0, MAX_CREATIVE_PHOTOS),
      };
    });
  };

  const handleMovePhotoOrder = (index: number, delta: -1 | 1) => {
    setConfig((prev) => {
      if (!prev) return prev;
      const targetIndex = index + delta;
      if (targetIndex < 0 || targetIndex >= prev.selectedPhotoUrls.length) return prev;
      return {
        ...prev,
        selectedPhotoUrls: reorderPhotoList(prev.selectedPhotoUrls, index, targetIndex),
      };
    });
  };

  const handleReorderPhotosDragDrop = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    setConfig((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        selectedPhotoUrls: reorderPhotoList(prev.selectedPhotoUrls, fromIndex, toIndex),
      };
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
    const all = allTruckPhotos.slice(0, MAX_CREATIVE_PHOTOS);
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
  };

  const handleStepReelsSlide = (delta: -1 | 1) => {
    if (!reelsPlaybackState) return;
    const count = Math.max(1, reelsPlaybackState.slideCount);
    const nextIdx = (reelsPlaybackState.slideIndex + delta + count) % count;
    handleJumpToReelsSlide(nextIdx);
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
                selectedPhotoUrls: [dataUrl, ...prev.selectedPhotoUrls].slice(
                  0,
                  MAX_CREATIVE_PHOTOS
                ),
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
        ? 'Textos, roteiro do Reels e legendas gerados automaticamente (funciona sem conta IA)!'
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
        `Reels ${result.width}×${result.height} (${result.durationSec}s · .${result.extension.toUpperCase()}) exportado em alta definição!`,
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

  if (!activeTruck || !config) {
    return (
      <div className="site-container py-10">
        <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-10 text-center space-y-4 max-w-xl mx-auto">
          <ImageIcon className="w-10 h-10 text-slate-400 mx-auto" />
          <h1 className="text-xl font-black text-slate-900 dark:text-white">
            Nenhum anúncio disponível no estúdio
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Cadastre um anúncio ou sincronize seu catálogo do Supabase para gerar artes de Status,
            Instagram e Reels automaticamente.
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

  const activeFormatSpec = getFormatSpec(config.format);
  const activeThemeIndex = CREATIVE_THEMES.findIndex((t) => t.id === config.theme);
  const activeThemeSpec = getThemeSpec(config.theme);

  const handleSelectTheme = (themeId: CreativeThemeId) => {
    const nextTheme = getThemeSpec(themeId);
    setConfig((prev) =>
      prev
        ? {
            ...prev,
            theme: nextTheme.id,
            accentColor: nextTheme.defaultAccent,
            showMosaic: nextTheme.id === 'catalogo-mosaico' ? true : prev.showMosaic,
          }
        : prev
    );
  };

  const handleCycleTheme = (delta: -1 | 1) => {
    const currentIdx = activeThemeIndex >= 0 ? activeThemeIndex : 0;
    const nextIdx = (currentIdx + delta + CREATIVE_THEMES.length) % CREATIVE_THEMES.length;
    handleSelectTheme(CREATIVE_THEMES[nextIdx].id);
  };

  return (
    <div className="site-container py-6 sm:py-8 space-y-6" data-testid="panel-creative-studio-page">
      {/* Top Workspace Header (SaaS Breadcrumb + 2 Primary Actions) */}
      <header className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-semibold">
            <button
              type="button"
              onClick={() => navigate('/painel')}
              className="text-[#1877f2] dark:text-[#38bdf8] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Painel
            </button>
            <span aria-hidden="true">/</span>
            <span>Estúdio de Artes &amp; Reels</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight text-balance">
            Estúdio de Artes, Status &amp; Reels IA
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            Crie artes padronizadas para Status 9:16, Instagram 1:1 / 4:5, WhatsApp 16:9 e Reels
            animados com as fotos reais do seu estoque.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            data-testid="studio-btn-ai-generate"
            onClick={() => void handleGenerateWithAi()}
            disabled={isGeneratingAi}
            className="px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isGeneratingAi ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Criando com IA...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-[#fde047]" />
                <span>{aiGeneratedModel ? 'Regerar Ideias IA' : 'Criar Textos & Reels IA'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="studio-btn-export-kit"
            onClick={() => void handleExportAllFourKit()}
            disabled={isExportingKit || isLoadingAssets}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isExportingKit ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Gerando 4 Formatos...</span>
              </>
            ) : (
              <>
                <Layers className="w-4 h-4" />
                <span>Baixar Kit (4 Formatos)</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Honest AI Error Alert (never faked) */}
      {aiError && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-500/45 px-4 py-3 text-xs text-red-800 dark:text-red-100 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            <span>{aiError} Você pode continuar editando e exportando manualmente normalmente.</span>
          </div>
          <button
            type="button"
            onClick={() => setAiError(null)}
            aria-label="Fechar aviso"
            className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/60 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Workspace Switcher: Arte Individual & Reels vs Feirão do Dia & Carrossel */}
      <div
        role="tablist"
        aria-label="Modo do Estúdio"
        className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-1.5 inline-flex flex-wrap items-center gap-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={studioMode === 'individual'}
          data-testid="studio-tab-individual"
          onClick={() => setStudioMode('individual')}
          className={`px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition-colors cursor-pointer ${
            studioMode === 'individual'
              ? 'bg-slate-900 dark:bg-[#1877f2] text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <ImageIcon className="w-4 h-4 shrink-0" />
          <span>Arte Individual &amp; Reels</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={studioMode === 'feirao'}
          data-testid="studio-tab-feirao"
          onClick={() => {
            setIsPlayingReels(false);
            setStudioMode('feirao');
          }}
          className={`px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition-colors cursor-pointer ${
            studioMode === 'feirao'
              ? 'bg-amber-400 text-slate-950 shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Grid2x2 className="w-4 h-4 shrink-0" />
          <span>Feirão do Dia &amp; Carrossel (Vários Caminhões)</span>
        </button>
      </div>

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
          onChangeBrandLogo={(dataUrl) =>
            setConfig((prev) => (prev ? { ...prev, brandLogoDataUrl: dataUrl } : prev))
          }
          visibilityMode={config.visibilityMode || 'equilibrado'}
          photoEnhancement={config.photoEnhancement || 'showroom'}
          attentionBadge={config.attentionBadge || 'none'}
          showToast={showToast}
        />
      ) : (
      /* Main 12-Column Creative Workspace */
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT RAIL: Listing Selector, Photo Filmstrip & 3-Tab Inspector */}
        <aside className="lg:col-span-5 bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl divide-y divide-slate-200 dark:divide-blue-500/20">
          {/* 1. Vehicle Selector */}
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                1. Veículo do Estoque
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {studioTrucks.length} disponíveis
              </span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar anúncio por modelo, marca ou cidade..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2]"
              />
            </div>

            <select
              aria-label="Selecionar anúncio para criar arte"
              data-testid="studio-truck-select"
              value={activeTruck.id}
              onChange={(e) => setSelectedTruckId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs font-bold text-slate-900 dark:text-white cursor-pointer focus:outline-none focus:border-[#1877f2]"
            >
              {filteredTrucks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.titulo} · {t.preco > 0 ? formatBRL(t.preco) : 'Sob consulta'} · {t.cidade}/{t.estado} ({t.imagens?.length || 0} fotos)
                </option>
              ))}
            </select>

            {/* Real Photo Filmstrip (Choose Single Photo OR up to 8 angles for Mosaic & Reels) */}
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-slate-600 dark:text-slate-300">
                  {config.selectedPhotoUrls.length === 1 && !config.showMosaic
                    ? 'Modo Só 1 Foto (clique em qualquer foto abaixo)'
                    : `Fotos na Arte & Reels (${config.selectedPhotoUrls.length}/${MAX_CREATIVE_PHOTOS})`}
                </span>
                <div className="flex items-center gap-2">
                  {allTruckPhotos.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={handleSelectAllPhotos}
                        className="text-slate-600 dark:text-slate-300 hover:text-[#1877f2] dark:hover:text-[#38bdf8] font-bold cursor-pointer"
                      >
                        Todas
                      </button>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                    </>
                  )}
                  <label className="text-[#1877f2] dark:text-[#38bdf8] font-bold hover:underline cursor-pointer inline-flex items-center gap-1">
                    <Upload className="w-3 h-3" /> Foto
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleUploadImageFile(e, 'photo')}
                      className="hidden"
                    />
                  </label>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                  <label className="text-slate-600 dark:text-slate-300 font-bold hover:underline cursor-pointer inline-flex items-center gap-1">
                    <Upload className="w-3 h-3" /> Logo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleUploadImageFile(e, 'logo')}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {allTruckPhotos.length >= 2 && (
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20">
                  <button
                    type="button"
                    data-testid="studio-photo-mode-single"
                    onClick={handleSetSinglePhotoArtMode}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      !config.showMosaic || config.selectedPhotoUrls.length <= 1
                        ? 'bg-slate-900 dark:bg-[#1877f2] text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>Só 1 Foto</span>
                  </button>
                  <button
                    type="button"
                    data-testid="studio-photo-mode-multi"
                    onClick={handleSetMultiPhotoArtMode}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      config.showMosaic && config.selectedPhotoUrls.length >= 2
                        ? 'bg-slate-900 dark:bg-[#1877f2] text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Images className="w-3.5 h-3.5 shrink-0" />
                    <span>Multi-Fotos ({Math.max(2, config.selectedPhotoUrls.length)})</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-5 gap-2">
                {allTruckPhotos.slice(0, 15).map((url, idx) => {
                  const isSingleMode = !config.showMosaic && config.selectedPhotoUrls.length === 1;
                  const selIndex = config.selectedPhotoUrls.indexOf(url);
                  const isSelected = selIndex !== -1;
                  const isHero = selIndex === 0;
                  return (
                    <div
                      key={`${url}-${idx}`}
                      className={`relative aspect-square rounded-lg overflow-hidden border-2 transition-colors ${
                        isHero
                          ? 'border-amber-400'
                          : isSelected
                            ? 'border-[#1877f2]'
                            : 'border-slate-200 dark:border-slate-700 opacity-65 hover:opacity-100'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          isSingleMode
                            ? handleSelectSinglePhoto(url)
                            : handleTogglePhotoSelection(url)
                        }
                        title={
                          isSingleMode
                            ? 'Clique para usar somente esta foto na arte'
                            : isSelected
                              ? 'Clique para remover da seleção'
                              : 'Clique para incluir no mosaico e Reels'
                        }
                        className="w-full h-full block cursor-pointer"
                      >
                        <img
                          src={url}
                          alt={`Foto ${idx + 1} de ${activeTruck.titulo}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                      {isSelected && (
                        <button
                          type="button"
                          onClick={() => handlePromoteHeroPhoto(url)}
                          title={isHero ? 'Foto principal' : 'Definir como foto principal'}
                          className={`absolute top-1 left-1 w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-black cursor-pointer ${
                            isHero
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-900/80 text-white hover:bg-amber-400 hover:text-slate-950'
                          }`}
                        >
                          {isHero ? <Star className="w-3 h-3 fill-current" /> : selIndex + 1}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={config.brandLogoDataUrl || '/assets/brand-logo-3d-sticker-sm.webp'}
                    alt="Logo ativa na arte"
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 object-contain shrink-0"
                  />
                  <span className="truncate font-semibold text-slate-600 dark:text-slate-300">
                    {config.brandLogoDataUrl
                      ? 'Logo personalizada ativa nas artes'
                      : 'Logo oficial 3D (Caminhão + Brasil) ativa'}
                  </span>
                </div>
                {config.brandLogoDataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => (prev ? { ...prev, brandLogoDataUrl: undefined } : prev))
                    }
                    className="text-slate-500 hover:text-red-500 underline cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Usar logo oficial 3D
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 2. Inspector Segmented Tabs */}
          <div className="p-5 space-y-4">
            <div
              role="tablist"
              aria-label="Configurações do criativo"
              className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20"
            >
              {(
                [
                  { id: 'visual', label: 'Visual', icon: Palette },
                  { id: 'textos', label: 'Textos & IA', icon: TypeIcon },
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
                    aria-selected={active}
                    onClick={() => setInspectorTab(tab.id)}
                    className={`py-2 px-2 rounded-md text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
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

            {/* TAB 1: VISUAL IDENTITY */}
            {inspectorTab === 'visual' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200 block">
                    Identidade Visual (mesmo padrão nos 4 formatos)
                  </span>
                  <div className="space-y-2">
                    {CREATIVE_THEMES.map((theme) => {
                      const selected = config.theme === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          data-testid={`studio-theme-${theme.id}`}
                          onClick={() => handleSelectTheme(theme.id)}
                          className={`w-full text-left p-2.5 rounded-xl border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                            selected
                              ? 'border-[#1877f2] bg-blue-50/70 dark:bg-blue-500/15'
                              : 'border-slate-200 dark:border-blue-500/20 hover:border-slate-300 dark:hover:border-blue-400/40'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <ThemeMiniPreviewSwatch
                              themeId={theme.id}
                              accent={theme.defaultAccent}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                {theme.label}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
                                {theme.description}
                              </div>
                            </div>
                          </div>
                          {selected && (
                            <Check className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Separated Truck Visibility, Photo Enhancement & Attention Module */}
                <TruckVisibilityControls
                  visibilityMode={config.visibilityMode || 'equilibrado'}
                  photoEnhancement={config.photoEnhancement || 'showroom'}
                  attentionBadge={config.attentionBadge || 'none'}
                  photoZoom={config.photoZoom ?? 1}
                  photoOffsetX={config.photoOffsetX ?? 0}
                  photoOffsetY={config.photoOffsetY ?? 0}
                  onChangeVisibilityMode={(visibilityMode) =>
                    setConfig((prev) => (prev ? { ...prev, visibilityMode } : prev))
                  }
                  onChangePhotoEnhancement={(photoEnhancement) =>
                    setConfig((prev) => (prev ? { ...prev, photoEnhancement } : prev))
                  }
                  onChangeAttentionBadge={(attentionBadge) =>
                    setConfig((prev) => (prev ? { ...prev, attentionBadge } : prev))
                  }
                  onChangePhotoZoom={(photoZoom) =>
                    setConfig((prev) => (prev ? { ...prev, photoZoom } : prev))
                  }
                  onChangePhotoOffsetX={(photoOffsetX) =>
                    setConfig((prev) => (prev ? { ...prev, photoOffsetX } : prev))
                  }
                  onChangePhotoOffsetY={(photoOffsetY) =>
                    setConfig((prev) => (prev ? { ...prev, photoOffsetY } : prev))
                  }
                  onResetFraming={() =>
                    setConfig((prev) =>
                      prev ? { ...prev, photoZoom: 1, photoOffsetX: 0, photoOffsetY: 0 } : prev
                    )
                  }
                />

                {/* Accent Swatches */}
                <div className="space-y-2">
                  <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200 block">
                    Cor de Destaque
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {CREATIVE_ACCENT_SWATCHES.map((swatch) => {
                      const active = config.accentColor.toLowerCase() === swatch.hex.toLowerCase();
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          onClick={() =>
                            setConfig((prev) => (prev ? { ...prev, accentColor: swatch.hex } : prev))
                          }
                          title={swatch.label}
                          aria-label={`Cor ${swatch.label}`}
                          className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                            active
                              ? 'border-slate-900 dark:border-white bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white'
                              : 'border-slate-200 dark:border-blue-500/25 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full shrink-0"
                            style={{ backgroundColor: swatch.hex }}
                          />
                          <span>{swatch.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Element Toggles */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  {(
                    [
                      { key: 'showPrice', label: 'Mostrar Preço' },
                      { key: 'showQrCode', label: 'QR Code Link' },
                      { key: 'showMosaic', label: 'Mosaico Fotos' },
                    ] as const
                  ).map((item) => {
                    const checked = config[item.key];
                    return (
                      <button
                        key={item.key}
                        type="button"
                        aria-pressed={checked}
                        onClick={() => {
                          if (item.key === 'showMosaic') {
                            if (checked) {
                              handleSetSinglePhotoArtMode();
                            } else {
                              handleSetMultiPhotoArtMode();
                            }
                            return;
                          }
                          setConfig((prev) => (prev ? { ...prev, [item.key]: !prev[item.key] } : prev));
                        }}
                        className={`px-3 py-2 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          checked
                            ? 'bg-slate-900 dark:bg-[#1877f2] text-white border-slate-900 dark:border-[#1877f2]'
                            : 'bg-slate-50 dark:bg-[#050c1d] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-blue-500/25'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>

                {/* Brand Name & WhatsApp */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <label
                      htmlFor="studio-brand-name"
                      className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block"
                    >
                      Nome da Loja / Revenda
                    </label>
                    <input
                      id="studio-brand-name"
                      type="text"
                      maxLength={36}
                      value={config.brandName}
                      onChange={(e) =>
                        setConfig((prev) => (prev ? { ...prev, brandName: e.target.value } : prev))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1877f2]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="studio-whatsapp"
                      className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block"
                    >
                      WhatsApp exibido na arte
                    </label>
                    <input
                      id="studio-whatsapp"
                      type="text"
                      maxLength={24}
                      value={config.whatsapp}
                      onChange={(e) =>
                        setConfig((prev) => (prev ? { ...prev, whatsapp: e.target.value } : prev))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-[#1877f2]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: TEXTOS & DIRETOR CRIATIVO IA */}
            {inspectorTab === 'textos' && (
              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                    Objetivo da Campanha (para a IA adaptar abordagem e roteiro)
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(Object.keys(CREATIVE_OBJECTIVES) as CreativeObjectiveId[]).map((objId) => {
                      const active = objective === objId;
                      return (
                        <button
                          key={objId}
                          type="button"
                          onClick={() => setObjective(objId)}
                          className={`px-2.5 py-2 rounded-lg border text-[11px] font-extrabold text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-[#1877f2] bg-blue-50 dark:bg-blue-500/20 text-[#1877f2] dark:text-[#38bdf8]'
                              : 'border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {CREATIVE_OBJECTIVES[objId].label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => void handleGenerateWithAi()}
                    disabled={isGeneratingAi}
                    className="flex-1 py-2.5 px-3 rounded-lg bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {isGeneratingAi ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-[#fde047]" />
                    )}
                    <span>
                      {isGeneratingAi ? 'Gerando copy + roteiro...' : 'Preencher Arte & Reels com IA'}
                    </span>
                  </button>
                  <button
                    type="button"
                    title="Restaurar textos originais do anúncio"
                    onClick={() => {
                      const reset = buildDefaultCreativeConfig(activeTruck, {
                        brandName: config.brandName,
                        fallbackPhone: siteSettings.phone,
                        baseUrl: originUrl,
                        objective,
                      });
                      setConfig((prev) =>
                        prev
                          ? {
                              ...prev,
                              kicker: reset.kicker,
                              headline: reset.headline,
                              subheadline: reset.subheadline,
                              specItems: reset.specItems,
                              ctaText: reset.ctaText,
                              reelsScenes: reset.reelsScenes,
                            }
                          : prev
                      );
                      setCustomCaptions({});
                      setAiGeneratedModel(null);
                    }}
                    className="p-2.5 rounded-lg border border-slate-300 dark:border-blue-500/30 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <label htmlFor="studio-kicker" className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                      Etiqueta de Destaque (Topo)
                    </label>
                    <input
                      id="studio-kicker"
                      type="text"
                      maxLength={34}
                      value={config.kicker}
                      onChange={(e) =>
                        setConfig((prev) => (prev ? { ...prev, kicker: e.target.value } : prev))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="studio-headline" className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                      Título na Arte
                    </label>
                    <input
                      id="studio-headline"
                      type="text"
                      maxLength={64}
                      value={config.headline}
                      onChange={(e) =>
                        setConfig((prev) => (prev ? { ...prev, headline: e.target.value } : prev))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label htmlFor="studio-price" className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                        Preço na Arte
                      </label>
                      <input
                        id="studio-price"
                        type="text"
                        maxLength={28}
                        value={config.priceText}
                        onChange={(e) =>
                          setConfig((prev) => (prev ? { ...prev, priceText: e.target.value } : prev))
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs font-extrabold tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="studio-cta" className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                        Chamada (CTA)
                      </label>
                      <input
                        id="studio-cta"
                        type="text"
                        maxLength={46}
                        value={config.ctaText}
                        onChange={(e) =>
                          setConfig((prev) => (prev ? { ...prev, ctaText: e.target.value } : prev))
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="studio-specs" className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                      Destaques Técnicos (separados por vírgula — até 4)
                    </label>
                    <input
                      id="studio-specs"
                      type="text"
                      value={config.specItems.join(', ')}
                      onChange={(e) =>
                        setConfig((prev) =>
                          prev
                            ? {
                                ...prev,
                                specItems: e.target.value
                                  .split(',')
                                  .map((item) => item.trim())
                                  .filter(Boolean)
                                  .slice(0, 4),
                              }
                            : prev
                        )
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  {/* Reels Scene Captions */}
                  {(() => {
                    const sceneSlotCount = Math.max(
                      4,
                      Math.min(MAX_CREATIVE_PHOTOS, config.selectedPhotoUrls.length)
                    );
                    return (
                      <div className="pt-2 border-t border-slate-200 dark:border-blue-500/20 space-y-2">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-extrabold text-slate-800 dark:text-slate-200">
                            Frases por Cena do Reels (9:16)
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                            {sceneSlotCount} cenas
                          </span>
                        </div>
                        {Array.from({ length: sceneSlotCount }, (_, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 w-10 shrink-0 tabular-nums">
                              C0{idx + 1}
                            </span>
                            <input
                              type="text"
                              maxLength={48}
                              value={config.reelsScenes[idx] || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setConfig((prev) => {
                                  if (!prev) return prev;
                                  const next = [...prev.reelsScenes];
                                  while (next.length < sceneSlotCount) next.push('');
                                  next[idx] = val;
                                  return { ...prev, reelsScenes: next };
                                });
                              }}
                              placeholder={`Texto da foto/cena ${idx + 1}...`}
                              className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/25 text-xs text-slate-900 dark:text-white"
                            />
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* TAB 3: LEGENDAS PRONTAS PARA POSTAR */}
            {inspectorTab === 'legendas' && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20">
                  {(
                    [
                      { id: 'whatsapp', label: 'WhatsApp' },
                      { id: 'instagramFeed', label: 'Instagram' },
                      { id: 'reelsStatus', label: 'Reels / Status' },
                    ] as const
                  ).map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setCaptionChannel(ch.id)}
                      className={`py-1.5 px-2 rounded text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                        captionChannel === ch.id
                          ? 'bg-[#1877f2] text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-600 dark:text-slate-300">
                      Legenda pronta (editável)
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {effectiveCaptions[captionChannel].length} caracteres
                    </span>
                  </div>
                  <textarea
                    rows={8}
                    value={effectiveCaptions[captionChannel]}
                    onChange={(e) =>
                      setCustomCaptions((prev) => ({
                        ...prev,
                        [captionChannel]: e.target.value,
                      }))
                    }
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:border-[#1877f2]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyCaption(captionChannel)}
                    className="flex-1 py-2.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedKey === `caption-${captionChannel}` ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copiar Legenda</span>
                      </>
                    )}
                  </button>

                  {captionChannel === 'whatsapp' && (
                    <a
                      href={buildWhatsAppShareUrl(effectiveCaptions.whatsapp)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2.5 px-3 rounded-lg border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-[#4ade80] text-xs font-extrabold inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* RIGHT DOMINANT STAGE: Format Switcher, Live Canvas / Reels Preview & Exports */}
        <section className="lg:col-span-7 space-y-5">
          <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-5 space-y-4">
            {/* Format Switcher Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Formato da arte"
                className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-xl border border-slate-200 dark:border-blue-500/20"
              >
                {CREATIVE_FORMATS.map((fmt) => {
                  const Icon = FORMAT_ICONS[fmt.id];
                  const active = config.format === fmt.id;
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-testid={`studio-format-${fmt.id}`}
                      onClick={() => {
                        setIsPlayingReels(false);
                        if (fmt.id !== 'status-reels') {
                          setPreviewMode('static');
                        }
                        setConfig((prev) => (prev ? { ...prev, format: fmt.id } : prev));
                      }}
                      className={`px-3 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-slate-900 dark:bg-[#1877f2] text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{fmt.shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2.5">
                <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 px-1 py-0.5">
                  <button
                    type="button"
                    onClick={() => handleCycleTheme(-1)}
                    aria-label="Identidade visual anterior"
                    title="Identidade visual anterior"
                    className="p-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-1.5 text-[11px] font-extrabold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                    {activeThemeSpec.label} ({(activeThemeIndex >= 0 ? activeThemeIndex : 0) + 1}/{CREATIVE_THEMES.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCycleTheme(1)}
                    aria-label="Próxima identidade visual"
                    title="Próxima identidade visual"
                    className="p-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold tabular-nums whitespace-nowrap">
                  {activeFormatSpec.width}×{activeFormatSpec.height}px · {activeFormatSpec.ratioLabel}
                </div>
              </div>
            </div>

            {/* Reels Video Controls (only when 9:16 Status/Reels is selected) */}
            {config.format === 'status-reels' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5 py-2.5 px-3.5 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlayingReels(false);
                        setPreviewMode('static');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        previewMode === 'static'
                          ? 'bg-white dark:bg-[#13254d] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <ImageIcon className="w-3.5 h-3.5" /> Arte Status (PNG)
                    </button>
                    <button
                      type="button"
                      data-testid="studio-mode-reels"
                      onClick={() => {
                        setPreviewMode('reels');
                        setReelsPreviewProgress(0);
                        setIsPlayingReels(true);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        previewMode === 'reels'
                          ? 'bg-[#1877f2] text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Film className="w-3.5 h-3.5" /> Reels Animado (Vídeo)
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {previewMode === 'reels' && (
                      <div className="inline-flex rounded-lg border border-slate-200 dark:border-blue-500/25 overflow-hidden">
                        {REELS_DURATIONS.map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() =>
                              setConfig((prev) => (prev ? { ...prev, reelsDurationSec: sec } : prev))
                            }
                            className={`px-2 py-1 text-[11px] font-extrabold tabular-nums cursor-pointer ${
                              config.reelsDurationSec === sec
                                ? 'bg-[#1877f2] text-white'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/5'
                            }`}
                          >
                            {sec}s
                          </button>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      aria-pressed={config.showSafeZone}
                      onClick={() =>
                        setConfig((prev) =>
                          prev ? { ...prev, showSafeZone: !prev.showSafeZone } : prev
                        )
                      }
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                        config.showSafeZone
                          ? 'border-sky-500 bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300'
                          : 'border-slate-200 dark:border-blue-500/25 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" /> Zona Segura
                    </button>
                  </div>
                </div>

                {/* Direção do Reels Animado: Modo de Fotos, Storyboard Interativo, Transição e Movimento */}
                {previewMode === 'reels' && (
                  <div
                    data-testid="studio-reels-director"
                    className="rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 p-3.5 space-y-3.5"
                  >
                    {/* Row 1: Photo Mode Toggle + Pacing Info */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/75 dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20">
                        <button
                          type="button"
                          data-testid="reels-mode-multi"
                          onClick={() => {
                            setConfig((prev) => {
                              if (!prev) return prev;
                              const nextUrls =
                                prev.selectedPhotoUrls.length < 2 && allTruckPhotos.length >= 2
                                  ? allTruckPhotos.slice(0, Math.min(4, MAX_CREATIVE_PHOTOS))
                                  : prev.selectedPhotoUrls;
                              return {
                                ...prev,
                                reelsPhotoMode: nextUrls.length >= 2 ? 'multi' : 'single',
                                selectedPhotoUrls: nextUrls,
                              };
                            });
                            setReelsPreviewProgress(0);
                          }}
                          disabled={allTruckPhotos.length < 2}
                          className={`px-2.5 py-1.5 rounded-md text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                            config.reelsPhotoMode === 'multi' && config.selectedPhotoUrls.length >= 2
                              ? 'bg-white dark:bg-[#1877f2] text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <Images className="w-3.5 h-3.5" />
                          <span>
                            Trocar Fotos ({config.selectedPhotoUrls.length})
                          </span>
                        </button>
                        <button
                          type="button"
                          data-testid="reels-mode-single"
                          onClick={() => {
                            setConfig((prev) =>
                              prev ? { ...prev, reelsPhotoMode: 'single' } : prev
                            );
                            setReelsPreviewProgress(0);
                          }}
                          className={`px-2.5 py-1.5 rounded-md text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                            config.reelsPhotoMode === 'single' || config.selectedPhotoUrls.length <= 1
                              ? 'bg-white dark:bg-[#1877f2] text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Só 1 Foto Fixa</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                        {config.reelsPhotoMode === 'multi' && config.selectedPhotoUrls.length >= 2 ? (
                          <span>
                            ~{(config.reelsDurationSec / config.selectedPhotoUrls.length).toFixed(1)}s por foto
                          </span>
                        ) : (
                          <span>1 foto durante {config.reelsDurationSec}s</span>
                        )}
                      </div>
                    </div>

                    {/* Row 2: Interactive Photo Storyboard (Multi) OR Single Photo Picker */}
                    {config.reelsPhotoMode === 'multi' && config.selectedPhotoUrls.length >= 2 ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-extrabold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                            <GripVertical className="w-3.5 h-3.5 text-slate-400" />
                            <span>Arraste as fotos para ordenar (ou clique para ir na cena)</span>
                          </span>
                          <div className="flex items-center gap-2">
                            {allTruckPhotos.length > config.selectedPhotoUrls.length &&
                              config.selectedPhotoUrls.length < MAX_CREATIVE_PHOTOS && (
                                <button
                                  type="button"
                                  onClick={handleSelectAllPhotos}
                                  className="text-[#1877f2] dark:text-[#38bdf8] font-bold hover:underline cursor-pointer"
                                >
                                  Usar todas ({Math.min(allTruckPhotos.length, MAX_CREATIVE_PHOTOS)})
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={() =>
                                setConfig((prev) =>
                                  prev ? { ...prev, reelsPhotoMode: 'single' } : prev
                                )
                              }
                              className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-bold cursor-pointer"
                            >
                              Travar só na capa
                            </button>
                          </div>
                        </div>

                        {/* Draggable Ordered Storyboard Strip */}
                        <div
                          data-testid="reels-storyboard-list"
                          className="flex items-stretch gap-2 overflow-x-auto pb-1.5 pt-0.5"
                        >
                          {config.selectedPhotoUrls.map((url, idx) => {
                            const isActiveSlide = reelsPlaybackState?.photoIndex === idx;
                            const isBeingDragged = draggedPhotoIdx === idx;
                            const isDropTarget =
                              dragOverPhotoIdx === idx &&
                              draggedPhotoIdx !== null &&
                              draggedPhotoIdx !== idx;
                            return (
                              <div
                                key={`${url}-${idx}`}
                                draggable
                                data-testid={`reels-storyboard-card-${idx}`}
                                onDragStart={(e) => {
                                  setDraggedPhotoIdx(idx);
                                  e.dataTransfer.effectAllowed = 'move';
                                  e.dataTransfer.setData('text/plain', String(idx));
                                }}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  e.dataTransfer.dropEffect = 'move';
                                  if (dragOverPhotoIdx !== idx) {
                                    setDragOverPhotoIdx(idx);
                                  }
                                }}
                                onDragLeave={() => {
                                  if (dragOverPhotoIdx === idx) {
                                    setDragOverPhotoIdx(null);
                                  }
                                }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  const raw = e.dataTransfer.getData('text/plain');
                                  const from =
                                    draggedPhotoIdx !== null
                                      ? draggedPhotoIdx
                                      : Number.parseInt(raw, 10);
                                  if (Number.isInteger(from) && from !== idx) {
                                    handleReorderPhotosDragDrop(from, idx);
                                  }
                                  setDraggedPhotoIdx(null);
                                  setDragOverPhotoIdx(null);
                                }}
                                onDragEnd={() => {
                                  setDraggedPhotoIdx(null);
                                  setDragOverPhotoIdx(null);
                                }}
                                className={`shrink-0 w-[92px] rounded-lg border-2 p-1 bg-white dark:bg-[#0b162f] transition-all flex flex-col gap-1 select-none cursor-grab active:cursor-grabbing ${
                                  isDropTarget
                                    ? 'border-amber-400 ring-2 ring-amber-400/40 scale-[1.04] bg-amber-50/40 dark:bg-amber-400/10'
                                    : isActiveSlide
                                      ? 'border-[#1877f2] ring-2 ring-[#1877f2]/25'
                                      : 'border-slate-200 dark:border-blue-500/25 hover:border-slate-300 dark:hover:border-blue-400/45'
                                } ${isBeingDragged ? 'opacity-45 scale-95' : ''}`}
                              >
                                <div className="flex items-center justify-between px-0.5 text-[10px] font-black text-slate-400 dark:text-slate-400">
                                  <span
                                    className={`inline-flex items-center gap-0.5 tabular-nums ${
                                      isActiveSlide ? 'text-[#1877f2] dark:text-[#38bdf8]' : ''
                                    }`}
                                  >
                                    <GripVertical className="w-3 h-3 shrink-0" />
                                    #{idx + 1}
                                  </span>
                                  {idx === 0 && (
                                    <span className="text-[9px] font-extrabold text-amber-600 dark:text-amber-400 uppercase">
                                      Capa
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleJumpToReelsSlide(idx)}
                                  title={`Arraste para mover ou clique para ver a foto ${idx + 1}`}
                                  className="relative w-full aspect-[4/3] rounded overflow-hidden cursor-pointer block"
                                >
                                  <img
                                    src={url}
                                    alt={`Cena ${idx + 1}`}
                                    draggable={false}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover pointer-events-none"
                                  />
                                </button>
                                <div className="flex items-center justify-between gap-0.5">
                                  <button
                                    type="button"
                                    onClick={() => handleMovePhotoOrder(idx, -1)}
                                    disabled={idx === 0}
                                    title="Mover foto para antes"
                                    aria-label={`Mover foto ${idx + 1} para antes`}
                                    className="p-0.5 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                                  >
                                    <ChevronLeft className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleMovePhotoOrder(idx, 1)}
                                    disabled={idx === config.selectedPhotoUrls.length - 1}
                                    title="Mover foto para depois"
                                    aria-label={`Mover foto ${idx + 1} para depois`}
                                    className="p-0.5 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                                  >
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleTogglePhotoSelection(url)}
                                    disabled={config.selectedPhotoUrls.length <= 1}
                                    title="Remover foto do Reels"
                                    aria-label={`Remover foto ${idx + 1} do Reels`}
                                    className="p-0.5 rounded text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Unselected Photos Quick-Add Strip */}
                        {(() => {
                          const unselected = allTruckPhotos.filter(
                            (u) => !config.selectedPhotoUrls.includes(u)
                          );
                          if (
                            unselected.length === 0 ||
                            config.selectedPhotoUrls.length >= MAX_CREATIVE_PHOTOS
                          ) {
                            return null;
                          }
                          return (
                            <div className="pt-1.5 border-t border-slate-200/80 dark:border-blue-500/15 space-y-1.5">
                              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
                                Clique para incluir mais fotos do anúncio no Reels (até {MAX_CREATIVE_PHOTOS}):
                              </span>
                              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                                {unselected.slice(0, 10).map((url, idx) => (
                                  <button
                                    key={`${url}-add-${idx}`}
                                    type="button"
                                    onClick={() => handleTogglePhotoSelection(url)}
                                    title="Adicionar esta foto na sequência do Reels"
                                    className="relative shrink-0 w-14 h-11 rounded-lg overflow-hidden border border-dashed border-slate-300 dark:border-blue-400/40 opacity-80 hover:opacity-100 hover:border-[#1877f2] transition-all cursor-pointer group"
                                  >
                                    <img
                                      src={url}
                                      alt={`Adicionar foto ${idx + 1}`}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                    <span className="absolute inset-0 bg-slate-950/35 group-hover:bg-[#1877f2]/45 flex items-center justify-center text-white">
                                      <Plus className="w-4 h-4" />
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-extrabold text-slate-700 dark:text-slate-200">
                            Escolha qual foto ficará fixa no Reels:
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            Sem troca de fotos
                          </span>
                        </div>
                        <div className="flex items-center gap-2 overflow-x-auto pb-1">
                          {allTruckPhotos.slice(0, 12).map((url, idx) => {
                            const isActiveSingle = config.selectedPhotoUrls[0] === url;
                            return (
                              <button
                                key={`${url}-single-${idx}`}
                                type="button"
                                onClick={() => handleSelectSinglePhoto(url)}
                                title={`Usar foto ${idx + 1} como foto única do Reels`}
                                className={`relative shrink-0 w-16 h-12 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                                  isActiveSingle
                                    ? 'border-amber-400 ring-2 ring-amber-400/35 opacity-100'
                                    : 'border-slate-200 dark:border-slate-700 opacity-65 hover:opacity-100'
                                }`}
                              >
                                <img
                                  src={url}
                                  alt={`Foto ${idx + 1}`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                                {isActiveSingle && (
                                  <span className="absolute top-1 left-1 w-4 h-4 rounded bg-amber-400 text-slate-950 flex items-center justify-center">
                                    <Check className="w-3 h-3 stroke-[3]" />
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Row 3: Transition + Camera Motion + Kinetic Typography */}
                    <div className="pt-2.5 border-t border-slate-200 dark:border-blue-500/20 grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {/* Transitions (active when multi-photo) */}
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                          <SlidersHorizontal className="w-3 h-3 text-[#1877f2]" />
                          Transição entre fotos
                        </span>
                        <div className="grid grid-cols-2 gap-1">
                          {REELS_TRANSITIONS.map((tr) => {
                            const disabled =
                              config.reelsPhotoMode === 'single' ||
                              config.selectedPhotoUrls.length <= 1;
                            const active = config.reelsTransition === tr.id;
                            return (
                              <button
                                key={tr.id}
                                type="button"
                                disabled={disabled}
                                onClick={() =>
                                  setConfig((prev) =>
                                    prev ? { ...prev, reelsTransition: tr.id } : prev
                                  )
                                }
                                className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                                  active && !disabled
                                    ? 'border-[#1877f2] bg-blue-50 dark:bg-[#1877f2]/25 text-[#1877f2] dark:text-white'
                                    : 'border-slate-200 dark:border-blue-500/20 bg-white dark:bg-[#0b162f] text-slate-600 dark:text-slate-300 hover:border-slate-300'
                                }`}
                              >
                                {tr.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Camera Motion */}
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 block">
                          Movimento da foto
                        </span>
                        <div className="grid grid-cols-2 gap-1">
                          {REELS_MOTIONS.map((mt) => {
                            const active = config.reelsMotion === mt.id;
                            return (
                              <button
                                key={mt.id}
                                type="button"
                                onClick={() =>
                                  setConfig((prev) =>
                                    prev ? { ...prev, reelsMotion: mt.id } : prev
                                  )
                                }
                                className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                                  active
                                    ? 'border-[#1877f2] bg-blue-50 dark:bg-[#1877f2]/25 text-[#1877f2] dark:text-white'
                                    : 'border-slate-200 dark:border-blue-500/20 bg-white dark:bg-[#0b162f] text-slate-600 dark:text-slate-300 hover:border-slate-300'
                                }`}
                              >
                                {mt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Kinetic Typography Animation */}
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                          <Sparkles className="w-3 h-3 text-amber-500" />
                          Animação das letras
                        </span>
                        <div className="grid grid-cols-2 gap-1">
                          {REELS_TEXT_ANIMS.map((ta) => {
                            const active = config.reelsTextAnim === ta.id;
                            return (
                              <button
                                key={ta.id}
                                type="button"
                                onClick={() => {
                                  setConfig((prev) =>
                                    prev ? { ...prev, reelsTextAnim: ta.id } : prev
                                  );
                                  setReelsPreviewProgress(0);
                                  setIsPlayingReels(true);
                                }}
                                className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                                  active
                                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                    : 'border-slate-200 dark:border-blue-500/20 bg-white dark:bg-[#0b162f] text-slate-600 dark:text-slate-300 hover:border-slate-300'
                                }`}
                              >
                                {ta.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      {/* Video Export Quality */}
                      <div className="space-y-1.5 sm:col-span-3 pt-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                            Qualidade do vídeo exportado
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                            {(config.reelsQuality || 'fullhd') === 'fullhd'
                              ? '1080×1920 · 30fps · 10 Mbps (máxima nitidez)'
                              : '720×1280 · 30fps · 6 Mbps (arquivo mais leve)'}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {REELS_QUALITIES.map((q) => {
                            const active = (config.reelsQuality || 'fullhd') === q.id;
                            return (
                              <button
                                key={q.id}
                                type="button"
                                onClick={() =>
                                  setConfig((prev) =>
                                    prev ? { ...prev, reelsQuality: q.id } : prev
                                  )
                                }
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                                  active
                                    ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                    : 'border-slate-200 dark:border-blue-500/20 bg-white dark:bg-[#0b162f] text-slate-600 dark:text-slate-300 hover:border-slate-300'
                                }`}
                              >
                                {q.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Row 4: Clean Overlay & Effects Toggles */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs">
                      <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-slate-700 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={config.reelsShowReflections}
                          onChange={(e) =>
                            setConfig((prev) =>
                              prev ? { ...prev, reelsShowReflections: e.target.checked } : prev
                            )
                          }
                          className="accent-amber-500 rounded cursor-pointer"
                        />
                        <span>Reflexos &amp; brilhos metálicos</span>
                      </label>

                      <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-slate-700 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={config.reelsShowSceneCaption}
                          onChange={(e) =>
                            setConfig((prev) =>
                              prev ? { ...prev, reelsShowSceneCaption: e.target.checked } : prev
                            )
                          }
                          className="accent-[#1877f2] rounded cursor-pointer"
                        />
                        <span>Frases animadas nas cenas</span>
                      </label>

                      {config.reelsPhotoMode === 'multi' && config.selectedPhotoUrls.length >= 2 && (
                        <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-slate-700 dark:text-slate-200">
                          <input
                            type="checkbox"
                            checked={config.reelsShowPhotoCounter}
                            onChange={(e) =>
                              setConfig((prev) =>
                                prev ? { ...prev, reelsShowPhotoCounter: e.target.checked } : prev
                              )
                            }
                            className="accent-[#1877f2] rounded cursor-pointer"
                          />
                          <span>Contador (Foto 1/{config.selectedPhotoUrls.length})</span>
                        </label>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Live Preview Canvas Stage */}
            <div className="relative rounded-xl bg-slate-100 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 p-4 sm:p-6 flex items-center justify-center min-h-[420px]">
              <canvas
                ref={stageCanvasRef}
                data-testid="studio-preview-canvas"
                className={`rounded-xl shadow-lg max-w-full ${
                  config.format === 'status-reels'
                    ? 'max-h-[540px] w-auto'
                    : config.format === 'insta-portrait'
                      ? 'max-h-[500px] w-auto'
                      : config.format === 'insta-square'
                        ? 'max-h-[460px] w-auto'
                        : 'w-full max-h-[380px] object-contain'
                }`}
              />

              {isLoadingAssets && (
                <div className="absolute inset-0 bg-slate-950/35 rounded-xl flex items-center justify-center">
                  <div className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Carregando fotos em alta resolução...
                  </div>
                </div>
              )}
            </div>

            {/* Reels Transport & Timeline Scrubber when in Reels Mode */}
            {config.format === 'status-reels' && previewMode === 'reels' && (
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 px-1">
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStepReelsSlide(-1)}
                    title="Cena anterior"
                    aria-label="Cena anterior"
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPlayingReels((p) => !p)}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-[#1877f2] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {isPlayingReels ? (
                      <>
                        <Pause className="w-3.5 h-3.5" /> Pausar
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" /> Play
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepReelsSlide(1)}
                    title="Próxima cena"
                    aria-label="Próxima cena"
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>

                <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums w-10 shrink-0">
                  {(reelsPreviewProgress * config.reelsDurationSec).toFixed(1)}s
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(reelsPreviewProgress * 100)}
                  onChange={(e) => {
                    setIsPlayingReels(false);
                    const next = Number(e.target.value) / 100;
                    setReelsPreviewProgress(next);
                    renderMainStage(next);
                  }}
                  aria-label="Linha do tempo do Reels"
                  className="flex-1 min-w-[120px] accent-[#1877f2] cursor-pointer"
                />
                <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums shrink-0 text-right">
                  {reelsPlaybackState?.photoCounterLabel
                    ? `${reelsPlaybackState.photoCounterLabel} · ${config.reelsDurationSec}s`
                    : `${config.reelsDurationSec}s`}
                </span>
              </div>
            )}

            {/* Video Export Progress */}
            {isExportingVideo && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                  <span>
                    Renderizando vídeo Reels{' '}
                    {(config.reelsQuality || 'fullhd') === 'fullhd' ? 'Full HD 1080p' : 'HD 720p'} · 30fps...
                  </span>
                  <span>{videoExportProgress}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-[#1877f2] transition-all duration-150"
                    style={{ width: `${videoExportProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Export Action Bar */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                data-testid="studio-btn-download-png"
                onClick={() => void handleDownloadActivePng()}
                disabled={isLoadingAssets}
                className="flex-1 min-w-[165px] py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-[#1877f2] dark:hover:bg-[#0f5fc8] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Baixar {activeFormatSpec.shortLabel} (PNG)</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyActivePng()}
                disabled={isLoadingAssets}
                className="py-2.5 px-4 rounded-xl border border-slate-300 dark:border-blue-500/35 bg-white dark:bg-[#050c1d] hover:bg-slate-50 dark:hover:bg-white/5 text-slate-800 dark:text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'image' ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>Copiada!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copiar Imagem</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="studio-btn-export-reels"
                onClick={() => void handleExportReelsVideo()}
                disabled={isExportingVideo || isLoadingAssets}
                className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-fuchsia-600 to-amber-500 hover:opacity-95 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Film className="w-4 h-4" />
                <span>
                  {isExportingVideo
                    ? `Gravando ${videoExportProgress}%`
                    : `Exportar Reels (${config.reelsDurationSec}s)`}
                </span>
              </button>
            </div>
          </div>

          {/* All-4-Formats Same-Pattern Comparison Strip */}
          <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Mesmo padrão em todos os canais
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Clique em qualquer formato para ajustar ou baixe os 4 de uma vez com a mesma identidade visual.
                </p>
              </div>
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                {activeThemeSpec.label}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {CREATIVE_FORMATS.map((fmt) => {
                const selected = config.format === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => {
                      setIsPlayingReels(false);
                      if (fmt.id !== 'status-reels') setPreviewMode('static');
                      setConfig((prev) => (prev ? { ...prev, format: fmt.id } : prev));
                    }}
                    className={`p-2.5 rounded-xl border text-left space-y-2 transition-colors cursor-pointer flex flex-col justify-between ${
                      selected
                        ? 'border-[#1877f2] bg-blue-50/70 dark:bg-blue-500/15'
                        : 'border-slate-200 dark:border-blue-500/20 hover:border-slate-300 dark:hover:border-blue-400/40'
                    }`}
                  >
                    <div className="w-full h-28 rounded-lg bg-slate-100 dark:bg-[#050c1d] flex items-center justify-center p-1.5 overflow-hidden">
                      <canvas
                        ref={(el) => {
                          miniCanvasRefs.current[fmt.id] = el;
                        }}
                        className="max-w-full max-h-full rounded object-contain"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {fmt.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {fmt.ratioLabel} · {fmt.width}×{fmt.height}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>
      )}
    </div>
  );
};
