import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import {
  animateImageToVideo,
  fetchVideoAccountsPool,
  updateVideoPoolStrategy,
  resetVideoPoolCooldowns,
} from '../services/geminiService';
import {
  VIDEO_MOTION_PRESETS,
  VideoAspectRatio,
  VideoDuration,
  VideoAiResolution,
  validateAnimateVideoRequest,
  buildTruckVideoPrompt,
  getAiResolutionDimensionsLabel,
} from '../utils/videoAnimation';
import {
  renderLocalVideoInBrowser,
  LocalVideoOverlayInfo,
  VideoResolution,
  EditorialOverlayStyle,
  getCanvasDimensions,
  formatBrWhatsappDisplay,
} from '../utils/localVideoRenderer';
import {
  LOCAL_VIDEO_ENGINES,
  COLOR_GRADE_PRESETS,
  SOUNDTRACK_PRESETS,
  STUDIO_QUICK_STYLES,
  findMatchingQuickStyleId,
  LocalEngineId,
  ColorGradeId,
  SoundtrackId,
  StudioQuickStyleSpec,
} from '../utils/localVideoEngines';
import type {
  PoolPublicSnapshot,
  PoolStrategy,
  FailoverAttemptRecord,
} from '../utils/videoAccountPool';
import { compressImageFileToDataUrl } from '../utils/memoryOptimization';
import {
  BoundedLruCache,
  BlobUrlRegistry,
  MAX_SESSION_VIDEO_CLIPS,
  MAX_CACHED_SAMPLE_IMAGES,
  computeOptimalUploadMaxEdge,
} from '../utils/videoMemoryCache';
import {
  FacebookVideoExportPanel,
  FacebookExportResult,
} from '../components/FacebookVideoExportPanel';
import { PromoKitPanel } from '../components/PromoKitPanel';
import type { FacebookExportFormat } from '../utils/facebookVideoExport';
import {
  Upload,
  Film,
  Download,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Monitor,
  Smartphone,
  Clock,
  Play,
  ArrowLeft,
  Image as ImageIcon,
  Layers,
  Shuffle,
  ShieldCheck,
  RotateCcw,
  Cpu,
  Plus,
  Type,
  Sparkles,
  SlidersHorizontal,
  ChevronDown,
  Lock,
  Package,
  Facebook,
  History,
  GripVertical,
} from 'lucide-react';
import { reorderPhotoList } from '../utils/socialCreativeStudio';

type VideoEngineMode = 'local' | 'gemini';
type GenerationFormatMode = '16:9' | '9:16' | 'both';
type OutputDockTab = 'promo' | 'facebook' | 'history';

interface GeneratedClip {
  id: string;
  videoUrl: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  aspectRatio: VideoAspectRatio | FacebookExportFormat;
  resolutionLabel: string;
  duration: string;
  prompt: string;
  sourcePreview: string;
  createdAt: string;
  engine: VideoEngineMode;
  accountLabel?: string;
  attemptsCount?: number;
  customFilename?: string;
}

interface CatalogQuickSample {
  id: string;
  label: string;
  url: string;
  priceText: string;
  subtitle: string;
  badge: string;
  whatsapp: string;
}

const LOCAL_RESOLUTION_OPTIONS: readonly {
  id: VideoResolution;
  label: string;
  tag: string;
}[] = [
  { id: '720p', label: 'HD 720p', tag: 'Mais rápido' },
  { id: '1080p', label: 'Full HD 1080p', tag: 'Recomendado' },
  { id: '1440p', label: '2K QHD 1440p', tag: 'Máxima nitidez' },
] as const;

const AI_RESOLUTION_OPTIONS: readonly {
  id: VideoAiResolution;
  label: string;
  tag: string;
}[] = [
  { id: '720p', label: 'HD 720p', tag: 'Mais rápido' },
  { id: '1080p', label: 'Full HD 1080p', tag: 'Recomendado' },
  { id: '4k', label: '4K Ultra HD', tag: 'Máxima nitidez' },
] as const;

const EDITORIAL_STYLES: readonly {
  id: EditorialOverlayStyle;
  label: string;
}[] = [
  { id: 'cinema', label: 'Cinema' },
  { id: 'strip', label: 'Faixa' },
  { id: 'minimal', label: 'Minimalista' },
] as const;

const FALLBACK_CATALOG_SAMPLES: readonly CatalogQuickSample[] = [
  {
    id: 'sample-actros',
    label: 'Mercedes-Benz Actros 2651',
    url: '/src/assets/images/truck_actros_white_1794670547112.jpg',
    priceText: 'R$ 680.000',
    subtitle: '2023 · 85.000 km · São Paulo - SP',
    badge: 'REVISADO',
    whatsapp: '(11) 4002-8922',
  },
  {
    id: 'sample-scania',
    label: 'Scania 114 360',
    url: '/src/assets/images/truck_scania_blue_1794670549072.jpg',
    priceText: 'R$ 200.000',
    subtitle: '2000 · 640.000 km · São Paulo - SP',
    badge: 'DESTAQUE',
    whatsapp: '(11) 4002-8922',
  },
  {
    id: 'sample-cargo',
    label: 'Ford Cargo 2932',
    url: '/src/assets/images/truck_ford_cargo_white_1794670549348.jpg',
    priceText: 'R$ 245.000',
    subtitle: '2014 · 410.000 km · Campinas - SP',
    badge: 'OPORTUNIDADE',
    whatsapp: '(11) 4002-8922',
  },
] as const;

const sampleImageCache = new BoundedLruCache<string, string>(MAX_CACHED_SAMPLE_IMAGES);

async function urlToDataUrl(url: string): Promise<string | null> {
  const cached = sampleImageCache.get(url);
  if (cached) return cached;

  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    const encoded = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    if (encoded) {
      sampleImageCache.set(url, encoded);
    }
    return encoded;
  } catch {
    return null;
  }
}

export const VideoStudioPage: React.FC = () => {
  const { navigate, showToast, trucks, currentUser, userRole } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const extraFileInputRef = useRef<HTMLInputElement | null>(null);
  const blobRegistryRef = useRef<BlobUrlRegistry>(new BlobUrlRegistry());
  const [cacheResetToken, setCacheResetToken] = useState(0);

  // Default to Estúdio Local (immediate, zero API cost) with Gemini IA 1080p/4K one click away
  const [engineMode, setEngineMode] = useState<VideoEngineMode>('local');

  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [extraPhotos, setExtraPhotos] = useState<string[]>([]);
  const [photoLabel, setPhotoLabel] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);
  const [draggedSeqIdx, setDraggedSeqIdx] = useState<number | null>(null);
  const [dragOverSeqIdx, setDragOverSeqIdx] = useState<number | null>(null);

  const handleReorderVideoSequence = useCallback((fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    const all = [photoDataUrl, ...extraPhotos].filter(Boolean);
    if (all.length < 2) return;
    const reordered = reorderPhotoList(all, fromIdx, toIdx);
    setPhotoDataUrl(reordered[0] || '');
    setExtraPhotos(reordered.slice(1));
  }, [photoDataUrl, extraPhotos]);

  const [formatMode, setFormatMode] = useState<GenerationFormatMode>('9:16');
  const [resolution, setResolution] = useState<VideoResolution>('1080p');
  const [aiResolution, setAiResolution] = useState<VideoAiResolution>('1080p');
  const [localEngineId, setLocalEngineId] = useState<LocalEngineId>('parallax-3d');
  const [colorGrade, setColorGrade] = useState<ColorGradeId>('showroom');
  const [soundtrack, setSoundtrack] = useState<SoundtrackId>('commercial-beat');
  const [duration, setDuration] = useState<VideoDuration>('5s');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('reels-dynamic');
  const [prompt, setPrompt] = useState<string>(VIDEO_MOTION_PRESETS[0].prompt);

  // Clean collapsible states to prevent button/submenu overload
  const [showOverlayFields, setShowOverlayFields] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [activeDockTab, setActiveDockTab] = useState<OutputDockTab>('promo');

  const [overlay, setOverlay] = useState<LocalVideoOverlayInfo>({
    enabled: true,
    style: 'cinema',
    badge: 'DESTAQUE',
    title: 'Mercedes-Benz Actros 2651',
    priceText: 'R$ 680.000',
    subtitle: '2023 · 85.000 km · São Paulo - SP',
    whatsapp: '(11) 4002-8922',
  });

  // Multi-account pool state for Gemini mode
  const [pool, setPool] = useState<PoolPublicSnapshot | null>(null);
  const [preferredAccountId, setPreferredAccountId] = useState<string>('auto');
  const [updatingPool, setUpdatingPool] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [renderPercent, setRenderPercent] = useState(0);
  const [queueProgress, setQueueProgress] = useState<string>('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFailoverTrail, setLastFailoverTrail] = useState<FailoverAttemptRecord[]>([]);
  const [activeClip, setActiveClip] = useState<GeneratedClip | null>(null);
  const [clipsHistory, setClipsHistory] = useState<GeneratedClip[]>([]);
  const [lastFacebookExport, setLastFacebookExport] = useState<FacebookExportResult | null>(null);
  const [selectedListingUrl, setSelectedListingUrl] = useState<string>('');

  const previewAspectRatio: VideoAspectRatio = formatMode === '16:9' ? '16:9' : '9:16';
  const currentLocalDims = getCanvasDimensions(previewAspectRatio, resolution);
  const currentDimsLabel =
    engineMode === 'local'
      ? `${currentLocalDims.width}×${currentLocalDims.height}`
      : getAiResolutionDimensionsLabel(previewAspectRatio, aiResolution);
  const allLocalPhotos = photoDataUrl ? [photoDataUrl, ...extraPhotos] : [];

  const activeQuickStyleId = findMatchingQuickStyleId({
    engineId: localEngineId,
    colorGrade,
    motionPresetId: selectedPresetId,
    soundtrack,
    overlayStyle: overlay.style,
  });

  useEffect(() => {
    const retainedUrls: Array<string | null | undefined> = [
      activeClip?.videoUrl,
      lastFacebookExport?.videoUrl,
      ...clipsHistory.map((c) => c.videoUrl),
    ];
    blobRegistryRef.current.retainOnly(retainedUrls);
  }, [activeClip, lastFacebookExport, clipsHistory]);

  useEffect(() => {
    const registry = blobRegistryRef.current;
    return () => {
      registry.revokeAll();
    };
  }, []);

  const loadPool = useCallback(async () => {
    const snapshot = await fetchVideoAccountsPool();
    if (snapshot) {
      setPool(snapshot);
    }
  }, []);

  useEffect(() => {
    void loadPool();
  }, [loadPool]);

  useEffect(() => {
    try {
      const preloaded = sessionStorage.getItem('cv_video_studio_photo');
      if (preloaded) {
        sessionStorage.removeItem('cv_video_studio_photo');
        if (preloaded.startsWith('data:image/')) {
          setPhotoDataUrl(preloaded);
          setPhotoLabel('Foto importada do anúncio');
        } else {
          urlToDataUrl(preloaded).then((converted) => {
            if (converted) {
              setPhotoDataUrl(converted);
              setPhotoLabel('Foto importada do anúncio');
            }
          });
        }
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const aspectParam = params.get('aspect');
      const resParam = params.get('res');
      const durParam = params.get('dur');

      if (aspectParam === '16:9' || aspectParam === '9:16') {
        setFormatMode(aspectParam);
      }
      if (resParam === '720p' || resParam === '1080p' || resParam === '1440p') {
        setResolution(resParam);
      }
      if (resParam === '720p' || resParam === '1080p' || resParam === '4k') {
        setAiResolution(resParam);
      }
      if (durParam === '5s' || durParam === '8s' || durParam === '10s') {
        setDuration(durParam);
      }
    } catch {
      // Ignore malformed query string
    }
  }, []);

  useEffect(() => {
    if (!isGenerating) {
      setElapsedSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isGenerating]);

  const catalogSamples: CatalogQuickSample[] = React.useMemo(() => {
    const fromTrucks: CatalogQuickSample[] = trucks
      .filter((t) => t.imagens?.[0]?.image_url)
      .slice(0, 3)
      .map((t) => ({
        id: t.id,
        label: `${t.marca} ${t.modelo}`,
        url: t.imagens[0].image_url,
        priceText: `R$ ${t.preco.toLocaleString('pt-BR')}`,
        subtitle: `${t.ano_modelo} · ${t.quilometragem.toLocaleString('pt-BR')} km · ${t.cidade} - ${t.estado}`,
        badge: t.destaque ? 'DESTAQUE' : 'VERIFICADO',
        whatsapp: formatBrWhatsappDisplay(t.whatsapp || t.telefone || '(11) 4002-8922'),
      }));
    return fromTrucks.length >= 2 ? fromTrucks : [...FALLBACK_CATALOG_SAMPLES];
  }, [trucks]);

  const handleApplyQuickStyle = (style: StudioQuickStyleSpec) => {
    setLocalEngineId(style.engineId);
    setColorGrade(style.colorGrade);
    setSelectedPresetId(style.motionPresetId);
    setSoundtrack(style.soundtrack);
    setOverlay((prev) => ({ ...prev, style: style.overlayStyle }));
    const found = VIDEO_MOTION_PRESETS.find((p) => p.id === style.motionPresetId);
    if (found) {
      setPrompt(found.prompt);
    }
  };

  const handleSelectAiPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    const found = VIDEO_MOTION_PRESETS.find((p) => p.id === presetId);
    if (found) {
      setPrompt(found.prompt);
    }
  };

  const handleChangeStrategy = async (strategy: PoolStrategy) => {
    setUpdatingPool(true);
    const updated = await updateVideoPoolStrategy(strategy);
    setUpdatingPool(false);
    if (updated) {
      setPool(updated);
      showToast(
        strategy === 'round-robin'
          ? 'Modo Rodízio Automático ativado entre as contas.'
          : 'Modo Failover Inteligente ativado.',
        'info'
      );
    }
  };

  const handleResetCooldowns = async () => {
    setUpdatingPool(true);
    const updated = await resetVideoPoolCooldowns();
    setUpdatingPool(false);
    if (updated) {
      setPool(updated);
      showToast('Contas em pausa reativadas.', 'success');
    }
  };

  const processPrimaryFile = async (file: File) => {
    setErrorMessage(null);
    const maxEdge =
      engineMode === 'local' ? computeOptimalUploadMaxEdge(resolution) : 1920;
    const compressed = await compressImageFileToDataUrl(file, maxEdge, 0.92);
    if (!compressed) {
      setErrorMessage('Formato de arquivo inválido. Envie uma imagem JPG, PNG ou WebP.');
      showToast('Selecione uma imagem válida (JPG, PNG ou WebP).', 'warning');
      return;
    }
    setPhotoDataUrl(compressed);
    setPhotoLabel(file.name);
    showToast('Foto em alta resolução carregada!', 'success');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      void (async () => {
        await processPrimaryFile(files[0]);
        if (files.length > 1) {
          const maxEdge =
            engineMode === 'local' ? computeOptimalUploadMaxEdge(resolution) : 1600;
          const extras: string[] = [];
          const maxExtra = engineMode === 'local' ? 4 : 3;
          for (const extraFile of files.slice(1, maxExtra + 1)) {
            const c = await compressImageFileToDataUrl(extraFile, maxEdge, 0.9);
            if (c) extras.push(c);
          }
          if (extras.length > 0) {
            setExtraPhotos(extras);
          }
        }
      })();
    }
    e.target.value = '';
  };

  const handleAddExtraPhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      void (async () => {
        const maxEdge =
          engineMode === 'local' ? computeOptimalUploadMaxEdge(resolution) : 1600;
        const maxExtra = engineMode === 'local' ? 4 : 3;
        const added: string[] = [];
        for (const f of files.slice(0, maxExtra)) {
          const c = await compressImageFileToDataUrl(f, maxEdge, 0.9);
          if (c) added.push(c);
        }
        if (added.length > 0) {
          setExtraPhotos((prev) => [...prev, ...added].slice(0, maxExtra));
          showToast(`${added.length} foto(s) adicionada(s) ao vídeo.`, 'success');
        }
      })();
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processPrimaryFile(file);
    }
  };

  const handlePickSample = async (sample: CatalogQuickSample) => {
    setErrorMessage(null);
    let primaryUrl: string | null = sample.url;
    if (!sample.url.startsWith('data:image/')) {
      primaryUrl = await urlToDataUrl(sample.url);
    }
    if (!primaryUrl) {
      setErrorMessage('Não foi possível carregar esta foto de exemplo.');
      return;
    }
    setPhotoDataUrl(primaryUrl);
    setPhotoLabel(sample.label);
    setExtraPhotos([]);
    setOverlay((prev) => ({
      ...prev,
      title: sample.label,
      priceText: sample.priceText,
      subtitle: sample.subtitle,
      badge: sample.badge,
      whatsapp: formatBrWhatsappDisplay(sample.whatsapp),
    }));
    if (!sample.id.startsWith('sample-')) {
      setSelectedListingUrl(`${window.location.origin}/caminhoes/${sample.id}`);
    } else {
      setSelectedListingUrl(window.location.origin);
    }

    showToast(`"${sample.label}" carregado no estúdio.`, 'info');
  };

  const runLocalGeneration = async (targetRatios: VideoAspectRatio[], finalPrompt: string) => {
    if (!photoDataUrl) {
      const msg = 'Selecione ou envie ao menos uma foto do veículo antes de gerar o vídeo.';
      setErrorMessage(msg);
      showToast(msg, 'warning');
      return;
    }

    setErrorMessage(null);
    setLastFailoverTrail([]);
    setIsGenerating(true);
    setRenderPercent(0);

    const createdClips: GeneratedClip[] = [];
    let renderError: string | null = null;

    for (let idx = 0; idx < targetRatios.length; idx++) {
      const ratio = targetRatios[idx];
      const dims = getCanvasDimensions(ratio, resolution);
      setQueueProgress(
        targetRatios.length > 1
          ? `Renderizando ${idx + 1}/${targetRatios.length} (${dims.width}×${dims.height})...`
          : `Renderizando ${dims.width}×${dims.height} (${resolution.toUpperCase()})...`
      );
      setRenderPercent(0);

      try {
        const rendered = await renderLocalVideoInBrowser({
          photos: allLocalPhotos,
          aspectRatio: ratio,
          resolution,
          duration,
          presetId: selectedPresetId,
          engineId: localEngineId,
          colorGrade,
          soundtrack,
          overlay,
          onProgress: (pct) => setRenderPercent(pct),
          onStageChange: (stage) => setQueueProgress(stage),
        });

        blobRegistryRef.current.register(rendered.videoUrl);

        const engineMeta = LOCAL_VIDEO_ENGINES.find((eng) => eng.id === rendered.engineId);
        const newClip: GeneratedClip = {
          id: `local-clip-${Date.now()}-${idx}`,
          videoUrl: rendered.videoUrl,
          mimeType: rendered.mimeType,
          extension: rendered.extension,
          aspectRatio: rendered.aspectRatio,
          resolutionLabel: `${rendered.width}×${rendered.height}`,
          duration: rendered.duration,
          prompt: finalPrompt,
          sourcePreview: photoDataUrl,
          createdAt: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
          engine: 'local',
          accountLabel: `${engineMeta?.name || 'Estúdio Local'} · ${rendered.resolution.toUpperCase()} · ${rendered.extension === 'mp4' ? 'MP4 H.264' : 'WebM'}${rendered.hasAudio ? ' · Áudio' : ''}`,
        };

        createdClips.push(newClip);
        setActiveClip(newClip);
        setClipsHistory((prev) => [newClip, ...prev].slice(0, MAX_SESSION_VIDEO_CLIPS));
      } catch (err: any) {
        renderError =
          err?.message || 'Não foi possível renderizar o vídeo localmente neste navegador.';
        break;
      }
    }

    setIsGenerating(false);
    setQueueProgress('');
    setRenderPercent(0);

    if (renderError) {
      setErrorMessage(renderError);
      showToast(renderError, 'error');
      return;
    }

    showToast(
      createdClips.length > 1
        ? `Pacote Duplo ${resolution.toUpperCase()} gerado com sucesso!`
        : `Vídeo ${createdClips[0]?.resolutionLabel} gerado com reflexos e movimento duplo!`,
      'success'
    );
  };

  const runGeminiGeneration = async (targetRatios: VideoAspectRatio[], finalPrompt: string) => {
    const firstValidation = validateAnimateVideoRequest({
      imageDataUrl: photoDataUrl,
      extraImageDataUrls: extraPhotos.slice(0, 3),
      prompt: finalPrompt,
      aspectRatio: targetRatios[0],
      duration,
      resolution: aiResolution,
    });

    if (!firstValidation.ok) {
      setErrorMessage(firstValidation.error);
      showToast(firstValidation.error, 'warning');
      return;
    }

    setErrorMessage(null);
    setLastFailoverTrail([]);
    setIsGenerating(true);

    const createdClips: GeneratedClip[] = [];
    let lastError: string | null = null;

    for (let idx = 0; idx < targetRatios.length; idx++) {
      const ratio = targetRatios[idx];
      setQueueProgress(
        targetRatios.length > 1
          ? `Gerando clipe IA ${idx + 1}/${targetRatios.length} (${ratio} · ${aiResolution.toUpperCase()})...`
          : `Gerando vídeo IA ${aiResolution.toUpperCase()} (${ratio})...`
      );

      const result = await animateImageToVideo({
        imageDataUrl: photoDataUrl,
        extraImageDataUrls: extraPhotos.slice(0, 3),
        prompt: firstValidation.value.prompt,
        aspectRatio: ratio,
        duration,
        resolution: aiResolution,
        preferredAccountId: preferredAccountId === 'auto' ? undefined : preferredAccountId,
        strategy: pool?.strategy,
      });

      if (result.pool) {
        setPool(result.pool);
      }
      if (result.failoverTrail && result.failoverTrail.length > 0) {
        setLastFailoverTrail(result.failoverTrail);
      }

      if (result.error || !result.videoUrl) {
        lastError = result.error || 'Não foi possível gerar o vídeo IA. Tente novamente.';
        break;
      }

      const resolvedRes = result.resolution || aiResolution;
      const newClip: GeneratedClip = {
        id: `clip-${Date.now()}-${idx}`,
        videoUrl: result.videoUrl,
        mimeType: result.mimeType || 'video/mp4',
        extension: 'mp4',
        aspectRatio: result.aspectRatio || ratio,
        resolutionLabel: getAiResolutionDimensionsLabel(result.aspectRatio || ratio, resolvedRes),
        duration: (result.duration as VideoDuration) || duration,
        prompt: firstValidation.value.prompt,
        sourcePreview: photoDataUrl,
        createdAt: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        engine: 'gemini',
        accountLabel: `${result.usedAccountLabel || 'Gemini IA'} · ${resolvedRes.toUpperCase()}`,
        attemptsCount: result.attemptsCount,
      };

      createdClips.push(newClip);
      setActiveClip(newClip);
      setClipsHistory((prev) => [newClip, ...prev].slice(0, MAX_SESSION_VIDEO_CLIPS));
    }

    setIsGenerating(false);
    setQueueProgress('');

    if (lastError) {
      setErrorMessage(lastError);
      showToast(lastError, 'error');
      return;
    }

    showToast('Vídeo IA gerado com sucesso!', 'success');
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGenerating) return;

    const targetRatios: VideoAspectRatio[] =
      formatMode === 'both' ? ['9:16', '16:9'] : [formatMode];
    const finalPrompt = buildTruckVideoPrompt(prompt, selectedPresetId);

    if (engineMode === 'local') {
      await runLocalGeneration(targetRatios, finalPrompt);
    } else {
      await runGeminiGeneration(targetRatios, finalPrompt);
    }
  };

  const handleSwitchAndGenerateLocal = async () => {
    setEngineMode('local');
    setErrorMessage(null);
    setLastFailoverTrail([]);
    const targetRatios: VideoAspectRatio[] =
      formatMode === 'both' ? ['9:16', '16:9'] : [formatMode];
    const finalPrompt = buildTruckVideoPrompt(prompt, selectedPresetId);
    await runLocalGeneration(targetRatios, finalPrompt);
  };

  const handleRegisterBlobUrl = useCallback((url: string) => {
    blobRegistryRef.current.register(url);
  }, []);

  const handleClearVideoCache = useCallback(() => {
    const revokedCount = blobRegistryRef.current.revokeAll();
    sampleImageCache.clear();
    setActiveClip(null);
    setClipsHistory([]);
    setLastFacebookExport(null);
    setCacheResetToken((prev) => prev + 1);
    showToast(
      revokedCount > 0
        ? `Cache limpo e ${revokedCount} vídeo(s) liberados da memória!`
        : 'Cache de fotos e memória do estúdio limpos!',
      'success'
    );
  }, [showToast]);

  const handleFacebookExportSuccess = useCallback(
    (result: FacebookExportResult) => {
      blobRegistryRef.current.register(result.videoUrl);
      setLastFacebookExport(result);
      const fbClip: GeneratedClip = {
        id: `fb-clip-${Date.now()}`,
        videoUrl: result.videoUrl,
        mimeType: 'video/mp4',
        extension: 'mp4',
        aspectRatio: result.format,
        resolutionLabel: result.dims,
        duration: result.durationSec > 0 ? `${result.durationSec}s` : duration,
        prompt: result.title,
        sourcePreview: photoDataUrl || activeClip?.sourcePreview || FALLBACK_CATALOG_SAMPLES[0].url,
        createdAt: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        engine: 'local',
        accountLabel: `Facebook ${result.format} · ${(result.bitrateKbps / 1000).toFixed(1)} Mbps · ${result.fps} fps CFR`,
        customFilename: result.filename,
      };
      setClipsHistory((prev) => [fbClip, ...prev].slice(0, MAX_SESSION_VIDEO_CLIPS));
    },
    [activeClip?.sourcePreview, duration, photoDataUrl]
  );

  const facebookDefaultComment = [
    overlay.priceText.trim(),
    overlay.subtitle.trim(),
    overlay.whatsapp.trim() ? `WhatsApp ${formatBrWhatsappDisplay(overlay.whatsapp)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const hasCoolingAccounts = (pool?.accounts || []).some((a) => a.status !== 'disponivel');
  const panelBackRoute = userRole === 'admin' ? '/admin' : '/painel';

  if (!currentUser) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-2xl p-8 text-center space-y-5 shadow-xl">
          <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-600/20 border border-blue-200 dark:border-blue-400/40 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6 text-[#1877f2] dark:text-[#38bdf8]" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-black text-slate-900 dark:text-white">Estúdio de Vídeo Exclusivo do Painel</h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              A criação de vídeos MP4, Exportação para Facebook e o Pacote de Divulgação estão disponíveis somente dentro do Painel do Anunciante ou Painel Administrativo.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="w-full sm:w-auto bg-[#1d4ed8] hover:bg-[#2563eb] text-white px-5 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors"
            >
              Entrar no Painel
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="w-full sm:w-auto bg-slate-100 hover:bg-slate-200 dark:bg-[#050c1d] dark:hover:bg-white/5 border border-slate-200 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors"
            >
              Voltar ao Portal
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="site-container py-6 space-y-5">
      {/* Clean Flat Toolbar Header with Direct Estúdio Local / Vídeo IA Switch */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 pb-4 border-b border-slate-200 dark:border-blue-500/20">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <button
              type="button"
              onClick={() => navigate(panelBackRoute)}
              className="btn-modern-link text-xs font-bold text-[#1877f2] hover:text-blue-800 dark:text-[#38bdf8] dark:hover:text-white gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Painel
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/guia-video')}
              className="text-xs font-bold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white underline decoration-slate-400 dark:decoration-slate-600 underline-offset-4 cursor-pointer transition-colors"
            >
              Guia Técnico MP4
            </button>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              Estúdio de Vídeo
            </h1>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              {engineMode === 'local'
                ? `${resolution.toUpperCase()} · Reflexos reais · Movimento duplo (imagem + câmera)`
                : `${aiResolution.toUpperCase()} IA · Reflexos reais · Movimento duplo (veículo + câmera)`}
            </span>
          </div>
        </div>

        {/* Clean 2-Option Engine Switch (Estúdio Local vs Vídeo IA) */}
        <div
          role="group"
          aria-label="Modo do estúdio de vídeo"
          className="grid grid-cols-2 sm:inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#071128] border border-slate-200 dark:border-blue-500/25 w-full sm:w-auto shrink-0"
        >
          <button
            type="button"
            data-testid="mode-local-btn"
            onClick={() => {
              setEngineMode('local');
              setErrorMessage(null);
              setLastFailoverTrail([]);
            }}
            aria-pressed={engineMode === 'local'}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              engineMode === 'local'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <Cpu className="w-3.5 h-3.5 shrink-0" />
            <span>Estúdio Local</span>
          </button>
          <button
            type="button"
            data-testid="mode-gemini-btn"
            onClick={() => {
              setEngineMode('gemini');
              setErrorMessage(null);
            }}
            aria-pressed={engineMode === 'gemini'}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              engineMode === 'gemini'
                ? 'bg-[#1d4ed8] text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Vídeo IA 4K</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Studio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: 3 Focused Steps + Collapsible Advanced Drawer */}
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-5 bg-white dark:bg-[#09132b] p-5 rounded-xl border border-slate-200 dark:border-blue-500/20 shadow-sm flex flex-col justify-between space-y-5"
        >
          <div className="space-y-5">
            {/* Step 1: Vehicle Photos */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  1. Fotos do Veículo
                </span>
                {photoDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoDataUrl('');
                      setExtraPhotos([]);
                      setPhotoLabel('');
                      setErrorMessage(null);
                    }}
                    className="text-xs font-bold text-red-400 hover:text-red-300 flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Limpar
                  </button>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handleFileChange}
                className="hidden"
                aria-label="Enviar foto do veículo para animar em vídeo"
              />
              <input
                ref={extraFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handleAddExtraPhotos}
                className="hidden"
                aria-label="Adicionar fotos extras ao vídeo"
              />

              {photoDataUrl ? (
                <div className="space-y-2">
                  <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-blue-500/30 bg-slate-100 dark:bg-[#040a18]">
                    <div className="aspect-video w-full overflow-hidden">
                      <img
                        src={photoDataUrl}
                        alt={photoLabel || 'Foto selecionada'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="px-3 py-2 bg-slate-50 dark:bg-[#050c1d] border-t border-slate-200 dark:border-blue-500/20 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {photoLabel || 'Foto carregada'}
                        {extraPhotos.length > 0 ? ` (+${extraPhotos.length})` : ''}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {extraPhotos.length < (engineMode === 'local' ? 4 : 3) && (
                          <button
                            type="button"
                            onClick={() => extraFileInputRef.current?.click()}
                            className="text-[11px] font-bold text-emerald-700 dark:text-[#4ade80] hover:text-emerald-900 dark:hover:text-white bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 rounded-md border border-emerald-200 dark:border-emerald-500/35 flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Foto
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="text-[11px] font-bold text-[#1877f2] dark:text-[#38bdf8] hover:text-blue-900 dark:hover:text-white bg-blue-50 dark:bg-[#0b1836] px-2.5 py-1 rounded-md border border-blue-200 dark:border-blue-500/30 cursor-pointer"
                        >
                          Trocar
                        </button>
                      </div>
                    </div>
                  </div>

                  {extraPhotos.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                        <GripVertical className="w-3 h-3 text-slate-400" />
                        Arraste para definir a ordem das fotos no vídeo:
                      </span>
                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {[photoDataUrl, ...extraPhotos].map((src, seqIdx) => {
                          const isDragged = draggedSeqIdx === seqIdx;
                          const isOver =
                            dragOverSeqIdx === seqIdx &&
                            draggedSeqIdx !== null &&
                            draggedSeqIdx !== seqIdx;
                          return (
                            <div
                              key={`seq-${seqIdx}`}
                              draggable
                              onDragStart={(e) => {
                                setDraggedSeqIdx(seqIdx);
                                e.dataTransfer.effectAllowed = 'move';
                                e.dataTransfer.setData('text/plain', String(seqIdx));
                              }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                                if (dragOverSeqIdx !== seqIdx) setDragOverSeqIdx(seqIdx);
                              }}
                              onDragLeave={() => {
                                if (dragOverSeqIdx === seqIdx) setDragOverSeqIdx(null);
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                const raw = e.dataTransfer.getData('text/plain');
                                const from =
                                  draggedSeqIdx !== null
                                    ? draggedSeqIdx
                                    : Number.parseInt(raw, 10);
                                if (Number.isInteger(from) && from !== seqIdx) {
                                  handleReorderVideoSequence(from, seqIdx);
                                }
                                setDraggedSeqIdx(null);
                                setDragOverSeqIdx(null);
                              }}
                              onDragEnd={() => {
                                setDraggedSeqIdx(null);
                                setDragOverSeqIdx(null);
                              }}
                              title="Arraste para reordenar esta foto no vídeo"
                              className={`relative w-20 h-14 rounded-md overflow-hidden border-2 shrink-0 bg-black select-none cursor-grab active:cursor-grabbing transition-all ${
                                isOver
                                  ? 'border-amber-400 scale-105 ring-2 ring-amber-400/40'
                                  : seqIdx === 0
                                    ? 'border-[#1877f2]'
                                    : 'border-slate-200 dark:border-blue-500/30'
                              } ${isDragged ? 'opacity-45 scale-95' : ''}`}
                            >
                              <img
                                src={src}
                                alt={`Cena ${seqIdx + 1}`}
                                draggable={false}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover pointer-events-none"
                              />
                              <span
                                className={`absolute top-0.5 left-0.5 px-1 py-0.5 rounded text-[9px] font-black leading-none tabular-nums ${
                                  seqIdx === 0
                                    ? 'bg-[#1877f2] text-white'
                                    : 'bg-slate-950/80 text-white'
                                }`}
                              >
                                {seqIdx + 1}
                              </span>
                              {seqIdx > 0 && (
                                <button
                                  type="button"
                                  aria-label={`Remover foto extra ${seqIdx + 1}`}
                                  onClick={() =>
                                    setExtraPhotos((prev) =>
                                      prev.filter((_, idx) => idx !== seqIdx - 1)
                                    )
                                  }
                                  className="absolute top-0.5 right-0.5 bg-black/80 text-red-400 hover:text-white rounded p-0.5 cursor-pointer"
                                >
                                  <Trash2 className="w-2.5 h-2.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`rounded-lg border border-dashed p-5 text-center transition-colors cursor-pointer ${
                    isDragging
                      ? 'border-[#1877f2] bg-blue-50 dark:border-[#38bdf8] dark:bg-blue-950/40'
                      : 'border-slate-300 bg-slate-50 hover:border-[#1877f2] dark:border-blue-500/35 dark:bg-[#050c1d] dark:hover:border-[#38bdf8]/70'
                  }`}
                >
                  <Upload className="w-5 h-5 text-[#1877f2] dark:text-[#38bdf8] mx-auto mb-1.5" />
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Clique ou arraste até {engineMode === 'local' ? '5 fotos' : '4 ângulos'} do caminhão
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    JPG, PNG ou WebP · Alta nitidez preservada
                  </p>
                </div>
              )}

              {/* Compact Catalog Quick-Loader */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">
                  Ou escolha um anúncio do catálogo:
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {catalogSamples.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => void handlePickSample(sample)}
                      className="bg-slate-50 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20 hover:border-[#1877f2] dark:hover:border-[#38bdf8]/60 overflow-hidden text-left group cursor-pointer transition-colors"
                    >
                      <div className="aspect-[16/10] bg-slate-200 dark:bg-slate-950 overflow-hidden">
                        <img
                          src={sample.url}
                          alt={sample.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      </div>
                      <div className="px-2 py-1 text-[10.5px] font-bold text-slate-700 dark:text-slate-200 group-hover:text-[#1877f2] dark:group-hover:text-[#fde047] truncate">
                        {sample.label}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Step 2: Format & Duration */}
            <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-blue-500/15">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  2. Formato &amp; Duração
                </span>
                <span className="text-[11px] font-bold text-emerald-600 dark:text-[#4ade80] tabular-nums">
                  {currentDimsLabel}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20">
                <button
                  type="button"
                  onClick={() => setFormatMode('9:16')}
                  aria-pressed={formatMode === '9:16'}
                    className={`py-2 px-2 rounded-md text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    formatMode === '9:16'
                      ? 'bg-[#1d4ed8] text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/5'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>Reels 9:16</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormatMode('16:9')}
                  aria-pressed={formatMode === '16:9'}
                  className={`py-2 px-2 rounded-md text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    formatMode === '16:9'
                      ? 'bg-[#1d4ed8] text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/5'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5 shrink-0" />
                  <span>16:9</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormatMode('both')}
                  aria-pressed={formatMode === 'both'}
                  className={`py-2 px-2 rounded-md text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    formatMode === 'both'
                      ? 'bg-[#1d4ed8] text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/5'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span>Duplo</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20">
                {(['5s', '8s', '10s'] as VideoDuration[]).map((dur) => (
                  <button
                    key={dur}
                    type="button"
                    onClick={() => setDuration(dur)}
                    aria-pressed={duration === dur}
                    className={`py-1.5 rounded-md text-xs font-extrabold transition-colors cursor-pointer tabular-nums flex items-center justify-center gap-1 ${
                      duration === dur
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/5'
                    }`}
                  >
                    <Clock className="w-3 h-3 opacity-80" />
                    {dur}
                  </button>
                ))}
              </div>
            </div>

            {/* Step 3: Curated 1-Click Styles (Reflections + Dual Motion) */}
            <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-blue-500/15">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  3. Estilo (Reflexos &amp; Movimento)
                </span>
                {engineMode === 'local' && !activeQuickStyleId && (
                  <span className="text-[11px] font-bold text-amber-600 dark:text-[#fde047]">Personalizado</span>
                )}
              </div>

              {engineMode === 'local' ? (
                <div className="grid grid-cols-2 gap-2">
                  {STUDIO_QUICK_STYLES.map((style) => {
                    const selected = activeQuickStyleId === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        data-testid={`quick-style-${style.id}`}
                        onClick={() => handleApplyQuickStyle(style)}
                        aria-pressed={selected}
                        className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer space-y-0.5 ${
                          selected
                            ? 'bg-emerald-50 border-emerald-600 text-emerald-950 dark:bg-emerald-600/20 dark:border-[#4ade80] dark:text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-blue-400 dark:bg-[#050c1d] dark:border-blue-500/20 dark:text-slate-300 dark:hover:border-blue-400/50'
                        }`}
                      >
                        <div className="text-xs font-extrabold truncate">{style.name}</div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 line-clamp-1">
                          {style.tagline}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {VIDEO_MOTION_PRESETS.map((preset) => {
                    const selected = selectedPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`ai-preset-${preset.id}`}
                        onClick={() => handleSelectAiPreset(preset.id)}
                        aria-pressed={selected}
                        className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer space-y-0.5 ${
                          selected
                            ? 'bg-blue-50 border-[#1877f2] text-blue-950 dark:bg-blue-600/20 dark:border-[#38bdf8] dark:text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-blue-400 dark:bg-[#050c1d] dark:border-blue-500/20 dark:text-slate-300 dark:hover:border-blue-400/50'
                        }`}
                      >
                        <div className="text-xs font-extrabold leading-tight">{preset.label}</div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
                          {preset.shortDesc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Compact Collapsible Text Overlay Row (Local Mode) */}
            {engineMode === 'local' && (
              <div className="pt-3 border-t border-slate-200 dark:border-blue-500/15 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowOverlayFields((prev) => !prev)}
                    aria-expanded={showOverlayFields}
                    className="flex items-center gap-1.5 text-left text-xs font-extrabold text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white cursor-pointer min-w-0"
                  >
                    <Type className="w-3.5 h-3.5 text-amber-600 dark:text-[#fde047] shrink-0" />
                    <span className="truncate">
                      Textos no Vídeo:{' '}
                      <span className="font-semibold text-slate-500 dark:text-slate-400">
                        {overlay.title || 'Editar informações'}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                        showOverlayFields ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={overlay.enabled}
                    onClick={() => setOverlay((prev) => ({ ...prev, enabled: !prev.enabled }))}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold transition-colors cursor-pointer shrink-0 ${
                      overlay.enabled
                        ? 'bg-emerald-50 border border-emerald-300 text-emerald-700 dark:bg-emerald-600/20 dark:border-emerald-400/45 dark:text-[#4ade80]'
                        : 'bg-slate-100 border border-slate-300 text-slate-500 dark:bg-slate-800 dark:border-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {overlay.enabled ? 'Ativo' : 'Oculto'}
                  </button>
                </div>

                {showOverlayFields && overlay.enabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <div className="sm:col-span-2">
                      <label htmlFor="overlay-title" className="text-[10.5px] font-bold text-slate-600 dark:text-slate-400 block mb-0.5">
                        Modelo / Título
                      </label>
                      <input
                        id="overlay-title"
                        type="text"
                        value={overlay.title}
                        onChange={(e) => setOverlay((prev) => ({ ...prev, title: e.target.value }))}
                        className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                      />
                    </div>
                    <div>
                      <label htmlFor="overlay-price" className="text-[10.5px] font-bold text-slate-600 dark:text-slate-400 block mb-0.5">
                        Preço
                      </label>
                      <input
                        id="overlay-price"
                        type="text"
                        value={overlay.priceText}
                        onChange={(e) => setOverlay((prev) => ({ ...prev, priceText: e.target.value }))}
                        className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                      />
                    </div>
                    <div>
                      <label htmlFor="overlay-badge" className="text-[10.5px] font-bold text-slate-600 dark:text-slate-400 block mb-0.5">
                        Etiqueta
                      </label>
                      <input
                        id="overlay-badge"
                        type="text"
                        value={overlay.badge}
                        onChange={(e) => setOverlay((prev) => ({ ...prev, badge: e.target.value }))}
                        className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                      />
                    </div>
                    <div>
                      <label htmlFor="overlay-subtitle" className="text-[10.5px] font-bold text-slate-600 dark:text-slate-400 block mb-0.5">
                        Ano · KM · Cidade
                      </label>
                      <input
                        id="overlay-subtitle"
                        type="text"
                        value={overlay.subtitle}
                        onChange={(e) => setOverlay((prev) => ({ ...prev, subtitle: e.target.value }))}
                        className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                      />
                    </div>
                    <div>
                      <label htmlFor="overlay-whatsapp" className="text-[10.5px] font-bold text-slate-600 dark:text-slate-400 block mb-0.5">
                        WhatsApp
                      </label>
                      <input
                        id="overlay-whatsapp"
                        type="text"
                        value={overlay.whatsapp}
                        onChange={(e) => setOverlay((prev) => ({ ...prev, whatsapp: e.target.value }))}
                        className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Collapsible Advanced Drawer (All Fine-Grained Controls Preserved) */}
            <div className="pt-3 border-t border-slate-200 dark:border-blue-500/15">
              <button
                type="button"
                data-testid="studio-advanced-toggle"
                onClick={() => setShowAdvanced((prev) => !prev)}
                aria-expanded={showAdvanced}
                className="w-full flex items-center justify-between gap-2 text-left text-xs font-extrabold text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white py-1 cursor-pointer"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
                  <span className="truncate">
                    {engineMode === 'local'
                      ? 'Personalizar (2K, Cor, Áudio e Motores)'
                      : 'Ajustes Avançados (4K, Prompt e Contas IA)'}
                  </span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                    showAdvanced ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showAdvanced && (
                <div data-testid="studio-advanced-panel" className="pt-3 space-y-4">
                  {engineMode === 'local' ? (
                    <>
                      {/* Local Resolution */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-slate-600 dark:text-slate-400">Resolução</span>
                          <span className="font-bold text-emerald-600 dark:text-[#4ade80] tabular-nums">
                            {currentLocalDims.width}×{currentLocalDims.height} px
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20">
                          {LOCAL_RESOLUTION_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setResolution(opt.id)}
                              aria-pressed={resolution === opt.id}
                              className={`py-1.5 px-2 rounded text-[11px] font-extrabold transition-colors cursor-pointer ${
                                resolution === opt.id
                                  ? 'bg-[#1d4ed8] text-white'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* 4 Local Engines */}
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                          Motor de Efeitos e Reflexos
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {LOCAL_VIDEO_ENGINES.map((eng) => (
                            <button
                              key={eng.id}
                              type="button"
                              onClick={() => setLocalEngineId(eng.id)}
                              aria-pressed={localEngineId === eng.id}
                              className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                                localEngineId === eng.id
                                  ? 'bg-emerald-50 border-emerald-600 text-emerald-950 dark:bg-emerald-600/20 dark:border-[#4ade80] dark:text-white'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-blue-400 dark:bg-[#050c1d] dark:border-blue-500/20 dark:text-slate-300 dark:hover:border-blue-400/50'
                              }`}
                            >
                              <div className="text-[11px] font-extrabold truncate">{eng.name}</div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{eng.tag}</div>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Color Grade */}
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                          Cor Cinematográfica
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20">
                          {COLOR_GRADE_PRESETS.map((grade) => (
                            <button
                              key={grade.id}
                              type="button"
                              onClick={() => setColorGrade(grade.id)}
                              aria-pressed={colorGrade === grade.id}
                              className={`py-1.5 px-1.5 rounded text-[11px] font-bold transition-colors cursor-pointer truncate ${
                                colorGrade === grade.id
                                  ? 'bg-[#1d4ed8] text-white'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                              }`}
                            >
                              {grade.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Soundtrack */}
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                          Trilha Sonora Embutida
                        </span>
                        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20">
                          {SOUNDTRACK_PRESETS.map((track) => (
                            <button
                              key={track.id}
                              type="button"
                              onClick={() => setSoundtrack(track.id)}
                              aria-pressed={soundtrack === track.id}
                              className={`py-1.5 px-2 rounded text-[11px] font-extrabold transition-colors cursor-pointer truncate ${
                                soundtrack === track.id
                                  ? 'bg-emerald-600 text-white'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                              }`}
                            >
                              {track.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Camera Motion & Typography Style */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label htmlFor="adv-motion-select" className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                            Movimento da Câmera
                          </label>
                          <select
                            id="adv-motion-select"
                            value={selectedPresetId}
                            onChange={(e) => handleSelectAiPreset(e.target.value)}
                            className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-lg px-2.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                          >
                            {VIDEO_MOTION_PRESETS.map((preset) => (
                              <option key={preset.id} value={preset.id}>
                                {preset.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                            Design da Tipografia
                          </span>
                          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20">
                            {EDITORIAL_STYLES.map((st) => (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => setOverlay((prev) => ({ ...prev, style: st.id }))}
                                aria-pressed={overlay.style === st.id}
                                className={`py-1 px-1.5 rounded text-[10.5px] font-extrabold transition-colors cursor-pointer truncate ${
                                  overlay.style === st.id
                                    ? 'bg-[#1d4ed8] text-white'
                                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                                }`}
                              >
                                {st.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      {/* AI Resolution: 720p / 1080p / 4K */}
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                          Qualidade de Imagem (Resolução IA)
                        </span>
                        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20">
                          {AI_RESOLUTION_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setAiResolution(opt.id)}
                              aria-pressed={aiResolution === opt.id}
                              className={`py-1.5 px-2 rounded text-center transition-colors cursor-pointer ${
                                aiResolution === opt.id
                                  ? 'bg-[#1d4ed8] text-white'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                              }`}
                            >
                              <div className="text-[11px] font-extrabold">{opt.label}</div>
                              <div className="text-[9.5px] opacity-80">{opt.tag}</div>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Custom Cinema Prompt */}
                      <div className="space-y-1">
                        <label htmlFor="video-motion-prompt" className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                          Direção da Cena (Movimento + Reflexos)
                        </label>
                        <textarea
                          id="video-motion-prompt"
                          rows={3}
                          value={prompt}
                          onChange={(e) => setPrompt(e.target.value)}
                          placeholder="Descreva o movimento do caminhão, reflexos e câmera..."
                          className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-lg p-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                        />
                      </div>

                      {/* Multi-Account Pool Controls */}
                      <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-blue-500/15">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                            Contas IA &amp; Troca Automática
                          </span>
                          <div className="flex items-center gap-1.5">
                            {hasCoolingAccounts && (
                              <button
                                type="button"
                                disabled={updatingPool}
                                onClick={() => void handleResetCooldowns()}
                                className="text-[10.5px] font-bold text-amber-600 dark:text-[#fde047] hover:text-amber-800 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" /> Reativar
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void loadPool()}
                              aria-label="Atualizar status das contas IA"
                              className="p-1 rounded bg-slate-100 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 text-[#1877f2] dark:text-[#38bdf8] hover:text-blue-900 dark:hover:text-white cursor-pointer"
                            >
                              <RefreshCw className={`w-3 h-3 ${updatingPool ? 'animate-spin' : ''}`} />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20">
                          <button
                            type="button"
                            disabled={updatingPool}
                            onClick={() => void handleChangeStrategy('round-robin')}
                            aria-pressed={pool?.strategy !== 'failover'}
                            className={`py-1.5 px-2 rounded text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer ${
                              pool?.strategy !== 'failover'
                                ? 'bg-[#1d4ed8] text-white'
                                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                            }`}
                          >
                            <Shuffle className="w-3 h-3" /> Rodízio
                          </button>
                          <button
                            type="button"
                            disabled={updatingPool}
                            onClick={() => void handleChangeStrategy('failover')}
                            aria-pressed={pool?.strategy === 'failover'}
                            className={`py-1.5 px-2 rounded text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer ${
                              pool?.strategy === 'failover'
                                ? 'bg-[#1d4ed8] text-white'
                                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                            }`}
                          >
                            <ShieldCheck className="w-3 h-3" /> Failover
                          </button>
                        </div>

                        {pool && pool.accounts.length > 0 ? (
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreferredAccountId('auto')}
                              aria-pressed={preferredAccountId === 'auto'}
                              className={`p-2 rounded-lg border text-left text-[11px] cursor-pointer ${
                                preferredAccountId === 'auto'
                                  ? 'bg-blue-50 border-[#1877f2] text-blue-950 dark:bg-blue-600/20 dark:border-[#38bdf8] dark:text-white'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 dark:bg-[#050c1d] dark:border-blue-500/20 dark:text-slate-300'
                              }`}
                            >
                              <div className="font-extrabold">Automático</div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                {pool.availableAccounts}/{pool.totalAccounts} ativa(s)
                              </div>
                            </button>
                            {pool.accounts.map((acc) => (
                              <button
                                key={acc.id}
                                type="button"
                                onClick={() => setPreferredAccountId(acc.id)}
                                aria-pressed={preferredAccountId === acc.id}
                                className={`p-2 rounded-lg border text-left text-[11px] cursor-pointer ${
                                  preferredAccountId === acc.id
                                    ? 'bg-blue-50 border-[#1877f2] text-blue-950 dark:bg-blue-600/20 dark:border-[#38bdf8] dark:text-white'
                                    : 'bg-slate-50 border-slate-200 text-slate-700 dark:bg-[#050c1d] dark:border-blue-500/20 dark:text-slate-300'
                                }`}
                              >
                                <div className="font-extrabold truncate">{acc.label}</div>
                                <div
                                  className={`text-[10px] tabular-nums ${
                                    acc.status === 'disponivel'
                                      ? 'text-emerald-600 dark:text-[#4ade80]'
                                      : acc.status === 'erro_autenticacao'
                                        ? 'text-red-600 dark:text-red-400'
                                        : 'text-amber-600 dark:text-[#fde047]'
                                  }`}
                                >
                                  {acc.status === 'disponivel'
                                    ? 'Disponível'
                                    : acc.status === 'erro_autenticacao'
                                      ? 'Verificar chave'
                                      : `Pausa (${acc.cooldownRemainingSec}s)`}
                                </div>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Cadastre <code className="text-[#1877f2] dark:text-[#38bdf8]">GEMINI_API_KEY</code> nos segredos do servidor para usar Vídeo IA 4K.
                          </p>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Single Dominant Primary CTA */}
          <button
            type="submit"
            disabled={isGenerating}
            data-testid="generate-video-btn"
            className="btn-modern-cta btn-modern-cta-green w-full bg-gradient-to-b from-[#25d366] via-[#1db954] to-[#15803d] disabled:opacity-60 text-white font-extrabold py-3.5 rounded-xl text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer"
          >
            {isGenerating ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span className="tabular-nums">
                  {queueProgress || 'Renderizando...'}{' '}
                  {engineMode === 'local' ? `${renderPercent}%` : `${elapsedSeconds}s`}
                </span>
              </>
            ) : (
              <>
                {engineMode === 'local' ? (
                  <Film className="w-4 h-4" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>
                  {engineMode === 'local'
                    ? formatMode === 'both'
                      ? `Gerar Pacote Duplo MP4 (${duration})`
                      : `Gerar Vídeo MP4 (${formatMode} · ${duration})`
                    : formatMode === 'both'
                      ? `Gerar Pacote Duplo IA ${aiResolution.toUpperCase()} (${duration})`
                      : `Gerar Vídeo IA ${aiResolution.toUpperCase()} (${formatMode} · ${duration})`}
                </span>
              </>
            )}
          </button>
        </form>

        {/* Right Column: Cinema Monitor + Unified 3-Tab Action Dock */}
        <div className="lg:col-span-7 lg:sticky lg:top-24 bg-white dark:bg-[#09132b] p-5 rounded-xl border border-slate-200 dark:border-blue-500/20 shadow-sm flex flex-col space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
              <Play className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
              <span>Monitor</span>
            </h2>
            <span className="text-xs font-bold text-emerald-600 dark:text-[#4ade80] tabular-nums">
              {activeClip
                ? `${activeClip.resolutionLabel} · ${activeClip.aspectRatio} · ${activeClip.duration}`
                : `${currentDimsLabel} · ${formatMode === 'both' ? '9:16 + 16:9' : previewAspectRatio} · ${duration}`}
            </span>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900 dark:bg-red-950/60 dark:border-red-500/45 dark:text-red-100 flex items-start gap-3"
            >
              <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-2 text-xs leading-relaxed w-full">
                <div className="font-extrabold text-red-950 dark:text-white">Não foi possível gerar o vídeo</div>
                <p>{errorMessage}</p>
                {lastFailoverTrail.length > 0 && (
                  <div className="text-[11px] text-red-700 dark:text-red-200/90 space-y-0.5">
                    {lastFailoverTrail.map((step, i) => (
                      <div key={`${step.accountId}-${i}`}>
                        • {step.accountLabel}: {step.reason || 'Falha na requisição'}
                      </div>
                    ))}
                  </div>
                )}
                {engineMode === 'gemini' && photoDataUrl && (
                  <button
                    type="button"
                    onClick={() => void handleSwitchAndGenerateLocal()}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Cpu className="w-3.5 h-3.5" /> Gerar Agora no Estúdio Local ({resolution.toUpperCase()})
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Crisp Cinema Monitor Stage */}
          <div className="rounded-lg bg-[#030814] border border-slate-800 dark:border-blue-500/25 p-3 sm:p-4 flex items-center justify-center min-h-[340px]">
            {isGenerating ? (
              <div className="text-center space-y-3 py-8 max-w-sm w-full">
                <RefreshCw className="w-8 h-8 text-[#38bdf8] animate-spin mx-auto" />
                <div className="space-y-1.5">
                  <h3 className="text-sm font-black text-white">
                    {engineMode === 'local'
                      ? `Renderizando MP4 ${resolution.toUpperCase()} com reflexos`
                      : `Gerando vídeo IA ${aiResolution.toUpperCase()}`}
                  </h3>
                  <p className="text-xs text-slate-400">{queueProgress || 'Preparando quadros...'}</p>
                  {engineMode === 'local' ? (
                    <div className="space-y-1 pt-1">
                      <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#25d366] to-[#38bdf8] transition-all duration-150"
                          style={{ width: `${renderPercent}%` }}
                        />
                      </div>
                      <div className="text-xs font-extrabold text-[#4ade80] tabular-nums">
                        {renderPercent}% concluído
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs font-bold text-[#38bdf8] tabular-nums">
                      {elapsedSeconds}s
                    </div>
                  )}
                </div>
              </div>
            ) : activeClip ? (
              <div
                className={`w-full flex flex-col items-center space-y-3 ${
                  activeClip.aspectRatio === '9:16'
                    ? 'max-w-[270px]'
                    : activeClip.aspectRatio === '4:5'
                      ? 'max-w-[310px]'
                      : activeClip.aspectRatio === '1:1'
                        ? 'max-w-[350px]'
                        : 'max-w-full'
                }`}
              >
                <div
                  className={`w-full rounded-md overflow-hidden bg-black border border-white/15 shadow-2xl ${
                    activeClip.aspectRatio === '9:16'
                      ? 'aspect-[9/16]'
                      : activeClip.aspectRatio === '4:5'
                        ? 'aspect-[4/5]'
                        : activeClip.aspectRatio === '1:1'
                          ? 'aspect-square'
                          : 'aspect-video'
                  }`}
                >
                  <video
                    key={activeClip.id}
                    data-testid="generated-video-player"
                    src={activeClip.videoUrl}
                    controls
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="w-full flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <span className="text-[#4ade80] font-bold flex items-center gap-1.5 tabular-nums">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      Pronto · {activeClip.resolutionLabel} · {activeClip.duration}
                    </span>
                    {activeClip.accountLabel && (
                      <div className="text-[11px] text-slate-400 truncate">
                        {activeClip.accountLabel}
                      </div>
                    )}
                  </div>
                  <a
                    href={activeClip.videoUrl}
                    download={
                      activeClip.customFilename ||
                      `caminhao-${activeClip.resolutionLabel.replace('×', 'x')}-${activeClip.aspectRatio.replace(':', 'x')}.${activeClip.extension}`
                    }
                    className="bg-[#1d4ed8] hover:bg-[#2563eb] text-white px-3.5 py-2 rounded-lg font-extrabold inline-flex items-center gap-1.5 transition-colors shrink-0"
                  >
                    <Download className="w-4 h-4" /> Baixar (.{activeClip.extension})
                  </a>
                </div>
              </div>
            ) : (
              <div className="text-center space-y-3 py-6 max-w-sm">
                <div
                  className={`mx-auto rounded-lg border border-dashed border-blue-400/35 bg-[#060f24] flex flex-col items-center justify-center overflow-hidden ${
                    previewAspectRatio === '9:16' ? 'w-28 h-48' : 'w-68 h-38'
                  }`}
                >
                  {photoDataUrl ? (
                    <img
                      src={photoDataUrl}
                      alt="Prévia do enquadramento"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover opacity-90"
                    />
                  ) : (
                    <>
                      <ImageIcon className="w-6 h-6 text-blue-400/60 mb-1" />
                      <span className="text-xs font-extrabold text-slate-300 tabular-nums">
                        {currentDimsLabel}
                      </span>
                    </>
                  )}
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-extrabold text-white">
                    {photoDataUrl
                      ? `Pronto para gerar em ${currentDimsLabel}`
                      : 'Escolha uma foto ao lado para começar'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Reflexos dinâmicos na lataria e faróis · movimento de imagem e câmera · MP4 H.264 pronto para redes.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Unified 3-Tab Output Dock (Promo Kit · Facebook Export · Session & Cache) */}
          <div className="pt-2 border-t border-slate-200 dark:border-blue-500/20 space-y-4">
            <div
              role="tablist"
              aria-label="Ações do vídeo gerado"
              className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20"
            >
              <button
                type="button"
                role="tab"
                data-testid="dock-tab-promo"
                aria-selected={activeDockTab === 'promo'}
                onClick={() => setActiveDockTab('promo')}
                className={`py-2 px-2 rounded-md text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeDockTab === 'promo'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/5'
                }`}
              >
                <Package className="w-3.5 h-3.5 shrink-0" />
                <span>Divulgação</span>
              </button>

              <button
                type="button"
                role="tab"
                data-testid="dock-tab-facebook"
                aria-selected={activeDockTab === 'facebook'}
                onClick={() => setActiveDockTab('facebook')}
                className={`py-2 px-2 rounded-md text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeDockTab === 'facebook'
                    ? 'bg-[#1877F2] text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/5'
                }`}
              >
                <Facebook className="w-3.5 h-3.5 shrink-0" />
                <span>Facebook{lastFacebookExport ? ` (${lastFacebookExport.format})` : ''}</span>
              </button>

              <button
                type="button"
                role="tab"
                data-testid="dock-tab-history"
                aria-selected={activeDockTab === 'history'}
                onClick={() => setActiveDockTab('history')}
                className={`py-2 px-2 rounded-md text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                  activeDockTab === 'history'
                    ? 'bg-[#1d4ed8] text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/5'
                }`}
              >
                <History className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Sessão ({clipsHistory.length}/{MAX_SESSION_VIDEO_CLIPS})
                </span>
              </button>
            </div>

            {activeDockTab === 'promo' && (
              <PromoKitPanel
                embedded
                activeClip={activeClip}
                facebookExport={lastFacebookExport}
                photoDataUrl={photoDataUrl}
                vehicleInfo={{
                  title: overlay.title || photoLabel || 'Anúncio Caminhões à Venda',
                  priceText: overlay.priceText,
                  subtitle: overlay.subtitle,
                  badge: overlay.badge,
                  whatsapp: formatBrWhatsappDisplay(overlay.whatsapp),
                  listingUrl: selectedListingUrl || window.location.origin,
                }}
                onNotify={showToast}
              />
            )}

            {activeDockTab === 'facebook' && (
              <FacebookVideoExportPanel
                embedded
                activeClip={activeClip}
                defaultTitle={overlay.title || photoLabel || 'Anúncio Caminhões à Venda'}
                defaultComment={facebookDefaultComment}
                cacheResetToken={cacheResetToken}
                onRegisterBlobUrl={handleRegisterBlobUrl}
                onExportSuccess={handleFacebookExportSuccess}
                onNotify={showToast}
              />
            )}

            {activeDockTab === 'history' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600 dark:text-slate-300 font-semibold">
                    Últimos {MAX_SESSION_VIDEO_CLIPS} vídeos mantidos em cache leve do navegador.
                  </span>
                  <button
                    type="button"
                    data-testid="clear-video-cache-btn"
                    onClick={handleClearVideoCache}
                    className="text-[11px] font-bold text-slate-600 hover:text-red-700 dark:text-slate-300 dark:hover:text-white bg-slate-100 hover:bg-red-50 dark:bg-[#050c1d] dark:hover:bg-red-950/50 border border-slate-200 dark:border-blue-500/25 hover:border-red-300 dark:hover:border-red-400/40 px-2.5 py-1.5 rounded-md inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3 text-slate-400" />
                    Limpar Cache
                  </button>
                </div>

                {clipsHistory.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#050c1d] rounded-lg p-4 border border-slate-200 dark:border-blue-500/15 text-center">
                    Seus vídeos gerados aparecerão aqui para rever ou baixar com 1 clique.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {clipsHistory.map((clip) => (
                      <button
                        key={clip.id}
                        type="button"
                        onClick={() => setActiveClip(clip)}
                        className={`rounded-lg overflow-hidden border text-left transition-colors cursor-pointer ${
                          activeClip?.id === clip.id
                            ? 'border-[#1877f2] bg-blue-50 dark:border-[#38bdf8] dark:bg-blue-950/50'
                            : 'border-slate-200 bg-slate-50 hover:border-blue-400 dark:border-blue-500/20 dark:bg-[#050c1d] dark:hover:border-blue-400/50'
                        }`}
                      >
                        <div className="aspect-video bg-black relative overflow-hidden">
                          <img
                            src={clip.sourcePreview}
                            alt="Miniatura do vídeo gerado"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover opacity-85"
                          />
                          <span className="absolute bottom-1 right-1 bg-black/80 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded tabular-nums">
                            {clip.aspectRatio} · {clip.duration}
                          </span>
                        </div>
                        <div className="px-2 py-1.5 text-[10.5px] text-slate-700 dark:text-slate-300 flex items-center justify-between gap-1 tabular-nums">
                          <span className="truncate font-bold">{clip.resolutionLabel}</span>
                          <span className="text-slate-500 dark:text-slate-400 shrink-0">{clip.createdAt}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
