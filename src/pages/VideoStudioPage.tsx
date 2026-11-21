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
  validateAnimateVideoRequest,
  buildTruckVideoPrompt,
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
  LocalEngineId,
  ColorGradeId,
  SoundtrackId,
} from '../utils/localVideoEngines';
import type {
  PoolPublicSnapshot,
  PoolStrategy,
  FailoverAttemptRecord,
} from '../utils/videoAccountPool';
import { compressImageFileToDataUrl } from '../utils/memoryOptimization';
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
  Volume2,
  Palette,
} from 'lucide-react';

type VideoEngineMode = 'local' | 'gemini';
type GenerationFormatMode = '16:9' | '9:16' | 'both';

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
  extraUrls?: string[];
  priceText: string;
  subtitle: string;
  badge: string;
  whatsapp: string;
}

const RESOLUTION_OPTIONS: readonly {
  id: VideoResolution;
  label: string;
  tag: string;
}[] = [
  { id: '720p', label: 'HD 720p', tag: 'Mais rápido' },
  { id: '1080p', label: 'Full HD 1080p', tag: 'Recomendado' },
  { id: '1440p', label: '2K QHD 1440p', tag: 'Máxima nitidez' },
] as const;

const EDITORIAL_STYLES: readonly {
  id: EditorialOverlayStyle;
  label: string;
  desc: string;
}[] = [
  { id: 'cinema', label: 'Editorial Cinema', desc: 'Sem balão · degradê limpo' },
  { id: 'strip', label: 'Faixa Automotiva', desc: 'Rodapé reto de ponta a ponta' },
  { id: 'minimal', label: 'Minimalista', desc: 'Foco total no veículo' },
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

async function urlToDataUrl(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export const VideoStudioPage: React.FC = () => {
  const { navigate, showToast, trucks } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const extraFileInputRef = useRef<HTMLInputElement | null>(null);
  const blobUrlsRef = useRef<string[]>([]);

  const [engineMode, setEngineMode] = useState<VideoEngineMode>('local');

  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [extraPhotos, setExtraPhotos] = useState<string[]>([]);
  const [photoLabel, setPhotoLabel] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);

  const [formatMode, setFormatMode] = useState<GenerationFormatMode>('16:9');
  const [resolution, setResolution] = useState<VideoResolution>('1080p');
  const [localEngineId, setLocalEngineId] = useState<LocalEngineId>('parallax-3d');
  const [colorGrade, setColorGrade] = useState<ColorGradeId>('natural');
  const [soundtrack, setSoundtrack] = useState<SoundtrackId>('commercial-beat');
  const [duration, setDuration] = useState<VideoDuration>('5s');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(VIDEO_MOTION_PRESETS[0].id);
  const [prompt, setPrompt] = useState<string>(VIDEO_MOTION_PRESETS[0].prompt);

  // Clean editorial overlay settings (zero rounded bubbles)
  const [overlay, setOverlay] = useState<LocalVideoOverlayInfo>({
    enabled: true,
    style: 'cinema',
    badge: 'DESTAQUE',
    title: 'Mercedes-Benz Actros 2651',
    priceText: 'R$ 680.000',
    subtitle: '2023 · 85.000 km · São Paulo - SP',
    whatsapp: '(11) 4002-8922',
  });

  // Multi-account pool state for Gemini mode (strictly server-managed)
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

  const previewAspectRatio: VideoAspectRatio = formatMode === '9:16' ? '9:16' : '16:9';
  const currentDims = getCanvasDimensions(previewAspectRatio, resolution);
  const allLocalPhotos = photoDataUrl ? [photoDataUrl, ...extraPhotos] : [];

  useEffect(() => {
    return () => {
      for (const url of blobUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      blobUrlsRef.current = [];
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
      // Ignore storage access restrictions
    }
  }, []);

  // Optional preset query params when opened from Admin Technical Video Guide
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
      if (durParam === '5s' || durParam === '8s') {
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

  // Preserve high source resolution (up to 2560px @ 94%) for Full HD & 2K crispness
  const processPrimaryFile = async (file: File) => {
    setErrorMessage(null);
    const compressed = await compressImageFileToDataUrl(file, 2560, 0.94);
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
          const extras: string[] = [];
          for (const extraFile of files.slice(1, 5)) {
            const c = await compressImageFileToDataUrl(extraFile, 2560, 0.92);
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
        const added: string[] = [];
        for (const f of files.slice(0, 4)) {
          const c = await compressImageFileToDataUrl(f, 2560, 0.92);
          if (c) added.push(c);
        }
        if (added.length > 0) {
          setExtraPhotos((prev) => [...prev, ...added].slice(0, 4));
          showToast(`${added.length} foto(s) adicionada(s) em alta resolução.`, 'success');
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

  const handleSelectPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    const found = VIDEO_MOTION_PRESETS.find((p) => p.id === presetId);
    if (found) {
      setPrompt(found.prompt);
    }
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

        blobUrlsRef.current.push(rendered.videoUrl);

        const engineMeta = LOCAL_VIDEO_ENGINES.find((eng) => eng.id === rendered.engineId);
        const formatTag =
          rendered.extension === 'mp4' ? 'MP4 H.264 (Facebook · Reels · WhatsApp)' : 'WebM';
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
          accountLabel: `${engineMeta?.name || 'Motor Local'} · ${rendered.resolution.toUpperCase()} · ${formatTag}${rendered.hasAudio ? ' · Com Áudio' : ''}`,
        };

        createdClips.push(newClip);
        setActiveClip(newClip);
        setClipsHistory((prev) => [newClip, ...prev].slice(0, 8));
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
        : `Vídeo ${createdClips[0]?.resolutionLabel} gerado e pronto para baixar!`,
      'success'
    );
  };

  const runGeminiGeneration = async (targetRatios: VideoAspectRatio[], finalPrompt: string) => {
    const firstValidation = validateAnimateVideoRequest({
      imageDataUrl: photoDataUrl,
      prompt: finalPrompt,
      aspectRatio: targetRatios[0],
      duration,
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
          ? `Gerando clipe IA ${idx + 1}/${targetRatios.length} (${ratio})...`
          : `Animando vídeo com Gemini (${ratio})...`
      );

      const result = await animateImageToVideo({
        imageDataUrl: photoDataUrl,
        prompt: firstValidation.value.prompt,
        aspectRatio: ratio,
        duration,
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
        lastError = result.error || 'Não foi possível gerar o vídeo. Tente novamente.';
        break;
      }

      const newClip: GeneratedClip = {
        id: `clip-${Date.now()}-${idx}`,
        videoUrl: result.videoUrl,
        mimeType: result.mimeType || 'video/mp4',
        extension: 'mp4',
        aspectRatio: result.aspectRatio || ratio,
        resolutionLabel: ratio === '9:16' ? '720×1280' : '1280×720',
        duration: (result.duration as VideoDuration) || duration,
        prompt: firstValidation.value.prompt,
        sourcePreview: photoDataUrl,
        createdAt: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        engine: 'gemini',
        accountLabel: result.usedAccountLabel,
        attemptsCount: result.attemptsCount,
      };

      createdClips.push(newClip);
      setActiveClip(newClip);
      setClipsHistory((prev) => [newClip, ...prev].slice(0, 8));
    }

    setIsGenerating(false);
    setQueueProgress('');

    if (lastError) {
      setErrorMessage(lastError);
      showToast(lastError, 'error');
      return;
    }

    showToast('Vídeo gerado com sucesso!', 'success');
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGenerating) return;

    const targetRatios: VideoAspectRatio[] =
      formatMode === 'both' ? ['16:9', '9:16'] : [formatMode];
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
      formatMode === 'both' ? ['16:9', '9:16'] : [formatMode];
    const finalPrompt = buildTruckVideoPrompt(prompt, selectedPresetId);
    await runLocalGeneration(targetRatios, finalPrompt);
  };

  const handleFacebookExportSuccess = useCallback(
    (result: FacebookExportResult) => {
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
        accountLabel: `Facebook ${result.format} · ${(result.bitrateKbps / 1000).toFixed(1)} Mbps · ${result.fps} fps CFR · ${result.brand}`,
        customFilename: result.filename,
      };
      setClipsHistory((prev) => [fbClip, ...prev].slice(0, 8));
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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Sleek Flat Studio Toolbar Header (No bloated rounded hero banner) */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-blue-500/20">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="btn-modern-link text-xs font-bold text-[#38bdf8] hover:text-white gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Portal
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/guia-video')}
              className="text-xs font-bold text-slate-300 hover:text-white underline decoration-slate-500/70 underline-offset-4 cursor-pointer transition-colors"
            >
              Guia Técnico MP4 (Facebook / Redes)
            </button>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Estúdio de Vídeo
            </h1>
            <span className="text-xs font-semibold text-slate-400">
              Full HD 1080p &amp; 2K · 16:9 e 9:16 · Visual editorial limpo
            </span>
          </div>
        </div>

        {/* Clean Segmented Engine Toggle */}
        <div
          role="group"
          aria-label="Motor de geração de vídeo"
          className="grid grid-cols-2 sm:inline-flex items-center p-1 rounded-xl bg-[#071128] border border-blue-500/25 w-full sm:w-auto"
        >
          <button
            type="button"
            onClick={() => {
              setEngineMode('local');
              setErrorMessage(null);
              setLastFailoverTrail([]);
            }}
            aria-pressed={engineMode === 'local'}
            className={`px-3 py-2 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              engineMode === 'local'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Cpu className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Local Grátis</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEngineMode('gemini');
              setErrorMessage(null);
            }}
            aria-pressed={engineMode === 'gemini'}
            className={`px-3 py-2 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              engineMode === 'gemini'
                ? 'bg-[#1d4ed8] text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              Gemini ({pool ? `${pool.availableAccounts}/${pool.totalAccounts}` : '—'})
            </span>
          </button>
        </div>
      </div>

      {/* Multi-Account Pool Strip (Visible only in Gemini Mode — strictly server-managed secrets) */}
      {engineMode === 'gemini' && (
        <section
          aria-label="Contas de geração de vídeo e rodízio automático"
          className="bg-[#09132b] p-4 sm:p-5 rounded-xl border border-blue-500/25 space-y-3.5"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h2 className="text-sm font-black text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#38bdf8]" />
                <span>Multi-Contas &amp; Troca Automática</span>
                <span className="text-[11px] font-bold text-[#fde047]">· Exige chave paga</span>
              </h2>
              <p className="text-xs text-slate-400">
                Troca instantânea para a próxima conta em caso de cota (429) ou erro no servidor.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-[#050c1d] rounded-lg border border-blue-500/25">
                <button
                  type="button"
                  disabled={updatingPool}
                  onClick={() => void handleChangeStrategy('round-robin')}
                  aria-pressed={pool?.strategy !== 'failover'}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    pool?.strategy !== 'failover'
                      ? 'bg-[#1d4ed8] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Shuffle className="w-3.5 h-3.5" /> Rodízio Automático
                </button>
                <button
                  type="button"
                  disabled={updatingPool}
                  onClick={() => void handleChangeStrategy('failover')}
                  aria-pressed={pool?.strategy === 'failover'}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    pool?.strategy === 'failover'
                      ? 'bg-[#1d4ed8] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Failover Inteligente
                </button>
              </div>

              {hasCoolingAccounts && (
                <button
                  type="button"
                  disabled={updatingPool}
                  onClick={() => void handleResetCooldowns()}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/40 text-[#fde047] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reativar Contas
                </button>
              )}

              <button
                type="button"
                onClick={() => void loadPool()}
                aria-label="Atualizar status das contas de vídeo"
                className="p-2 rounded-lg bg-[#050c1d] border border-blue-500/30 text-[#38bdf8] hover:text-white cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${updatingPool ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {pool && pool.accounts.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => setPreferredAccountId('auto')}
                aria-pressed={preferredAccountId === 'auto'}
                className={`p-3 rounded-lg border text-left transition-colors cursor-pointer space-y-1 ${
                  preferredAccountId === 'auto'
                    ? 'bg-blue-600/20 border-[#38bdf8] text-white'
                    : 'bg-[#050c1d] border-blue-500/20 text-slate-300 hover:border-blue-400/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold">Seleção Automática</span>
                  <span className="text-[11px] font-bold text-[#4ade80]">Auto</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">
                  Alterna entre as {pool.totalAccounts} conta(s) do servidor.
                </p>
              </button>

              {pool.accounts.map((acc) => {
                const selected = preferredAccountId === acc.id;
                const statusText =
                  acc.status === 'disponivel'
                    ? 'Disponível'
                    : acc.status === 'erro_autenticacao'
                      ? 'Verificar chave'
                      : `Pausa (${acc.cooldownRemainingSec}s)`;
                const statusClass =
                  acc.status === 'disponivel'
                    ? 'text-[#4ade80]'
                    : acc.status === 'erro_autenticacao'
                      ? 'text-red-400'
                      : 'text-[#fde047]';

                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setPreferredAccountId(acc.id)}
                    aria-pressed={selected}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer space-y-1 ${
                      selected
                        ? 'bg-blue-600/20 border-[#38bdf8] text-white'
                        : 'bg-[#050c1d] border-blue-500/20 text-slate-200 hover:border-blue-400/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold truncate">{acc.label}</span>
                      <span className={`text-[11px] font-bold shrink-0 tabular-nums ${statusClass}`}>
                        {statusText}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                      <span>{acc.envVar}</span>
                      <span>
                        {acc.successCount} ok · {acc.failureCount} falhas
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-lg bg-[#050c1d] border border-blue-500/20 p-3.5 text-xs text-slate-300">
              Cadastre suas chaves pagas em <strong className="text-white">Settings &gt; Secrets</strong> (
              <code className="text-[#38bdf8]">GEMINI_API_KEY</code>,{' '}
              <code className="text-[#38bdf8]">GEMINI_API_KEY_2</code>...) ou use o modo{' '}
              <strong className="text-[#4ade80]">Local Grátis (Sem API)</strong>.
            </div>
          )}
        </section>
      )}

      {/* Main 2-Column Studio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Sharp Studio Controls */}
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-5 bg-[#09132b] p-5 rounded-xl border border-blue-500/20 flex flex-col justify-between space-y-5"
        >
          <div className="space-y-5">
            {/* 1. Photo Upload */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                  1. {engineMode === 'local' ? 'Fotos do Veículo (até 5)' : 'Foto do Veículo'}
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
                multiple={engineMode === 'local'}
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
                aria-label="Adicionar fotos extras ao carrossel do vídeo"
              />

              {photoDataUrl ? (
                <div className="space-y-2">
                  <div className="rounded-lg overflow-hidden border border-blue-500/30 bg-[#040a18]">
                    <div className="aspect-video w-full overflow-hidden">
                      <img
                        src={photoDataUrl}
                        alt={photoLabel || 'Foto selecionada'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="px-3 py-2 bg-[#050c1d] border-t border-blue-500/20 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-200 truncate">
                        {photoLabel || 'Foto carregada'}
                        {engineMode === 'local' && extraPhotos.length > 0
                          ? ` (+${extraPhotos.length})`
                          : ''}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {engineMode === 'local' && extraPhotos.length < 4 && (
                          <button
                            type="button"
                            onClick={() => extraFileInputRef.current?.click()}
                            className="text-[11px] font-bold text-[#4ade80] hover:text-white bg-emerald-950/60 px-2.5 py-1 rounded-md border border-emerald-500/35 flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Foto
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="text-[11px] font-bold text-[#38bdf8] hover:text-white bg-[#0b1836] px-2.5 py-1 rounded-md border border-blue-500/30 cursor-pointer"
                        >
                          Trocar
                        </button>
                      </div>
                    </div>
                  </div>

                  {engineMode === 'local' && extraPhotos.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                      {extraPhotos.map((src, i) => (
                        <div
                          key={`extra-${i}`}
                          className="relative w-18 h-12 rounded-md overflow-hidden border border-blue-500/30 shrink-0 bg-black"
                        >
                          <img
                            src={src}
                            alt={`Cena extra ${i + 2}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            aria-label={`Remover foto extra ${i + 2}`}
                            onClick={() =>
                              setExtraPhotos((prev) => prev.filter((_, idx) => idx !== i))
                            }
                            className="absolute top-0.5 right-0.5 bg-black/80 text-red-400 hover:text-white rounded p-0.5 cursor-pointer"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      ))}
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
                  className={`rounded-lg border border-dashed p-6 text-center transition-colors ${
                    isDragging
                      ? 'border-[#38bdf8] bg-blue-950/40'
                      : 'border-blue-500/35 bg-[#050c1d] hover:border-[#38bdf8]/70'
                  }`}
                >
                  <Upload className="w-6 h-6 text-[#38bdf8] mx-auto mb-2" />
                  <p className="text-xs font-bold text-white">
                    Arraste fotos em alta resolução ou clique para enviar
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    JPG, PNG ou WebP · Preserva até 2560px de nitidez
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-3 bg-[#1d4ed8] hover:bg-[#2563eb] text-white px-4 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" /> Escolher Fotos
                  </button>
                </div>
              )}

              {/* Quick Catalog Sample Picker */}
              <div className="space-y-1.5 pt-0.5">
                <span className="text-[11px] font-bold text-slate-400 block">
                  Carregar anúncio do catálogo:
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {catalogSamples.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => void handlePickSample(sample)}
                      className="bg-[#050c1d] rounded-lg border border-blue-500/20 hover:border-[#38bdf8]/60 overflow-hidden text-left group cursor-pointer transition-colors"
                    >
                      <div className="aspect-[16/10] bg-slate-950 overflow-hidden">
                        <img
                          src={sample.url}
                          alt={sample.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      </div>
                      <div className="px-2 py-1 text-[10.5px] font-bold text-slate-200 group-hover:text-[#fde047] truncate">
                        {sample.label}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 2. Format & Resolution */}
            <div className="space-y-3">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300 block">
                2. Formato &amp; Resolução
              </span>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setFormatMode('16:9')}
                  aria-pressed={formatMode === '16:9'}
                  className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    formatMode === '16:9'
                      ? 'bg-blue-600/20 border-[#38bdf8] text-white'
                      : 'bg-[#050c1d] border-blue-500/20 text-slate-300 hover:border-blue-400/50'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    <Monitor className="w-3.5 h-3.5 text-[#38bdf8]" /> 16:9
                  </div>
                  <div className="text-[10.5px] text-slate-400 mt-0.5">Portal · YouTube</div>
                </button>

                <button
                  type="button"
                  onClick={() => setFormatMode('9:16')}
                  aria-pressed={formatMode === '9:16'}
                  className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    formatMode === '9:16'
                      ? 'bg-blue-600/20 border-[#38bdf8] text-white'
                      : 'bg-[#050c1d] border-blue-500/20 text-slate-300 hover:border-blue-400/50'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    <Smartphone className="w-3.5 h-3.5 text-[#fde047]" /> 9:16
                  </div>
                  <div className="text-[10.5px] text-slate-400 mt-0.5">Reels · Status</div>
                </button>

                <button
                  type="button"
                  onClick={() => setFormatMode('both')}
                  aria-pressed={formatMode === 'both'}
                  className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    formatMode === 'both'
                      ? 'bg-blue-600/20 border-[#38bdf8] text-white'
                      : 'bg-[#050c1d] border-blue-500/20 text-slate-300 hover:border-blue-400/50'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    <Layers className="w-3.5 h-3.5 text-[#4ade80]" /> Duplo
                  </div>
                  <div className="text-[10.5px] text-slate-400 mt-0.5">16:9 + 9:16</div>
                </button>
              </div>

              {/* Resolution Quality Picker (Local Mode) */}
              {engineMode === 'local' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-300 flex items-center gap-1">
                      <SlidersHorizontal className="w-3 h-3 text-[#38bdf8]" /> Qualidade de Exportação
                    </span>
                    <span className="font-bold text-[#4ade80] tabular-nums">
                      {currentDims.width}×{currentDims.height} px · 30fps
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#050c1d] rounded-lg border border-blue-500/20">
                    {RESOLUTION_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setResolution(opt.id)}
                        aria-pressed={resolution === opt.id}
                        className={`py-1.5 px-2 rounded-md text-center transition-colors cursor-pointer ${
                          resolution === opt.id
                            ? 'bg-[#1d4ed8] text-white'
                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <div className="text-[11px] font-extrabold">{opt.label}</div>
                        <div className="text-[9.5px] opacity-80">{opt.tag}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Duration */}
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#050c1d] rounded-lg border border-blue-500/20">
                {(['5s', '8s', '10s'] as VideoDuration[]).map((dur) => (
                  <button
                    key={dur}
                    type="button"
                    onClick={() => setDuration(dur)}
                    aria-pressed={duration === dur}
                    className={`py-1.5 rounded-md text-xs font-extrabold transition-colors cursor-pointer tabular-nums flex items-center justify-center gap-1 ${
                      duration === dur
                        ? 'bg-[#1d4ed8] text-white'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Clock className="w-3 h-3 opacity-80" />
                    {dur === '5s' ? '5s' : dur === '8s' ? '8s' : '10s'}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Zero-API Local Motors, Color Grading & Soundtrack */}
            {engineMode === 'local' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                    3. Motor de Efeitos (Sem API · 4 Motores)
                  </span>
                  <span className="text-[11px] font-bold text-[#4ade80]">100% Local</span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {LOCAL_VIDEO_ENGINES.map((eng) => (
                    <button
                      key={eng.id}
                      type="button"
                      onClick={() => setLocalEngineId(eng.id)}
                      aria-pressed={localEngineId === eng.id}
                      className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer space-y-0.5 ${
                        localEngineId === eng.id
                          ? 'bg-emerald-600/20 border-[#4ade80] text-white'
                          : 'bg-[#050c1d] border-blue-500/20 text-slate-300 hover:border-blue-400/50'
                      }`}
                    >
                      <div className="text-xs font-extrabold truncate">{eng.name}</div>
                      <div className="text-[10px] font-bold text-[#38bdf8]">{eng.tag}</div>
                      <div className="text-[10px] text-slate-400 line-clamp-2 leading-snug">
                        {eng.description}
                      </div>
                    </button>
                  ))}
                </div>

                {/* Color Grade bar */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1">
                    <Palette className="w-3 h-3 text-[#fde047]" /> Cor Cinematográfica
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-[#050c1d] rounded-lg border border-blue-500/20">
                    {COLOR_GRADE_PRESETS.map((grade) => (
                      <button
                        key={grade.id}
                        type="button"
                        onClick={() => setColorGrade(grade.id)}
                        aria-pressed={colorGrade === grade.id}
                        className={`py-1.5 px-2 rounded text-[11px] font-bold transition-colors cursor-pointer truncate ${
                          colorGrade === grade.id
                            ? 'bg-[#1d4ed8] text-white'
                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        {grade.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Soundtrack bar */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1">
                    <Volume2 className="w-3 h-3 text-[#4ade80]" /> Trilha Sonora Local (Embutida)
                  </span>
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#050c1d] rounded-lg border border-blue-500/20">
                    {SOUNDTRACK_PRESETS.map((track) => (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => setSoundtrack(track.id)}
                        aria-pressed={soundtrack === track.id}
                        className={`py-1.5 px-2 rounded-md text-center transition-colors cursor-pointer ${
                          soundtrack === track.id
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <div className="text-[11px] font-extrabold truncate">{track.label}</div>
                        <div className="text-[9.5px] opacity-80 truncate">{track.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 4. Camera Motion & Editorial Typography */}
            <div className="space-y-3">
              <label
                htmlFor="video-motion-prompt"
                className="text-xs font-extrabold uppercase tracking-wider text-slate-300 block"
              >
                {engineMode === 'local' ? '4. Movimento & Design Editorial' : '3. Movimento da Câmera'}
              </label>

              <div className="grid grid-cols-2 gap-2">
                {VIDEO_MOTION_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    aria-pressed={selectedPresetId === preset.id}
                    className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      selectedPresetId === preset.id
                        ? 'bg-blue-600/20 border-[#38bdf8] text-white'
                        : 'bg-[#050c1d] border-blue-500/20 text-slate-300 hover:border-blue-400/50'
                    }`}
                  >
                    <div className="text-xs font-extrabold">{preset.label}</div>
                    <div className="text-[10.5px] text-slate-400 line-clamp-1">{preset.shortDesc}</div>
                  </button>
                ))}
              </div>

              {engineMode === 'gemini' ? (
                <textarea
                  id="video-motion-prompt"
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Descreva o movimento de câmera desejado..."
                  className="w-full bg-[#050c1d] border border-blue-500/25 rounded-lg p-3 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#38bdf8]"
                />
              ) : (
                <div className="rounded-lg bg-[#050c1d] border border-blue-500/20 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                      <Type className="w-3.5 h-3.5 text-[#fde047]" />
                      Informações no Vídeo (Sem Balão)
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={overlay.enabled}
                      onClick={() => setOverlay((prev) => ({ ...prev, enabled: !prev.enabled }))}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold transition-colors cursor-pointer ${
                        overlay.enabled
                          ? 'bg-emerald-600/25 border border-emerald-400/50 text-[#4ade80]'
                          : 'bg-slate-800 border border-slate-600 text-slate-300'
                      }`}
                    >
                      {overlay.enabled ? 'Ativado' : 'Oculto'}
                    </button>
                  </div>

                  {overlay.enabled && (
                    <>
                      {/* Editorial Overlay Style Selector */}
                      <div className="grid grid-cols-3 gap-1.5">
                        {EDITORIAL_STYLES.map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => setOverlay((prev) => ({ ...prev, style: st.id }))}
                            aria-pressed={overlay.style === st.id}
                            className={`px-2 py-1.5 rounded-md border text-left transition-colors cursor-pointer ${
                              overlay.style === st.id
                                ? 'bg-blue-600/25 border-[#38bdf8] text-white'
                                : 'bg-[#09132b] border-blue-500/20 text-slate-300 hover:text-white'
                            }`}
                          >
                            <div className="text-[11px] font-extrabold truncate">{st.label}</div>
                            <div className="text-[9.5px] text-slate-400 truncate">{st.desc}</div>
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="sm:col-span-2">
                          <label htmlFor="overlay-title" className="text-[10.5px] font-bold text-slate-400 block mb-0.5">
                            Modelo / Título
                          </label>
                          <input
                            id="overlay-title"
                            type="text"
                            value={overlay.title}
                            onChange={(e) => setOverlay((prev) => ({ ...prev, title: e.target.value }))}
                            className="w-full bg-[#09132b] border border-blue-500/25 rounded-md px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#38bdf8]"
                          />
                        </div>

                        <div>
                          <label htmlFor="overlay-price" className="text-[10.5px] font-bold text-slate-400 block mb-0.5">
                            Preço
                          </label>
                          <input
                            id="overlay-price"
                            type="text"
                            value={overlay.priceText}
                            onChange={(e) => setOverlay((prev) => ({ ...prev, priceText: e.target.value }))}
                            className="w-full bg-[#09132b] border border-blue-500/25 rounded-md px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#38bdf8]"
                          />
                        </div>

                        <div>
                          <label htmlFor="overlay-badge" className="text-[10.5px] font-bold text-slate-400 block mb-0.5">
                            Etiqueta Editorial
                          </label>
                          <input
                            id="overlay-badge"
                            type="text"
                            value={overlay.badge}
                            onChange={(e) => setOverlay((prev) => ({ ...prev, badge: e.target.value }))}
                            className="w-full bg-[#09132b] border border-blue-500/25 rounded-md px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#38bdf8]"
                          />
                        </div>

                        <div>
                          <label htmlFor="overlay-subtitle" className="text-[10.5px] font-bold text-slate-400 block mb-0.5">
                            Ano · KM · Cidade
                          </label>
                          <input
                            id="overlay-subtitle"
                            type="text"
                            value={overlay.subtitle}
                            onChange={(e) => setOverlay((prev) => ({ ...prev, subtitle: e.target.value }))}
                            className="w-full bg-[#09132b] border border-blue-500/25 rounded-md px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#38bdf8]"
                          />
                        </div>

                        <div>
                          <label htmlFor="overlay-whatsapp" className="text-[10.5px] font-bold text-slate-400 block mb-0.5">
                            WhatsApp
                          </label>
                          <input
                            id="overlay-whatsapp"
                            type="text"
                            value={overlay.whatsapp}
                            onChange={(e) => setOverlay((prev) => ({ ...prev, whatsapp: e.target.value }))}
                            className="w-full bg-[#09132b] border border-blue-500/25 rounded-md px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#38bdf8]"
                          />
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={isGenerating}
            className="btn-modern-cta btn-modern-cta-green w-full bg-gradient-to-b from-[#25d366] via-[#1db954] to-[#15803d] disabled:opacity-60 text-white font-extrabold py-3.5 rounded-xl text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer"
          >
            {isGenerating ? (
              <>
                <RefreshCw className="w-4.5 h-4.5 animate-spin" />
                <span className="tabular-nums">
                  {queueProgress || 'Renderizando...'}{' '}
                  {engineMode === 'local' ? `${renderPercent}%` : `${elapsedSeconds}s`}
                </span>
              </>
            ) : (
              <>
                <Film className="w-4.5 h-4.5" />
                <span>
                  {engineMode === 'local'
                    ? formatMode === 'both'
                      ? `Gerar Pacote Duplo ${resolution.toUpperCase()} (${duration})`
                      : `Gerar Vídeo ${resolution.toUpperCase()} (${formatMode} · ${duration})`
                    : formatMode === 'both'
                      ? `Gerar Pacote Duplo Gemini (${duration})`
                      : `Gerar Vídeo Gemini (${formatMode} · ${duration})`}
                </span>
              </>
            )}
          </button>
        </form>

        {/* Right Column: Large Crisp Video Monitor & History */}
        <div className="lg:col-span-7 lg:sticky lg:top-24 bg-[#09132b] p-5 rounded-xl border border-blue-500/20 flex flex-col space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Play className="w-3.5 h-3.5 text-[#38bdf8]" />
              <span>Monitor &amp; Resultado</span>
            </h2>
            <span className="text-xs font-bold text-[#4ade80] tabular-nums">
              {activeClip
                ? `${activeClip.resolutionLabel} · ${activeClip.aspectRatio} · ${activeClip.duration}`
                : engineMode === 'local'
                  ? `${currentDims.width}×${currentDims.height} · ${formatMode === 'both' ? '16:9 + 9:16' : previewAspectRatio} · ${duration}`
                  : `${formatMode === 'both' ? '16:9 + 9:16' : previewAspectRatio} · ${duration}`}
            </span>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-red-950/60 border border-red-500/45 text-red-100 flex items-start gap-3"
            >
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-2 text-xs leading-relaxed w-full">
                <div className="font-extrabold text-white">Não foi possível gerar o vídeo</div>
                <p>{errorMessage}</p>
                {lastFailoverTrail.length > 0 && (
                  <div className="text-[11px] text-red-200/90 space-y-0.5">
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
                    <Cpu className="w-3.5 h-3.5" /> Gerar Agora em {resolution.toUpperCase()} Local Grátis
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Crisp Cinema Monitor Stage */}
          <div className="rounded-lg bg-[#030814] border border-blue-500/25 p-3 sm:p-4 flex items-center justify-center min-h-[380px]">
            {isGenerating ? (
              <div className="text-center space-y-3 py-10 max-w-sm w-full">
                <RefreshCw className="w-8 h-8 text-[#38bdf8] animate-spin mx-auto" />
                <div className="space-y-1.5">
                  <h3 className="text-sm font-black text-white">
                    {engineMode === 'local'
                      ? `Renderizando vídeo ${resolution.toUpperCase()} no navegador`
                      : 'Renderizando vídeo com Gemini'}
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
                className={`w-full flex flex-col items-center space-y-3.5 ${
                  activeClip.aspectRatio === '9:16'
                    ? 'max-w-[300px]'
                    : activeClip.aspectRatio === '4:5'
                      ? 'max-w-[340px]'
                      : activeClip.aspectRatio === '1:1'
                        ? 'max-w-[380px]'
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
                  <div className="space-y-0.5">
                    <span className="text-[#4ade80] font-bold flex items-center gap-1.5 tabular-nums">
                      <CheckCircle2 className="w-4 h-4" />
                      Pronto · {activeClip.resolutionLabel} · {activeClip.duration}
                    </span>
                    {activeClip.accountLabel && (
                      <div className="text-[11px] text-slate-400">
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
                    className="bg-[#1d4ed8] hover:bg-[#2563eb] text-white px-4 py-2 rounded-lg font-extrabold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Download className="w-4 h-4" /> Baixar Vídeo (.{activeClip.extension})
                  </a>
                </div>
              </div>
            ) : (
              <div className="text-center space-y-3.5 py-8 max-w-sm">
                <div
                  className={`mx-auto rounded-lg border border-dashed border-blue-400/35 bg-[#060f24] flex flex-col items-center justify-center overflow-hidden ${
                    previewAspectRatio === '9:16' ? 'w-32 h-56' : 'w-72 h-40'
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
                      <ImageIcon className="w-7 h-7 text-blue-400/60 mb-1.5" />
                      <span className="text-xs font-extrabold text-slate-300 tabular-nums">
                        {currentDims.width}×{currentDims.height}
                      </span>
                    </>
                  )}
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-extrabold text-white">
                    {photoDataUrl
                      ? `Pronto para renderizar em ${currentDims.width}×${currentDims.height}`
                      : 'Selecione ou envie uma foto para começar'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Tipografia editorial limpa sobre degradê cinematográfico — sem balões nem caixas bloqueando o veículo.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Dedicated Facebook Export Module (4:5 & 1:1 + Ideal Bitrate + Essential MP4 Metadata) */}
          <FacebookVideoExportPanel
            activeClip={activeClip}
            defaultTitle={overlay.title || photoLabel || 'Anúncio Caminhões à Venda'}
            defaultComment={facebookDefaultComment}
            onExportSuccess={handleFacebookExportSuccess}
            onNotify={showToast}
          />

          {/* Pacote de Divulgação: Optimized Video + AI Captions formatted for Facebook, Instagram & WhatsApp */}
          <PromoKitPanel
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

          {/* Session History */}
          <div className="space-y-2.5 pt-3 border-t border-blue-500/20">
            <div className="flex items-center justify-between text-xs">
              <span className="font-extrabold text-slate-200">
                Vídeos Gerados na Sessão ({clipsHistory.length})
              </span>
              <span className="text-[11px] text-slate-400">Clique para rever ou baixar</span>
            </div>

            {clipsHistory.length === 0 ? (
              <p className="text-xs text-slate-400 bg-[#050c1d] rounded-lg p-3.5 border border-blue-500/15">
                Seus vídeos aparecerão aqui assim que forem renderizados.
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
                        ? 'border-[#38bdf8] bg-blue-950/50'
                        : 'border-blue-500/20 bg-[#050c1d] hover:border-blue-400/50'
                    }`}
                  >
                    <div className="aspect-video bg-black relative overflow-hidden">
                      <img
                        src={clip.sourcePreview}
                        alt="Miniatura do vídeo gerado"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover opacity-85"
                      />
                      <span className="absolute bottom-1 right-1 bg-black/80 text-white text-[10px] font-bold px-1.5 py-0.5 rounded tabular-nums">
                        {clip.resolutionLabel}
                      </span>
                    </div>
                    <div className="px-2 py-1 text-[10.5px] font-bold text-slate-300 truncate">
                      {clip.aspectRatio} · {clip.duration} · {clip.createdAt}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
