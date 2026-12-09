import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  Sparkles,
  Upload,
  Download,
  Copy,
  Check,
  RefreshCw,
  AlertTriangle,
  Columns2,
  Eye,
  Search,
  Layers,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { TruckItem } from '../types';
import { formatBRL } from '../utils/massBroadcast';
import {
  compressImageFileToDataUrl,
  releaseCanvasMemory,
} from '../utils/memoryOptimization';
import { cleanupArtStudioOnExit } from '../utils/browserCleanup';
import { filterOwnedOrAdminTrucks } from '../utils/truckEdit';
import {
  AiArtProposal,
  AiPhotoDiagnosis,
  buildDefaultArtProposal,
  EDITORIAL_ARCHETYPES,
  LAB_ASPECT_RATIOS,
  LabAspectRatioId,
  VehicleLabContextInput,
} from '../creative/aiImageLabEngine';
import {
  renderAiEditorialArtToCanvas,
  renderRawComparisonToCanvas,
} from '../creative/aiEditorialRenderer';
import {
  analyzeVehicleImageWithAi,
  refineVehicleArtWithAi,
} from '../services/geminiService';
import {
  AiLabChatMessage,
  AiLabChatPanel,
} from '../components/creative/AiLabChatPanel';
import { StudioCleanPhotoPanel } from '../components/creative/StudioCleanPhotoPanel';
import { AiEnhancePanel } from '../components/AiStudio/AiEnhancePanel';
import { GeminiErrorDiagnosticPanel } from '../components/GeminiErrorDiagnosticPanel';
import type { GeminiBackendErrorDiagnostic } from '../utils/videoDebugLogger';

function buildVehicleContextFromTruck(
  truck: TruckItem | null,
  fallbackStoreName?: string,
  fallbackPhone?: string
): VehicleLabContextInput {
  if (!truck) {
    return {
      titulo: 'Veículo Pesado',
      lojaNome: fallbackStoreName || '',
      whatsapp: fallbackPhone || '',
    };
  }
  const anoStr =
    truck.ano_fabricacao && truck.ano_modelo && truck.ano_fabricacao !== truck.ano_modelo
      ? `${truck.ano_fabricacao}/${truck.ano_modelo}`
      : String(truck.ano_modelo || truck.ano_fabricacao || '');
  const kmStr =
    typeof truck.quilometragem === 'number' && truck.quilometragem > 0
      ? `${truck.quilometragem.toLocaleString('pt-BR')} km`
      : '';
  return {
    titulo: truck.titulo,
    marca: truck.marca,
    modelo: truck.modelo,
    ano: anoStr,
    preco: truck.preco > 0 ? formatBRL(truck.preco) : '',
    km: kmStr,
    cidadeEstado: [truck.cidade, truck.estado].filter(Boolean).join('/'),
    tracao: truck.tracao || '',
    carroceria: truck.carroceria || '',
    descricao: truck.descricao || '',
    lojaNome: fallbackStoreName || '',
    whatsapp: truck.whatsapp || truck.telefone || fallbackPhone || '',
  };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível carregar a imagem selecionada.'));
    img.src = src;
  });
}

function imageToCompressedJpegDataUrl(img: HTMLImageElement, maxDim = 1280): string | null {
  const canvas = document.createElement('canvas');
  try {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return null;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.86);
  } catch {
    return null;
  } finally {
    releaseCanvasMemory(canvas);
  }
}

export const PanelAiImageLabPage: React.FC = () => {
  const { trucks, currentUser, userRole, activeRoute, navigate, showToast } = useApp();

  const availableTrucks = useMemo(
    () => filterOwnedOrAdminTrucks(trucks, currentUser, userRole),
    [trucks, currentUser, userRole]
  );

  const initialTruckId = useMemo(() => {
    try {
      const qs = activeRoute.includes('?') ? activeRoute.split('?')[1] : window.location.search.slice(1);
      const paramId = new URLSearchParams(qs).get('truckId');
      if (paramId && availableTrucks.some((t) => t.id === paramId)) return paramId;
    } catch {
      // ignore query parse errors
    }
    return availableTrucks[0]?.id || '';
  }, [activeRoute, availableTrucks]);

  const [labMode, setLabMode] = useState<'enhance' | 'clean-ai' | 'editorial'>('enhance');
  const [selectedTruckId, setSelectedTruckId] = useState<string>(initialTruckId);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [uploadedPhotoDataUrl, setUploadedPhotoDataUrl] = useState<string | null>(null);
  const [aspectRatio, setAspectRatio] = useState<LabAspectRatioId>('9:16');

  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [photoDataUrlForAi, setPhotoDataUrlForAi] = useState<string | null>(null);
  const [photoLoadError, setPhotoLoadError] = useState<string | null>(null);
  const [isLoadingPhoto, setIsLoadingPhoto] = useState(false);

  const [diagnosis, setDiagnosis] = useState<AiPhotoDiagnosis | null>(null);
  const [proposals, setProposals] = useState<AiArtProposal[]>([]);
  const [activeProposalIdx, setActiveProposalIdx] = useState(0);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isRefining, setIsRefining] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiErrorDiagnostic, setAiErrorDiagnostic] = useState<GeminiBackendErrorDiagnostic | null>(
    null
  );
  const [chatMessages, setChatMessages] = useState<AiLabChatMessage[]>([]);

  const [compareMode, setCompareMode] = useState(false);
  const [compareSplit, setCompareSplit] = useState(50);
  const [copiedCanvas, setCopiedCanvas] = useState(false);

  const artCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const exitCleanupTriggeredRef = useRef(false);

  // Release heavy studio canvas buffers when leaving editorial mode
  useEffect(() => {
    if (labMode !== 'editorial') {
      releaseCanvasMemory(artCanvasRef.current);
      releaseCanvasMemory(rawCanvasRef.current);
    }
  }, [labMode]);

  // Automatic cleanup of temp files, studio LRU RAM, and excess browser cache on studio exit
  useEffect(() => {
    exitCleanupTriggeredRef.current = false;
    const runExitCleanup = () => {
      if (exitCleanupTriggeredRef.current) return;
      exitCleanupTriggeredRef.current = true;
      releaseCanvasMemory(artCanvasRef.current);
      releaseCanvasMemory(rawCanvasRef.current);
      void cleanupArtStudioOnExit();
    };
    window.addEventListener('pagehide', runExitCleanup);
    return () => {
      window.removeEventListener('pagehide', runExitCleanup);
      runExitCleanup();
    };
  }, []);

  const selectedTruck = useMemo(
    () => availableTrucks.find((t) => t.id === selectedTruckId) || availableTrucks[0] || null,
    [availableTrucks, selectedTruckId]
  );

  const filteredTrucks = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return availableTrucks.slice(0, 40);
    return availableTrucks
      .filter((t) =>
        `${t.titulo} ${t.marca} ${t.modelo} ${t.cidade} ${t.estado}`.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [availableTrucks, searchTerm]);

  const vehicleCtx = useMemo(
    () =>
      buildVehicleContextFromTruck(
        selectedTruck,
        currentUser?.empresa_nome || currentUser?.nome,
        currentUser?.whatsapp || currentUser?.telefone
      ),
    [selectedTruck, currentUser]
  );

  // Reset proposals & chat cleanly whenever user switches truck
  useEffect(() => {
    setSelectedPhotoIdx(0);
    setUploadedPhotoDataUrl(null);
    setDiagnosis(null);
    setAiError(null);
    setChatMessages([]);
    setActiveProposalIdx(0);
    setProposals([
      buildDefaultArtProposal(vehicleCtx, 'fullbleed_editorial', 'starter-1'),
      buildDefaultArtProposal(vehicleCtx, 'swiss_dossier', 'starter-2'),
      buildDefaultArtProposal(vehicleCtx, 'showroom_spotlight', 'starter-3'),
    ]);
  }, [selectedTruck?.id]);

  const activePhotoSrc = useMemo(() => {
    if (uploadedPhotoDataUrl) return uploadedPhotoDataUrl;
    const photos = selectedTruck?.imagens || [];
    const selected = photos[selectedPhotoIdx] || photos[0];
    return selected?.image_url || '';
  }, [uploadedPhotoDataUrl, selectedTruck, selectedPhotoIdx]);

  // Load current photo into HTMLImageElement + compressed JPEG data URL for Gemini Vision
  useEffect(() => {
    let cancelled = false;
    if (!activePhotoSrc) {
      setLoadedImage(null);
      setPhotoDataUrlForAi(null);
      return;
    }

    setIsLoadingPhoto(true);
    setPhotoLoadError(null);

    loadImageElement(activePhotoSrc)
      .then((img) => {
        if (cancelled) return;
        setLoadedImage(img);
        if (activePhotoSrc.startsWith('data:image/')) {
          setPhotoDataUrlForAi(activePhotoSrc);
        } else {
          const converted = imageToCompressedJpegDataUrl(img, 1280);
          setPhotoDataUrlForAi(converted);
          if (!converted) {
            setPhotoLoadError(
              'Esta imagem externa bloqueia leitura direta pelo navegador (CORS). Suba a foto pelo botão "Enviar Foto" para liberar a análise com IA.'
            );
          }
        }
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setLoadedImage(null);
        setPhotoDataUrlForAi(null);
        setPhotoLoadError(err.message);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingPhoto(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activePhotoSrc]);

  const activeProposal = useMemo(
    () =>
      proposals[activeProposalIdx] ||
      proposals[0] ||
      buildDefaultArtProposal(vehicleCtx, 'fullbleed_editorial', 'fallback'),
    [proposals, activeProposalIdx, vehicleCtx]
  );

  // Render editorial artwork + raw comparison canvas whenever image, proposal, or aspect ratio changes
  useEffect(() => {
    if (!loadedImage) return;
    const artCanvas = artCanvasRef.current;
    if (artCanvas) {
      renderAiEditorialArtToCanvas(artCanvas, loadedImage, activeProposal, aspectRatio);
    }
    const rawCanvas = rawCanvasRef.current;
    if (rawCanvas) {
      renderRawComparisonToCanvas(rawCanvas, loadedImage, aspectRatio);
    }
  }, [loadedImage, activeProposal, aspectRatio, compareMode]);

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, 1280, 0.86);
      if (!compressed) {
        showToast('Não foi possível ler esta imagem. Tente JPG, PNG ou WebP.', 'error');
        return;
      }
      setUploadedPhotoDataUrl(compressed);
      setDiagnosis(null);
      setAiError(null);
      setAiErrorDiagnostic(null);
      showToast('Foto carregada e otimizada para análise.', 'success');
    } catch {
      showToast('Não foi possível ler esta imagem. Tente JPG, PNG ou WebP.', 'error');
    }
  };

  const handleAnalyzePhotoWithAi = useCallback(async () => {
    if (!photoDataUrlForAi) {
      setAiError(
        'Não foi possível ler os pixels desta foto. Envie o arquivo da foto pelo botão "Enviar Foto".'
      );
      setAiErrorDiagnostic(null);
      return;
    }

    setIsAnalyzing(true);
    setAiError(null);
    setAiErrorDiagnostic(null);
    const result = await analyzeVehicleImageWithAi({
      imageDataUrl: photoDataUrlForAi,
      vehicle: vehicleCtx,
    });
    setIsAnalyzing(false);

    if (!result.ok) {
      setAiError(result.error);
      setAiErrorDiagnostic(result.diagnostic || null);
      return;
    }

    setDiagnosis(result.diagnosis);
    setProposals(result.proposals);
    setActiveProposalIdx(0);
    setChatMessages([
      {
        id: `ai-intro-${Date.now()}`,
        role: 'assistant',
        text: `Analisei a foto real (${result.diagnosis.detectedVehicleVisual}). Criei 3 propostas editoriais distintas para este anúncio. Escolha uma na coluna esquerda ou me diga aqui o que deseja ajustar.`,
      },
    ]);
    showToast('Análise visual concluída: 3 versões únicas prontas.', 'success');
  }, [photoDataUrlForAi, vehicleCtx, showToast]);

  const handleSendChatInstruction = useCallback(
    async (instruction: string) => {
      if (!photoDataUrlForAi) {
        setAiError('Envie ou selecione uma foto válida antes de conversar com o Diretor IA.');
        return;
      }

      const userMsg: AiLabChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: instruction,
      };
      const nextHistory = [...chatMessages, userMsg];
      setChatMessages(nextHistory);
      setIsRefining(true);
      setAiError(null);
      setAiErrorDiagnostic(null);

      const res = await refineVehicleArtWithAi({
        imageDataUrl: photoDataUrlForAi,
        vehicle: vehicleCtx,
        currentProposal: activeProposal,
        instruction,
        history: chatMessages.map((m) => ({ role: m.role, text: m.text })),
      });

      setIsRefining(false);
      if (!res.ok) {
        setAiError(res.error);
        setAiErrorDiagnostic(res.diagnostic || null);
        setChatMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            text: `Não consegui aplicar agora: ${res.error}`,
          },
        ]);
        return;
      }

      setProposals((prev) => {
        const copy = [...prev];
        if (copy[activeProposalIdx]) {
          copy[activeProposalIdx] = res.updatedProposal;
        } else {
          copy[0] = res.updatedProposal;
        }
        return copy;
      });

      setChatMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
        },
      ]);
    },
    [photoDataUrlForAi, vehicleCtx, activeProposal, activeProposalIdx, chatMessages]
  );

  const handleUpdateCurrentProposal = useCallback(
    (updater: (prev: AiArtProposal) => AiArtProposal) => {
      setProposals((prev) => {
        const copy = [...prev];
        const targetIdx = copy[activeProposalIdx] ? activeProposalIdx : 0;
        const current = copy[targetIdx] || buildDefaultArtProposal(vehicleCtx);
        copy[targetIdx] = updater(current);
        return copy;
      });
    },
    [activeProposalIdx, vehicleCtx]
  );

  const handleDownloadPng = () => {
    const canvas = artCanvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    const safeSlug = (vehicleCtx.titulo || 'caminhao')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 42);
    link.download = `arte-ia-${safeSlug}-${aspectRatio.replace(':', 'x')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast('Arte PNG baixada em alta resolução.', 'success');
  };

  const handleCopyImage = async () => {
    const canvas = artCanvasRef.current;
    if (!canvas || typeof navigator === 'undefined' || !navigator.clipboard) {
      showToast('Seu navegador não suporta cópia direta de imagem. Use Baixar PNG.', 'warning');
      return;
    }
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob || typeof ClipboardItem === 'undefined') {
        showToast('Use o botão Baixar PNG para salvar a imagem.', 'info');
        return;
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopiedCanvas(true);
      window.setTimeout(() => setCopiedCanvas(false), 1800);
      showToast('Imagem copiada para a área de transferência.', 'success');
    } catch {
      showToast('Não foi possível copiar automaticamente. Use Baixar PNG.', 'warning');
    }
  };

  const handleCopyExternalPrompt = async (promptText: string) => {
    try {
      await navigator.clipboard.writeText(promptText);
      showToast('Prompt copiado. Cole no ChatGPT ou Gemini junto com a foto.', 'success');
    } catch {
      showToast('Selecione e copie o texto do prompt manualmente.', 'info');
    }
  };

  const currentAspectMeta =
    LAB_ASPECT_RATIOS.find((item) => item.id === aspectRatio) || LAB_ASPECT_RATIOS[0];

  if (availableTrucks.length === 0) {
    return (
      <div className="site-container py-10">
        <div
          data-testid="ai-lab-no-owned-trucks"
          className="bg-white dark:bg-[#0B0E14] rounded-3xl border border-slate-200 dark:border-white/10 p-8 text-center space-y-4 max-w-xl mx-auto"
        >
          <Sparkles className="w-10 h-10 text-amber-500 mx-auto" />
          <h1 className="text-xl font-black text-slate-900 dark:text-white">
            Nenhum anúncio próprio disponível para o Laboratório Visual
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            As ferramentas de criação visual são exclusivas para os anúncios criados pela sua conta. Publique seu primeiro anúncio para usar o Laboratório Visual IA.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/anunciar')}
              className="px-5 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold cursor-pointer"
            >
              Publicar Anúncio
            </button>
            <button
              type="button"
              onClick={() => navigate('/painel')}
              className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              Voltar ao Painel
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="site-container py-5 space-y-4">
      {/* Clean single-row studio header */}
      <header className="bg-white dark:bg-[#0B0E14] border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Laboratório Visual IA</span>
              <span aria-hidden="true">·</span>
              <span>Análise Real &amp; Direção Única por Anúncio</span>
            </div>
            <h1 className="text-base sm:text-lg font-bold text-slate-950 dark:text-white truncate">
              {vehicleCtx.titulo}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="tablist"
            aria-label="Modo do Laboratório IA"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-white/[0.04]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={labMode === 'enhance'}
              onClick={() => setLabMode('enhance')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                labMode === 'enhance'
                  ? 'bg-white dark:bg-white/15 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Realce &amp; Antes/Depois
            </button>
            <button
              type="button"
              role="tab"
              data-testid="ai-lab-tab-clean-ai"
              aria-selected={labMode === 'clean-ai'}
              onClick={() => setLabMode('clean-ai')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                labMode === 'clean-ai'
                  ? 'bg-white dark:bg-white/15 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Limpeza &amp; Foto IA
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={labMode === 'editorial'}
              onClick={() => setLabMode('editorial')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                labMode === 'editorial'
                  ? 'bg-white dark:bg-white/15 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Estúdio Editorial IA
            </button>
          </div>


          {labMode === 'editorial' && (
            <button
              type="button"
              data-testid="ai-lab-btn-analyze"
              onClick={handleAnalyzePhotoWithAi}
              disabled={isAnalyzing || isLoadingPhoto || !photoDataUrlForAi}
              className="px-4 py-2 rounded-lg bg-slate-950 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 disabled:opacity-50 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isAnalyzing ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Analisando foto...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{diagnosis ? 'Reanalisar com IA' : 'Analisar Foto & Criar 3 Versões'}</span>
                </>
              )}
            </button>
          )}
        </div>
      </header>

      {(aiError || photoLoadError) && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-200 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
              <span>{aiError || photoLoadError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setAiError(null);
                setAiErrorDiagnostic(null);
                setPhotoLoadError(null);
              }}
              aria-label="Fechar aviso"
              className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {aiErrorDiagnostic && (
            <GeminiErrorDiagnosticPanel
              diagnostic={aiErrorDiagnostic}
              onCopySuccess={() => showToast('Diagnóstico copiado.', 'info')}
            />
          )}
        </div>
      )}

      {labMode === 'clean-ai' ? (
        <StudioCleanPhotoPanel
          availableTrucks={availableTrucks}
          selectedTruck={selectedTruck}
          selectedPhotoIdx={selectedPhotoIdx}
          uploadedPhotoDataUrl={uploadedPhotoDataUrl}
          activePhotoSrc={activePhotoSrc}
          photoDataUrlForAi={photoDataUrlForAi}
          isLoadingPhoto={isLoadingPhoto}
          vehicleCtx={vehicleCtx}
          onSelectTruck={setSelectedTruckId}
          onSelectPhotoIdx={(idx) => {
            setUploadedPhotoDataUrl(null);
            setSelectedPhotoIdx(idx);
          }}
          onUploadFile={handleUploadPhoto}
          onApplyGeneratedPhoto={(dataUrl, targetMode) => {
            setUploadedPhotoDataUrl(dataUrl);
            setDiagnosis(null);
            setAiError(null);
            setAiErrorDiagnostic(null);
            setLabMode(targetMode);
            showToast('Nova foto limpa aplicada ao estúdio.', 'success');
          }}
          onNotify={showToast}
        />
      ) : labMode === 'enhance' ? (
        <AiEnhancePanel
          initialImageUrl={activePhotoSrc || undefined}
          vehicleContext={vehicleCtx}
          onEnhancedExport={() => showToast('Foto realçada baixada em PNG.', 'success')}
        />
      ) : (
      /* Main 3-Column Studio Grid */
      <div className="grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)_340px] gap-4 items-start">
        {/* LEFT COLUMN: Source Vehicle + Visual Diagnosis + 3 Unique AI Concepts */}
        <section className="bg-white dark:bg-[#0B0E14] border border-slate-200 dark:border-white/10 rounded-xl p-4 space-y-5 lg:max-h-[calc(100vh-148px)] lg:overflow-y-auto">
          {/* Vehicle & Photo Selector */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold text-slate-900 dark:text-white">
                1. Anúncio e Foto Base
              </h2>
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="text-xs font-semibold text-slate-700 dark:text-slate-200 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Enviar Foto</span>
              </button>
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleUploadPhoto}
                className="hidden"
              />
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filtrar anúncio..."
                className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0f141e] pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>

            <select
              aria-label="Selecionar anúncio"
              value={selectedTruck?.id || ''}
              onChange={(e) => setSelectedTruckId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0f141e] px-2.5 py-2 text-xs font-medium text-slate-900 dark:text-white"
            >
              {filteredTrucks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.titulo} {t.preco > 0 ? `— ${formatBRL(t.preco)}` : ''}
                </option>
              ))}
            </select>

            {selectedTruck && selectedTruck.imagens.length > 0 && (
              <div className="grid grid-cols-4 gap-1.5 pt-1">
                {selectedTruck.imagens.slice(0, 8).map((imgItem, idx) => {
                  const selected = !uploadedPhotoDataUrl && selectedPhotoIdx === idx;
                  return (
                    <button
                      key={imgItem.id || `${selectedTruck.id}-img-${idx}`}
                      type="button"
                      onClick={() => {
                        setUploadedPhotoDataUrl(null);
                        setSelectedPhotoIdx(idx);
                      }}
                      className={`aspect-[4/3] rounded-md overflow-hidden border transition-all cursor-pointer ${
                        selected
                          ? 'border-slate-950 dark:border-white ring-2 ring-slate-950/25 dark:ring-white/30'
                          : 'border-slate-200 dark:border-white/10 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={imgItem.image_url}
                        alt={`Foto ${idx + 1} de ${selectedTruck.titulo}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3 Unique Proposals */}
          <div className="space-y-2.5 pt-4 border-t border-slate-200 dark:border-white/10">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-900 dark:text-white">
                2. Versões Únicas Criadas
              </h2>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {diagnosis ? 'Sob medida via IA' : 'Base inicial'}
              </span>
            </div>

            <div className="space-y-2">
              {proposals.map((prop, idx) => {
                const isSelected = idx === activeProposalIdx;
                const archLabel =
                  EDITORIAL_ARCHETYPES.find((a) => a.id === prop.archetype)?.label ||
                  prop.archetype;
                return (
                  <button
                    key={prop.id}
                    type="button"
                    data-testid={`ai-lab-proposal-${idx}`}
                    onClick={() => setActiveProposalIdx(idx)}
                    className={`w-full text-left rounded-lg border p-3 transition-colors cursor-pointer space-y-1.5 ${
                      isSelected
                        ? 'border-slate-950 dark:border-white bg-slate-50 dark:bg-white/[0.06]'
                        : 'border-slate-200 dark:border-white/10 hover:bg-slate-50/70 dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-950 dark:text-white truncate">
                        {idx + 1}. {prop.name}
                      </span>
                      <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
                        <span
                          className="w-3 h-3 rounded-full border border-black/15"
                          style={{ backgroundColor: prop.palette.bgHex }}
                        />
                        <span
                          className="w-3 h-3 rounded-full border border-black/15"
                          style={{ backgroundColor: prop.palette.accentHex }}
                        />
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {archLabel} · {prop.headline}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      {prop.rationale}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Honest Multimodal Visual Diagnosis */}
          <div className="space-y-2.5 pt-4 border-t border-slate-200 dark:border-white/10">
            <div className="flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <h2 className="text-xs font-bold text-slate-900 dark:text-white">
                3. Diagnóstico da Foto Real
              </h2>
            </div>

            {diagnosis ? (
              <div className="space-y-3 text-xs">
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                  {diagnosis.summary}
                </p>

                {diagnosis.visualStrengths.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      Pontos fortes detectados
                    </p>
                    <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 list-disc pl-4">
                      {diagnosis.visualStrengths.map((item, i) => (
                        <li key={`str-${i}`}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {diagnosis.detectedIssues.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                      Ajustes identificados na foto
                    </p>
                    <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 list-disc pl-4">
                      {diagnosis.detectedIssues.map((item, i) => (
                        <li key={`iss-${i}`}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Clique em <strong className="text-slate-800 dark:text-slate-200">Analisar Foto &amp; Criar 3 Versões</strong> para
                a IA inspecionar iluminação, enquadramento, distrações nas bordas e montar 3
                direções exclusivas para este caminhão.
              </p>
            )}
          </div>
        </section>

        {/* CENTER COLUMN: Live Editorial Canvas + Before/After Split Comparison */}
        <section className="bg-white dark:bg-[#0B0E14] border border-slate-200 dark:border-white/10 rounded-xl p-4 flex flex-col gap-3.5">
          {/* Format & Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-white/10">
            <div
              role="tablist"
              aria-label="Formato da arte"
              className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-white/[0.04]"
            >
              {LAB_ASPECT_RATIOS.map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  role="tab"
                  aria-selected={aspectRatio === fmt.id}
                  onClick={() => setAspectRatio(fmt.id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    aspectRatio === fmt.id
                      ? 'bg-white dark:bg-white/15 text-slate-950 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCompareMode((v) => !v)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  compareMode
                    ? 'border-slate-950 dark:border-white bg-slate-950 text-white dark:bg-white dark:text-slate-950'
                    : 'border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>Antes / Depois</span>
              </button>

              <button
                type="button"
                onClick={handleCopyImage}
                disabled={!loadedImage}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedCanvas ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copiada</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="ai-lab-btn-download"
                onClick={handleDownloadPng}
                disabled={!loadedImage}
                className="px-3.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 disabled:opacity-40 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar PNG</span>
              </button>
            </div>
          </div>

          {/* Canvas Viewport */}
          <div className="flex-1 flex flex-col items-center justify-center bg-slate-100/90 dark:bg-[#06080c] rounded-xl p-4 sm:p-6 min-h-[440px]">
            {isLoadingPhoto ? (
              <div className="flex flex-col items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <RefreshCw className="w-5 h-5 animate-spin" />
                <span>Carregando foto do veículo...</span>
              </div>
            ) : !loadedImage ? (
              <div className="text-center space-y-3 max-w-sm">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Nenhuma foto carregada ainda
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Selecione um anúncio na esquerda ou envie uma foto do seu celular/computador.
                </p>
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="px-4 py-2 rounded-lg bg-slate-950 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Enviar Foto do Caminhão</span>
                </button>
              </div>
            ) : (
              <div className="w-full flex flex-col items-center gap-3">
                <div
                  className="relative rounded-lg overflow-hidden shadow-xl border border-black/10 dark:border-white/10 bg-black"
                  style={{
                    aspectRatio: `${currentAspectMeta.width} / ${currentAspectMeta.height}`,
                    maxHeight: '68vh',
                    width: aspectRatio === '16:9' ? '100%' : 'auto',
                    maxWidth: '100%',
                  }}
                >
                  {/* Graded AI Editorial Canvas (After) */}
                  <canvas
                    ref={artCanvasRef}
                    data-testid="ai-lab-canvas"
                    className="block w-full h-full object-contain"
                  />

                  {/* Raw Original Photo Layer (Before) clipped by slider */}
                  <canvas
                    ref={rawCanvasRef}
                    aria-hidden={!compareMode}
                    className={`absolute inset-0 block w-full h-full object-contain pointer-events-none ${
                      compareMode ? 'opacity-100' : 'opacity-0'
                    }`}
                    style={{
                      clipPath: compareMode ? `inset(0 ${100 - compareSplit}% 0 0)` : undefined,
                    }}
                  />

                  {compareMode && (
                    <>
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_10px_rgba(0,0,0,0.8)] pointer-events-none"
                        style={{ left: `${compareSplit}%` }}
                      />
                      <span className="absolute top-3 left-3 px-2 py-0.5 rounded bg-black/70 text-[11px] font-semibold text-white pointer-events-none">
                        Original
                      </span>
                      <span className="absolute top-3 right-3 px-2 py-0.5 rounded bg-black/70 text-[11px] font-semibold text-white pointer-events-none">
                        Versão IA
                      </span>
                    </>
                  )}
                </div>

                {compareMode && (
                  <div className="w-full max-w-sm flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                    <span>Original</span>
                    <input
                      type="range"
                      aria-label="Comparar foto original com versão criada"
                      min={5}
                      max={95}
                      value={compareSplit}
                      onChange={(e) => setCompareSplit(Number(e.target.value))}
                      className="flex-1 accent-slate-900 dark:accent-white"
                    />
                    <span>Versão IA</span>
                  </div>
                )}

                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {currentAspectMeta.width} × {currentAspectMeta.height} px ·{' '}
                  {EDITORIAL_ARCHETYPES.find((a) => a.id === activeProposal.archetype)?.label}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: ChatGPT / Gemini-Style Art Director + Fine Controls + Prompt */}
        <AiLabChatPanel
          proposal={activeProposal}
          messages={chatMessages}
          isRefining={isRefining}
          hasPhoto={Boolean(photoDataUrlForAi)}
          onSendInstruction={handleSendChatInstruction}
          onUpdateProposal={handleUpdateCurrentProposal}
          onCopyExternalPrompt={handleCopyExternalPrompt}
        />
      </div>
      )}
    </div>
  );
};
