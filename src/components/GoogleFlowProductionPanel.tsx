import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ExternalLink,
  Copy,
  Check,
  Download,
  Upload,
  Trash2,
  Mic,
  Square,
  Film,
  Loader2,
  AlertCircle,
  RotateCcw,
  Wand2,
  Volume2,
} from 'lucide-react';
import {
  buildFullCommercialVoiceoverScript,
  formatTimecodeMmSs,
  type CommercialBrandConfig,
  type CommercialSceneSpec,
  type CommercialScriptId,
} from '../utils/commercialVideoEngine';
import {
  FLOW_LIGHTWEIGHT_GEMINI_MODEL,
  GOOGLE_FLOW_STUDIO_URL,
  buildFlowProductionSummary,
  buildLocalFlowSceneRefinement,
  formatFlowPromptForAspectRatio,
  getDefaultFlowScenePacks,
  validateUploadedSceneClip,
  validateUploadedVoiceover,
  type FlowAssemblyFormat,
  type FlowScenePack,
} from '../utils/googleFlowCommercial';

interface UploadedClipSlot {
  file: File;
  previewUrl: string;
  durationSec: number | null;
  sizeBytes: number;
}

interface AssembledVideoResult {
  url: string;
  durationSec: number;
  resolution: string;
  sizeBytes: number;
  realScenesCount: number;
  hasVoiceover: boolean;
  format: FlowAssemblyFormat;
}

interface GoogleFlowProductionPanelProps {
  scriptId: CommercialScriptId;
  scriptTitle: string;
  downloadSlug: string;
  scenes: readonly CommercialSceneSpec[];
  brand: CommercialBrandConfig;
  onBrandChange: React.Dispatch<React.SetStateAction<CommercialBrandConfig>>;
  isAuthenticated: boolean;
  onRequireLogin: () => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

function formatBytesMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return mb < 0.1 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${mb.toFixed(1)} MB`;
}

export const GoogleFlowProductionPanel: React.FC<GoogleFlowProductionPanelProps> = ({
  scriptId,
  scriptTitle,
  downloadSlug,
  scenes,
  brand,
  onBrandChange,
  isAuthenticated,
  onRequireLogin,
  showToast,
}) => {
  const [format, setFormat] = useState<FlowAssemblyFormat>('16:9');
  const [packs, setPacks] = useState<FlowScenePack[]>(() => getDefaultFlowScenePacks(scriptId));
  const [activeSceneId, setActiveSceneId] = useState<string>(
    () => scenes[0]?.id || getDefaultFlowScenePacks(scriptId)[0]?.sceneId || 'a-lida-real'
  );

  // Prompt refinement state
  const [refineInstruction, setRefineInstruction] = useState('');
  const [isRefiningPrompt, setIsRefiningPrompt] = useState(false);
  const [refineError, setRefineError] = useState<string | null>(null);
  const [refineMetaByScene, setRefineMetaByScene] = useState<
    Record<string, { sourceLabel: string }>
  >({});

  // Clipboard confirmation states
  const [copiedPromptSceneId, setCopiedPromptSceneId] = useState<string | null>(null);
  const [copiedFullPack, setCopiedFullPack] = useState(false);

  // Uploaded real scene clips (slots 1..6)
  const [clipsBySceneId, setClipsBySceneId] = useState<Record<string, UploadedClipSlot>>({});
  const [clipUploadError, setClipUploadError] = useState<string | null>(null);

  // Real microphone voiceover state
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceRecordSec, setVoiceRecordSec] = useState(0);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voiceFilename, setVoiceFilename] = useState<string>('locucao-microfone.webm');
  const [voicePreviewUrl, setVoicePreviewUrl] = useState<string | null>(null);
  const [voiceRecordError, setVoiceRecordError] = useState<string | null>(null);

  // Assembly options & job state
  const [includeOverlays, setIncludeOverlays] = useState(true);
  const [includeSoundtrack, setIncludeSoundtrack] = useState(true);
  const [soundtrackVolume, setSoundtrackVolume] = useState(0.35);
  const [isAssembling, setIsAssembling] = useState(false);
  const [assemblyStage, setAssemblyStage] = useState('');
  const [assemblyError, setAssemblyError] = useState<string | null>(null);
  const [assembledResult, setAssembledResult] = useState<AssembledVideoResult | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<BlobPart[]>([]);
  const voiceTimerRef = useRef<number | null>(null);
  const clipsMapCleanupRef = useRef<Record<string, UploadedClipSlot>>({});
  const voiceUrlCleanupRef = useRef<string | null>(null);
  const assembledUrlCleanupRef = useRef<string | null>(null);
  const sceneFileInputRef = useRef<HTMLInputElement | null>(null);
  const voiceFileInputRef = useRef<HTMLInputElement | null>(null);

  clipsMapCleanupRef.current = clipsBySceneId;
  voiceUrlCleanupRef.current = voicePreviewUrl;
  assembledUrlCleanupRef.current = assembledResult?.url || null;

  // Clean up ObjectURLs and active mic streams on unmount
  useEffect(() => {
    return () => {
      if (voiceTimerRef.current !== null) {
        window.clearInterval(voiceTimerRef.current);
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      Object.values(clipsMapCleanupRef.current).forEach((slot) => {
        URL.revokeObjectURL(slot.previewUrl);
      });
      if (voiceUrlCleanupRef.current) {
        URL.revokeObjectURL(voiceUrlCleanupRef.current);
      }
      if (assembledUrlCleanupRef.current) {
        URL.revokeObjectURL(assembledUrlCleanupRef.current);
      }
    };
  }, []);

  // Reset Flow packs, uploaded scene clips, and assembled preview cleanly when script switches
  useEffect(() => {
    const nextPacks = getDefaultFlowScenePacks(scriptId);
    setPacks(nextPacks);
    setActiveSceneId(nextPacks[0]?.sceneId || 'a-lida-real');
    setRefineInstruction('');
    setRefineError(null);
    setRefineMetaByScene({});
    setClipUploadError(null);
    setAssemblyError(null);
    setClipsBySceneId((prev) => {
      Object.values(prev).forEach((slot) => URL.revokeObjectURL(slot.previewUrl));
      return {};
    });
    setAssembledResult((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, [scriptId]);

  const activePack = useMemo(
    () => packs.find((p) => p.sceneId === activeSceneId) || packs[0],
    [packs, activeSceneId]
  );

  const activeSceneSpec = useMemo(
    () => scenes.find((s) => s.id === activePack.sceneId) || scenes[0],
    [scenes, activePack.sceneId]
  );

  const activePromptForFormat = useMemo(
    () => formatFlowPromptForAspectRatio(activePack, format),
    [activePack, format]
  );

  const fullVoiceScript = useMemo(
    () => buildFullCommercialVoiceoverScript(scenes, brand),
    [scenes, brand]
  );

  const uploadedClipsCount = Object.keys(clipsBySceneId).length;
  const activeClipSlot = clipsBySceneId[activePack.sceneId] || null;

  const handleCopyActivePrompt = async () => {
    try {
      await navigator.clipboard.writeText(activePromptForFormat);
      setCopiedPromptSceneId(activePack.sceneId);
      showToast(`Prompt da ${activePack.chapterLabel} copiado para colar no Google Flow.`, 'success');
      window.setTimeout(() => setCopiedPromptSceneId(null), 2200);
    } catch {
      showToast('Não foi possível copiar automaticamente.', 'warning');
    }
  };

  const handleCopyAllFlowPrompts = async () => {
    try {
      const sheet = buildFlowProductionSummary(packs, format, {
        scriptTitle,
        scenes,
      });
      await navigator.clipboard.writeText(sheet);
      setCopiedFullPack(true);
      showToast(`Pacote completo das 6 cenas (${scriptTitle}) copiado.`, 'success');
      window.setTimeout(() => setCopiedFullPack(false), 2400);
    } catch {
      showToast('Não foi possível copiar o roteiro completo.', 'warning');
    }
  };

  const handleRefineWithGeminiLite = async () => {
    setRefineError(null);
    const trimmed = refineInstruction.trim();
    if (trimmed.length < 4) {
      setRefineError('Descreva o ajuste desejado (ex.: modelo do caminhão, cidade ou horário).');
      return;
    }

    if (!isAuthenticated) {
      setRefineError('Entre na sua conta para usar o Gemini 3.5 Flash Lite ou clique em "Ajuste Local (R$ 0)".');
      return;
    }

    setIsRefiningPrompt(true);
    try {
      const res = await fetch('/api/gemini/flow-scene-prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sceneId: activePack.sceneId,
          instruction: trimmed,
          aspectRatio: format,
          brandName: brand.brandName,
          currentPromptEn: activePack.promptEn,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível refinar com Gemini Lite.');
      }

      setPacks((prev) =>
        prev.map((item) =>
          item.sceneId === activePack.sceneId
            ? {
                ...item,
                promptEn: data.promptEn || item.promptEn,
                promptPtSummary: data.promptPtSummary || item.promptPtSummary,
                cameraDirection: data.cameraDirection || item.cameraDirection,
                lightingNote: data.lightingNote || item.lightingNote,
                audioAmbienceCue: data.audioAmbienceCue || item.audioAmbienceCue,
              }
            : item
        )
      );
      setRefineMetaByScene((prev) => ({
        ...prev,
        [activePack.sceneId]: { sourceLabel: `Refinado com ${data.model || FLOW_LIGHTWEIGHT_GEMINI_MODEL}` },
      }));
      setRefineInstruction('');
      showToast('Prompt adaptado para o Google Flow via Gemini 3.5 Flash Lite.', 'success');
    } catch (err: any) {
      setRefineError(err?.message || 'Erro ao refinar prompt com Gemini Lite.');
    } finally {
      setIsRefiningPrompt(false);
    }
  };

  const handleApplyLocalRefinement = () => {
    setRefineError(null);
    const trimmed = refineInstruction.trim();
    if (trimmed.length < 4) {
      setRefineError('Descreva o ajuste desejado antes de aplicar a adaptação local.');
      return;
    }

    const adapted = buildLocalFlowSceneRefinement(activePack, trimmed, format);
    setPacks((prev) =>
      prev.map((item) =>
        item.sceneId === activePack.sceneId
          ? {
              ...item,
              promptEn: adapted.promptEn,
              promptPtSummary: adapted.promptPtSummary,
              cameraDirection: adapted.cameraDirection,
              lightingNote: adapted.lightingNote,
              audioAmbienceCue: adapted.audioAmbienceCue,
            }
          : item
      )
    );
    setRefineMetaByScene((prev) => ({
      ...prev,
      [activePack.sceneId]: { sourceLabel: 'Adaptação local gratuita' },
    }));
    setRefineInstruction('');
    showToast('Prompt atualizado localmente — pronto para copiar no Google Flow.', 'success');
  };

  const handleResetActivePack = () => {
    const defaults = getDefaultFlowScenePacks(scriptId);
    const original = defaults.find((d) => d.sceneId === activePack.sceneId);
    if (!original) return;
    setPacks((prev) => prev.map((p) => (p.sceneId === original.sceneId ? original : p)));
    setRefineMetaByScene((prev) => {
      const next = { ...prev };
      delete next[original.sceneId];
      return next;
    });
    setRefineError(null);
  };

  const attachSceneClipFile = useCallback(
    (sceneId: string, file: File | null | undefined) => {
      setClipUploadError(null);
      if (!file) return;
      const check = validateUploadedSceneClip({
        name: file.name,
        type: file.type,
        size: file.size,
      });
      if (!check.ok) {
        setClipUploadError(check.error);
        return;
      }

      const previewUrl = URL.createObjectURL(file);
      setClipsBySceneId((prev) => {
        const existing = prev[sceneId];
        if (existing) {
          URL.revokeObjectURL(existing.previewUrl);
        }
        return {
          ...prev,
          [sceneId]: {
            file,
            previewUrl,
            durationSec: null,
            sizeBytes: file.size,
          },
        };
      });

      // Probe natural duration via detached video element
      const probeEl = document.createElement('video');
      probeEl.preload = 'metadata';
      probeEl.src = previewUrl;
      probeEl.onloadedmetadata = () => {
        const dur = Number.isFinite(probeEl.duration) ? Number(probeEl.duration.toFixed(1)) : null;
        setClipsBySceneId((prev) => {
          const current = prev[sceneId];
          if (!current || current.previewUrl !== previewUrl) return prev;
          return {
            ...prev,
            [sceneId]: { ...current, durationSec: dur },
          };
        });
      };

      showToast(`Clipe real carregado na cena ${sceneId}.`, 'success');
    },
    [showToast]
  );

  const handleRemoveSceneClip = (sceneId: string) => {
    setClipsBySceneId((prev) => {
      const existing = prev[sceneId];
      if (!existing) return prev;
      URL.revokeObjectURL(existing.previewUrl);
      const next = { ...prev };
      delete next[sceneId];
      return next;
    });
  };

  const handleStartVoiceRecording = async () => {
    setVoiceRecordError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceRecordError(
        'Seu navegador não liberou gravação de microfone. Você pode importar um arquivo de áudio gravado no celular.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      voiceChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          voiceChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const mime = recorder.mimeType || preferredMime || 'audio/webm';
        const recorded = new Blob(voiceChunksRef.current, { type: mime });
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        if (voiceTimerRef.current !== null) {
          window.clearInterval(voiceTimerRef.current);
          voiceTimerRef.current = null;
        }
        setIsRecordingVoice(false);

        if (recorded.size > 200) {
          const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
          const nextUrl = URL.createObjectURL(recorded);
          setVoiceBlob(recorded);
          setVoiceFilename(`locucao-microfone.${ext}`);
          setVoicePreviewUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return nextUrl;
          });
          showToast('Locução gravada! Ouça a prévia antes de montar o MP4.', 'success');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setVoiceRecordSec(0);
      setIsRecordingVoice(true);

      const startedAt = Date.now();
      voiceTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        setVoiceRecordSec(elapsed);
        if (elapsed >= 75) {
          recorder.stop();
        }
      }, 250);
    } catch (err: any) {
      const denied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError';
      setVoiceRecordError(
        denied
          ? 'Permissão do microfone bloqueada no navegador. Libere o microfone ou importe um áudio pronto.'
          : 'Não foi possível iniciar o microfone neste dispositivo.'
      );
    }
  };

  const handleStopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleImportVoiceFile = (file: File | null | undefined) => {
    setVoiceRecordError(null);
    if (!file) return;
    const check = validateUploadedVoiceover({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (!check.ok) {
      setVoiceRecordError(check.error);
      return;
    }
    const nextUrl = URL.createObjectURL(file);
    setVoiceBlob(file);
    setVoiceFilename(file.name);
    setVoicePreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    showToast('Arquivo de locução importado com sucesso.', 'success');
  };

  const handleDiscardVoice = () => {
    if (voicePreviewUrl) {
      URL.revokeObjectURL(voicePreviewUrl);
    }
    setVoiceBlob(null);
    setVoicePreviewUrl(null);
    setVoiceRecordSec(0);
  };

  const handleAssembleCommercialMp4 = async () => {
    setAssemblyError(null);
    if (!isAuthenticated) {
      setAssemblyError('Entre na sua conta para montar e exportar o MP4 pelo servidor FFmpeg.');
      return;
    }

    setIsAssembling(true);
    setAssemblyStage('Enviando clipes e áudio para o servidor...');

    try {
      const formData = new FormData();
      formData.append(
        'config',
        JSON.stringify({
          scriptId,
          format,
          includeOverlays,
          includeSoundtrack,
          voiceVolume: 1.15,
          soundtrackVolume,
          brandName: brand.brandName,
          websiteDisplay: brand.websiteDisplay,
          whatsappDisplay: brand.whatsappDisplay,
          ctaLabel: brand.ctaLabel,
        })
      );

      for (const [sceneId, slot] of Object.entries(clipsBySceneId)) {
        formData.append(`scene_${sceneId}`, slot.file, slot.file.name);
      }

      if (voiceBlob) {
        formData.append('voiceover', voiceBlob, voiceFilename);
      }

      setAssemblyStage('Normalizando cenas, aplicando acabamento e mixando áudio no FFmpeg...');

      const response = await fetch('/api/video/assemble-commercial', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(
          errData?.error || 'Não foi possível concluir a montagem do MP4 no servidor.'
        );
      }

      const mp4Blob = await response.blob();
      const nextUrl = URL.createObjectURL(mp4Blob);
      const durationSec = Number(response.headers.get('X-Video-Duration')) || 48;
      const resolution =
        response.headers.get('X-Video-Resolution') || (format === '9:16' ? '720x1280' : '1280x720');
      const realScenesCount =
        Number(response.headers.get('X-Real-Scenes-Count')) || uploadedClipsCount;
      const hasVoiceover = response.headers.get('X-Has-Voiceover') === '1';

      setAssembledResult((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return {
          url: nextUrl,
          durationSec,
          resolution,
          sizeBytes: mp4Blob.size,
          realScenesCount,
          hasVoiceover,
          format,
        };
      });

      showToast(
        `Comercial MP4 montado (${resolution}, ${formatTimecodeMmSs(durationSec)}). Pronto para assistir e baixar!`,
        'success'
      );
    } catch (err: any) {
      setAssemblyError(err?.message || 'Erro ao montar o comercial MP4.');
    } finally {
      setIsAssembling(false);
      setAssemblyStage('');
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Studio Workflow Summary & Global Controls */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/70 dark:bg-[#09132b] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <h2 className="font-display text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Produção com Google Flow + Montador FFmpeg Local (R$ 0 em API paga)
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              O Google Flow é uma ferramenta web interativa (sem API pública). Aqui você prepara cada uma das 6 cenas com prompts prontos e imagens-ingrediente, gera os vídeos reais lá no Flow (ou filma no seu pátio), grava sua própria voz e monta o MP4 final com acabamento profissional aqui mesmo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href={GOOGLE_FLOW_STUDIO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ui btn-ui-primary whitespace-nowrap shrink-0"
            >
              <span>Abrir Google Flow</span>
              <ExternalLink className="w-4 h-4" />
            </a>
            <button
              type="button"
              onClick={handleCopyAllFlowPrompts}
              className="btn-ui btn-ui-secondary whitespace-nowrap shrink-0"
            >
              {copiedFullPack ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>{copiedFullPack ? '6 Prompts Copiados' : 'Copiar 6 Prompts Flow'}</span>
            </button>
          </div>
        </div>

        {/* Clean Unboxed Status Metrics + Target Format Switcher */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Cenas reais carregadas</dt>
              <dd className="font-mono font-bold text-sm text-slate-900 dark:text-white tabular-nums">
                {uploadedClipsCount} / {packs.length}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Locução própria</dt>
              <dd className="font-bold text-sm text-slate-900 dark:text-white">
                {voiceBlob ? 'Gravada e pronta' : 'Opcional (microfone)'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Modelo de apoio</dt>
              <dd className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                {FLOW_LIGHTWEIGHT_GEMINI_MODEL}
              </dd>
            </div>
          </dl>

          <div
            role="group"
            aria-label="Formato de produção Google Flow"
            className="inline-flex items-center p-1 rounded-lg bg-slate-200/80 dark:bg-slate-900 border border-slate-300/70 dark:border-slate-700/80 self-start sm:self-auto"
          >
            <button
              type="button"
              onClick={() => setFormat('16:9')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                format === '16:9'
                  ? 'bg-white dark:bg-[#1877f2] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              16:9 HD (YouTube / TV)
            </button>
            <button
              type="button"
              onClick={() => setFormat('9:16')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                format === '9:16'
                  ? 'bg-white dark:bg-[#1877f2] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              9:16 Reels / WhatsApp
            </button>
          </div>
        </div>
      </div>

      {/* Main 12-Column Production Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left 7 Columns: Scene Selector, Google Flow Prompt Director, Ingredients & Real Clip Upload */}
        <div className="lg:col-span-7 space-y-6">
          {/* 6-Chapter Horizontal Selector */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                1. Escolha a cena para produzir no Google Flow
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Cenas vazias usam o vídeo oficial como base
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {packs.map((pack) => {
                const hasRealClip = Boolean(clipsBySceneId[pack.sceneId]);
                const isSelected = pack.sceneId === activePack.sceneId;
                return (
                  <button
                    key={pack.sceneId}
                    type="button"
                    onClick={() => {
                      setActiveSceneId(pack.sceneId);
                      setRefineError(null);
                      setClipUploadError(null);
                    }}
                    className={`text-left px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#1877f2] bg-[#1877f2]/8 dark:bg-[#1877f2]/15 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#09132b] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-extrabold truncate">{pack.chapterLabel}</div>
                    <div className="text-[11px] mt-0.5 text-slate-500 dark:text-slate-400 flex items-center justify-between gap-1">
                      <span className={hasRealClip ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : ''}>
                        {hasRealClip ? 'Clipe real' : 'Base oficial'}
                      </span>
                      <span className="font-mono tabular-nums">{pack.durationHintSec}s</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Scene Flow Direction Sheet */}
          <article className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-[#09132b] divide-y divide-slate-200 dark:divide-slate-800">
            {/* Header + Prompt */}
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#1d4ed8] dark:text-[#38bdf8]">
                    {activePack.chapterLabel} · {activePack.recommendedToolLabel} · {activePack.durationHintSec}s · {format}
                  </p>
                  <h4 className="text-lg font-black text-slate-900 dark:text-white">
                    {activeSceneSpec.headline}
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activePack.promptPtSummary}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCopyActivePrompt}
                  className="btn-ui btn-ui-primary btn-ui-sm whitespace-nowrap shrink-0"
                >
                  {copiedPromptSceneId === activePack.sceneId ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>
                    {copiedPromptSceneId === activePack.sceneId
                      ? 'Prompt Copiado'
                      : 'Copiar Prompt Flow'}
                  </span>
                </button>
              </div>

              {/* Calibrated English Prompt Box */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    Prompt pronto para colar no Google Flow (inglês cinematográfico)
                  </span>
                  {refineMetaByScene[activePack.sceneId] && (
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      {refineMetaByScene[activePack.sceneId].sourceLabel}
                    </span>
                  )}
                </div>
                <textarea
                  aria-label="Prompt da cena para Google Flow"
                  rows={4}
                  value={activePromptForFormat}
                  onChange={(e) => {
                    const nextPrompt = e.target.value;
                    setPacks((prev) =>
                      prev.map((item) =>
                        item.sceneId === activePack.sceneId
                          ? { ...item, promptEn: nextPrompt }
                          : item
                      )
                    );
                  }}
                  className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#040a18] text-xs font-mono text-slate-800 dark:text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                />
              </div>

              {/* Camera, Lighting, Audio Cues */}
              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
                <div>
                  <dt className="font-bold text-slate-500 dark:text-slate-400">Câmera</dt>
                  <dd className="text-slate-800 dark:text-slate-200 mt-0.5 leading-snug">
                    {activePack.cameraDirection}
                  </dd>
                </div>
                <div>
                  <dt className="font-bold text-slate-500 dark:text-slate-400">Iluminação</dt>
                  <dd className="text-slate-800 dark:text-slate-200 mt-0.5 leading-snug">
                    {activePack.lightingNote}
                  </dd>
                </div>
                <div>
                  <dt className="font-bold text-slate-500 dark:text-slate-400">Som ambiente</dt>
                  <dd className="text-slate-800 dark:text-slate-200 mt-0.5 leading-snug">
                    {activePack.audioAmbienceCue}
                  </dd>
                </div>
              </dl>

              {/* Lightweight Prompt Refiner (Gemini 3.5 Flash Lite + Local Zero-Cost) */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="flow-refine-input"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    Adaptar esta cena pro seu caminhão, cidade ou horário
                  </label>
                  <button
                    type="button"
                    onClick={handleResetActivePack}
                    className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Original</span>
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="flow-refine-input"
                    type="text"
                    value={refineInstruction}
                    onChange={(e) => setRefineInstruction(e.target.value)}
                    placeholder="Ex.: Scania R450 branco no pátio em Curitiba no pôr do sol com chuva leve"
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#040a18] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                  />
                  <button
                    type="button"
                    disabled={isRefiningPrompt}
                    onClick={handleRefineWithGeminiLite}
                    className="btn-ui btn-ui-primary btn-ui-sm whitespace-nowrap shrink-0"
                  >
                    {isRefiningPrompt ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="w-3.5 h-3.5" />
                    )}
                    <span>{isRefiningPrompt ? 'Adaptando...' : 'Gemini Lite'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isRefiningPrompt}
                    onClick={handleApplyLocalRefinement}
                    className="btn-ui btn-ui-secondary btn-ui-sm whitespace-nowrap shrink-0"
                  >
                    <span>Ajuste Local (R$ 0)</span>
                  </button>
                </div>

                {refineError && (
                  <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-start gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{refineError}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Ingredients to Download for Google Flow */}
            <div className="p-5 sm:p-6 space-y-3">
              <div className="space-y-0.5">
                <h5 className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Imagens-ingrediente desta cena para subir no Google Flow
                </h5>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Baixe e envie no modo <strong>{activePack.recommendedToolLabel}</strong> do Flow para manter o caminhão e o cenário fiéis ao portal.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {activePack.ingredients.map((ing) => (
                  <div
                    key={ing.id}
                    className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50/70 dark:bg-[#040a18] flex flex-col justify-between"
                  >
                    <div className="aspect-[16/10] bg-slate-900 overflow-hidden">
                      <img
                        src={ing.imageUrl}
                        alt={ing.label}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-2.5 space-y-2">
                      <div>
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {ing.role}
                        </p>
                        <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug line-clamp-2">
                          {ing.label}
                        </p>
                      </div>
                      <a
                        href={ing.imageUrl}
                        download={ing.downloadFilename}
                        className="text-xs font-bold text-[#1d4ed8] dark:text-[#38bdf8] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Baixar foto</span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Real Scene Video Clip Uploader for Active Slot */}
            <div className="p-5 sm:p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h5 className="text-xs font-extrabold text-slate-900 dark:text-white">
                    2. Encaixe aqui o vídeo real gerado no Flow (ou filmado no celular)
                  </h5>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Aceita MP4, WebM ou MOV (até 35 MB). Se deixar vazio, o montador usa a cena oficial automaticamente.
                  </p>
                </div>

                <input
                  ref={sceneFileInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
                  className="hidden"
                  onChange={(e) => {
                    attachSceneClipFile(activePack.sceneId, e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => sceneFileInputRef.current?.click()}
                    className="btn-ui btn-ui-secondary btn-ui-sm whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{activeClipSlot ? 'Trocar Clipe' : 'Subir Clipe MP4'}</span>
                  </button>
                  {activeClipSlot && (
                    <button
                      type="button"
                      onClick={() => handleRemoveSceneClip(activePack.sceneId)}
                      aria-label="Remover clipe desta cena"
                      className="btn-ui btn-ui-secondary btn-ui-sm px-2.5 text-red-600 dark:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {clipUploadError && (
                <p className="text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{clipUploadError}</span>
                </p>
              )}

              {activeClipSlot ? (
                <div className="space-y-2">
                  <div className="rounded-xl overflow-hidden bg-black border border-slate-200 dark:border-slate-800 flex items-center justify-center">
                    <video
                      key={activeClipSlot.previewUrl}
                      src={activeClipSlot.previewUrl}
                      controls
                      playsInline
                      className="w-full max-h-[260px] object-contain"
                    />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                    Clipe carregado · {activeClipSlot.file.name} ·{' '}
                    {activeClipSlot.durationSec !== null ? `${activeClipSlot.durationSec}s` : 'Lendo duração'} ·{' '}
                    {formatBytesMb(activeClipSlot.sizeBytes)}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-xs text-slate-600 dark:text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-slate-800 dark:text-slate-100">
                      Nenhum clipe enviado para {activePack.chapterLabel}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                      Na montagem final, esta cena usará a versão oficial animada do sistema se permanecer vazia.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => sceneFileInputRef.current?.click()}
                    className="btn-ui btn-ui-secondary btn-ui-sm whitespace-nowrap shrink-0 self-start sm:self-auto"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Selecionar vídeo</span>
                  </button>
                </div>
              )}
            </div>
          </article>
        </div>

        {/* Right 5 Columns: Microphone Voiceover Recorder + FFmpeg Master Assembler */}
        <aside className="lg:col-span-5 space-y-6">
          {/* Step 3: Real Voiceover Recorder + Teleprompter */}
          <section className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-[#09132b] p-5 sm:p-6 space-y-4">
            <div className="space-y-1">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                3. Grave sua própria voz (Microfone + Teleprompter)
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Custo zero e sotaque real de quem vive a lida. Leia o texto abaixo em ritmo natural (~45s); o servidor normaliza o volume e abaixa a música automaticamente.
              </p>
            </div>

            {/* Clean Readable Teleprompter */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#040a18] p-4 max-h-48 overflow-y-auto space-y-2.5">
              {scenes.map((scene) => (
                <p
                  key={scene.id}
                  className="text-xs sm:text-[13px] leading-relaxed text-slate-800 dark:text-slate-100"
                >
                  <span className="font-bold text-[#1d4ed8] dark:text-[#38bdf8] mr-1.5">
                    {String(scene.order).padStart(2, '0')}.
                  </span>
                  {scene.narration.replace(/Caminhões à Venda/g, brand.brandName.trim() || 'Caminhões à Venda')}
                </p>
              ))}
            </div>

            {/* Mic Controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              {isRecordingVoice ? (
                <button
                  type="button"
                  onClick={handleStopVoiceRecording}
                  className="btn-ui bg-red-600 hover:bg-red-700 text-white whitespace-nowrap shrink-0"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span className="font-mono tabular-nums">
                    Parar gravação ({formatTimecodeMmSs(voiceRecordSec)})
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStartVoiceRecording}
                  className="btn-ui btn-ui-primary whitespace-nowrap shrink-0"
                >
                  <Mic className="w-4 h-4" />
                  <span>{voiceBlob ? 'Regravar Voz' : 'Gravar Minha Voz'}</span>
                </button>
              )}

              <input
                ref={voiceFileInputRef}
                type="file"
                accept="audio/*,.wav,.mp3,.m4a,.ogg,.webm"
                className="hidden"
                onChange={(e) => {
                  handleImportVoiceFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={isRecordingVoice}
                onClick={() => voiceFileInputRef.current?.click()}
                className="btn-ui btn-ui-secondary whitespace-nowrap shrink-0"
              >
                <Upload className="w-4 h-4" />
                <span>Importar Áudio</span>
              </button>

              {voiceBlob && !isRecordingVoice && (
                <button
                  type="button"
                  onClick={handleDiscardVoice}
                  aria-label="Descartar gravação de voz"
                  className="btn-ui btn-ui-secondary px-3 text-red-600 dark:text-red-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            {voicePreviewUrl && (
              <div className="space-y-1.5 pt-1">
                <audio controls src={voicePreviewUrl} className="w-full h-9" />
                <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Faixa pronta · {voiceFilename} · {formatBytesMb(voiceBlob?.size || 0)}
                </p>
              </div>
            )}

            {voiceRecordError && (
              <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-start gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{voiceRecordError}</span>
              </p>
            )}

            <p className="sr-only">{fullVoiceScript}</p>
          </section>

          {/* Step 4: FFmpeg Master MP4 Assembly */}
          <section className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-[#09132b] p-5 sm:p-6 space-y-4">
            <div className="space-y-1">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                4. Montar Comercial MP4 Final (FFmpeg no Servidor)
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Junta suas cenas reais do Flow com as cenas de base, aplica acabamento editorial e entrega um MP4 universal (H.264 + AAC) pronto para WhatsApp e Reels.
              </p>
            </div>

            {/* Brand & Finishing Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="flow-brand-name" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Marca exibida
                </label>
                <input
                  id="flow-brand-name"
                  type="text"
                  value={brand.brandName}
                  onChange={(e) => onBrandChange((b) => ({ ...b, brandName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#040a18] text-xs font-medium text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="flow-brand-whats" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  WhatsApp no fechamento
                </label>
                <input
                  id="flow-brand-whats"
                  type="text"
                  value={brand.whatsappDisplay}
                  onChange={(e) => onBrandChange((b) => ({ ...b, whatsappDisplay: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#040a18] text-xs font-medium text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-1 text-xs">
              <label className="flex items-center gap-2.5 cursor-pointer text-slate-800 dark:text-slate-200 font-semibold">
                <input
                  type="checkbox"
                  checked={includeOverlays}
                  onChange={(e) => setIncludeOverlays(e.target.checked)}
                  className="rounded border-slate-300 accent-[#1877f2]"
                />
                <span>Sobrepor títulos, marca e barra de progresso nas cenas</span>
              </label>

              <label className="flex items-center gap-2.5 cursor-pointer text-slate-800 dark:text-slate-200 font-semibold">
                <input
                  type="checkbox"
                  checked={includeSoundtrack}
                  onChange={(e) => setIncludeSoundtrack(e.target.checked)}
                  className="rounded border-slate-300 accent-[#1877f2]"
                />
                <span>Incluir trilha sonora instrumental de estrada</span>
              </label>

              {includeSoundtrack && (
                <div className="flex items-center gap-3 pl-6">
                  <Volume2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <input
                    type="range"
                    aria-label="Volume da trilha sonora"
                    min={0.1}
                    max={0.85}
                    step={0.05}
                    value={soundtrackVolume}
                    onChange={(e) => setSoundtrackVolume(Number(e.target.value))}
                    className="w-full accent-[#1877f2] cursor-pointer"
                  />
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 w-10 text-right">
                    {Math.round(soundtrackVolume * 100)}%
                  </span>
                </div>
              )}
            </div>

            {!isAuthenticated && (
              <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3">
                <span>Faça login para liberar o montador FFmpeg e o refinador Gemini Lite.</span>
                <button
                  type="button"
                  onClick={onRequireLogin}
                  className="font-extrabold underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Entrar agora
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={isAssembling}
              onClick={handleAssembleCommercialMp4}
              className="btn-ui btn-ui-success w-full justify-center whitespace-nowrap"
            >
              {isAssembling ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Montando Comercial MP4...</span>
                </>
              ) : (
                <>
                  <Film className="w-4 h-4" />
                  <span>
                    Montar Comercial MP4 ({format} · {uploadedClipsCount}/6 reais)
                  </span>
                </>
              )}
            </button>

            {isAssembling && assemblyStage && (
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200" role="status">
                {assemblyStage}
              </p>
            )}

            {assemblyError && (
              <p className="text-xs font-semibold text-red-700 dark:text-red-300 flex items-start gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{assemblyError}</span>
              </p>
            )}

            {/* Final Playable Assembled MP4 */}
            {assembledResult && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                    Comercial MP4 montado com sucesso
                  </h4>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {assembledResult.resolution} · {formatTimecodeMmSs(assembledResult.durationSec)} ·{' '}
                    {formatBytesMb(assembledResult.sizeBytes)}
                  </span>
                </div>

                <div className="rounded-xl overflow-hidden bg-black border border-slate-200 dark:border-slate-800 flex items-center justify-center">
                  <video
                    key={assembledResult.url}
                    src={assembledResult.url}
                    controls
                    playsInline
                    className={
                      assembledResult.format === '9:16'
                        ? 'w-full max-w-[260px] aspect-[9/16] bg-black'
                        : 'w-full aspect-video bg-black'
                    }
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {assembledResult.realScenesCount} de 6 cenas reais ·{' '}
                    {assembledResult.hasVoiceover ? 'Com sua locução' : 'Trilha instrumental'}
                  </span>
                  <a
                    href={assembledResult.url}
                    download={`${downloadSlug}-flow-${assembledResult.format.replace(':', 'x')}.mp4`}
                    className="btn-ui btn-ui-primary btn-ui-sm whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar MP4 Final</span>
                  </a>
                </div>
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
};
